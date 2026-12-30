from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Annotated, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import enforce_rate_limit, require_roles
from app.models.entities import Alert, AlertSeverity, AlertStatus, AuditLog, User, UserRole
from app.schemas.phase5 import AlertOut, AlertStatsOut, AlertUpdateIn
from app.services.ws_manager import alert_ws_manager

router = APIRouter(prefix="/alerts", tags=["Analyst Alerts"], dependencies=[Depends(enforce_rate_limit)])


def ensure_demo_alerts(db: Session) -> None:
    """Seed clearly labelled DEMO alerts if none exist yet."""
    if db.query(Alert).filter(Alert.is_demo.is_(True)).count() > 0:
        return
    demos = [
        Alert(
            id=str(uuid.uuid4()),
            severity=AlertSeverity.HIGH,
            status=AlertStatus.NEW,
            scam_type="kyc_phishing",
            masked_summary="[DEMO] Urgent SBI KYC alert asking for OTP [REDACTED_OTP] and fake link example.com/kyc.",
            reasons={"en": ["DEMO sample alert", "Urgency language + credential request"], "hi": ["DEMO नमूना अलर्ट"]},
            is_demo=True,
        ),
        Alert(
            id=str(uuid.uuid4()),
            severity=AlertSeverity.MEDIUM,
            status=AlertStatus.REVIEWING,
            scam_type="reward_or_job_lure",
            masked_summary="[DEMO] Part-time job lure promising daily income via unknown WhatsApp link.",
            reasons={"en": ["DEMO sample alert", "Reward/job lure cues"], "hi": ["DEMO नमूना अलर्ट"]},
            is_demo=True,
        ),
        Alert(
            id=str(uuid.uuid4()),
            severity=AlertSeverity.LOW,
            status=AlertStatus.FALSE_POSITIVE,
            scam_type="low_signal",
            masked_summary="[DEMO] Generic delivery reminder with no payment or OTP request.",
            reasons={"en": ["DEMO sample alert", "No high-risk signals"], "hi": ["DEMO नमूना अलर्ट"]},
            is_demo=True,
        ),
    ]
    db.add_all(demos)
    db.commit()


def serialize_alert(a: Alert) -> dict:
    return {
        "id": a.id,
        "scan_id": a.scan_id,
        "severity": a.severity.value,
        "status": a.status.value,
        "assigned_to": a.assigned_to,
        "scam_type": a.scam_type,
        "masked_summary": a.masked_summary,
        "reasons": a.reasons,
        "is_demo": a.is_demo,
        "created_at": a.created_at.isoformat(),
        "updated_at": a.updated_at.isoformat(),
    }


def _to_out(a: Alert) -> AlertOut:
    return AlertOut(
        id=a.id,
        scan_id=a.scan_id,
        severity=a.severity,
        status=a.status,
        assigned_to=a.assigned_to,
        scam_type=a.scam_type,
        masked_summary=a.masked_summary,
        reasons=a.reasons if isinstance(a.reasons, dict) else {"en": list(a.reasons or [])},
        is_demo=a.is_demo,
        created_at=a.created_at,
        updated_at=a.updated_at,
    )


@router.get("", response_model=list[AlertOut], summary="List masked fraud alerts (analyst/admin only)")
def list_alerts(
    _actor: Annotated[User, Depends(require_roles(UserRole.ANALYST, UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
    severity: Optional[AlertSeverity] = None,
    status_filter: Optional[AlertStatus] = Query(default=None, alias="status"),
    q: Optional[str] = Query(default=None, max_length=100),
    limit: int = Query(default=50, ge=1, le=200),
) -> list[AlertOut]:
    ensure_demo_alerts(db)
    query = db.query(Alert)
    if severity:
        query = query.filter(Alert.severity == severity)
    if status_filter:
        query = query.filter(Alert.status == status_filter)
    if q and q.strip():
        like = f"%{q.strip()}%"
        query = query.filter(or_(Alert.masked_summary.ilike(like), Alert.scam_type.ilike(like)))
    rows = query.order_by(Alert.created_at.desc()).limit(limit).all()
    return [_to_out(r) for r in rows]


@router.get("/stats", response_model=AlertStatsOut, summary="Alert severity/status/type trends (analyst/admin only)")
def get_alert_stats(
    _actor: Annotated[User, Depends(require_roles(UserRole.ANALYST, UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
) -> AlertStatsOut:
    ensure_demo_alerts(db)
    rows = db.query(Alert).all()
    by_sev = {"high": 0, "medium": 0, "low": 0}
    by_st = {"new": 0, "reviewing": 0, "confirmed": 0, "false_positive": 0}
    by_type: dict[str, int] = {}
    demo_count = 0
    for r in rows:
        by_sev[r.severity.value] = by_sev.get(r.severity.value, 0) + 1
        by_st[r.status.value] = by_st.get(r.status.value, 0) + 1
        by_type[r.scam_type] = by_type.get(r.scam_type, 0) + 1
        if r.is_demo:
            demo_count += 1
    return AlertStatsOut(
        total=len(rows),
        by_severity=by_sev,
        by_status=by_st,
        by_scam_type=by_type,
        demo_count=demo_count,
    )


@router.patch("/{alert_id}", response_model=AlertOut, summary="Assign or update alert status with audit log")
async def update_alert(
    alert_id: str,
    payload: AlertUpdateIn,
    actor: Annotated[User, Depends(require_roles(UserRole.ANALYST, UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
) -> AlertOut:
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found.")
    prev = {"status": alert.status.value, "assigned_to": alert.assigned_to}
    if payload.status is not None:
        alert.status = payload.status
    if payload.assigned_to is not None:
        alert.assigned_to = payload.assigned_to
    alert.updated_at = datetime.now(timezone.utc)

    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            actor_id=actor.id,
            actor_role=actor.role.value,
            action="alert.updated",
            target_type="alert",
            target_id=alert.id,
            details={"from": prev, "to": {"status": alert.status.value, "assigned_to": alert.assigned_to}},
        )
    )
    db.commit()
    db.refresh(alert)
    await alert_ws_manager.broadcast("alert_updated", serialize_alert(alert))
    return _to_out(alert)
