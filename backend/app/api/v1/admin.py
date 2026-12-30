from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.v1.calls import normalize_phone_e164
from app.core.database import get_db
from app.core.security import enforce_rate_limit, require_roles
from app.models.entities import AuditLog, PhoneNumberRecord, User, UserRole
from app.jobs.retention import purge_expired_records
from app.schemas.common import AuditLogOut
from app.schemas.phase5 import AdminNumberIn, AdminNumberOut
from app.services.news_fetcher import refresh_news_from_rss

router = APIRouter(prefix="/audit-logs", tags=["Analyst & Admin"], dependencies=[Depends(enforce_rate_limit)])
admin_router = APIRouter(prefix="/admin", tags=["Admin"], dependencies=[Depends(enforce_rate_limit)])


@router.get("", response_model=list[AuditLogOut], summary="View audit log (analyst/admin only)")
def list_audit_logs(
    _actor: Annotated[User, Depends(require_roles(UserRole.ANALYST, UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
    limit: int = Query(default=50, ge=1, le=200),
) -> list[AuditLogOut]:
    rows = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit).all()
    return [
        AuditLogOut(
            id=r.id,
            actor_id=r.actor_id,
            actor_role=r.actor_role,
            action=r.action,
            target_type=r.target_type,
            target_id=r.target_id,
            details=r.details,
            created_at=r.created_at,
        )
        for r in rows
    ]


@router.get("/admin-check", tags=["Admin"], summary="Verify admin role access")
def admin_check(
    admin_user: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
) -> dict:
    return {"ok": True, "role": admin_user.role.value, "user_id": admin_user.id}


@admin_router.get("/numbers", response_model=list[AdminNumberOut], summary="List flagged scam numbers (admin only)")
def admin_list_numbers(
    _admin: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
) -> list[AdminNumberOut]:
    rows = db.query(PhoneNumberRecord).order_by(PhoneNumberRecord.updated_at.desc()).limit(100).all()
    return [
        AdminNumberOut(
            id=r.id,
            number_e164=r.number_e164,
            risk_level=r.risk_level,
            region_reported=r.region_reported,
            report_count=r.report_count,
            tags=list(r.tags or []),
            is_demo=r.is_demo,
        )
        for r in rows
    ]


@admin_router.post("/numbers", response_model=AdminNumberOut, status_code=status.HTTP_201_CREATED, summary="Add or update a flagged scam number (admin only)")
def admin_upsert_number(
    payload: AdminNumberIn,
    admin_user: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
) -> AdminNumberOut:
    e164 = normalize_phone_e164(payload.number)
    rec = db.query(PhoneNumberRecord).filter(PhoneNumberRecord.number_e164 == e164).first()
    if rec is None:
        rec = PhoneNumberRecord(
            id=str(uuid.uuid4()),
            number_e164=e164,
            prefix=e164[:6],
            risk_level=payload.risk_level,
            region_reported=payload.region_reported,
            report_count=1,
            tags=payload.tags,
            is_demo=False,
        )
        db.add(rec)
    else:
        rec.risk_level = payload.risk_level
        rec.region_reported = payload.region_reported
        rec.tags = payload.tags
        rec.is_demo = False
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            actor_id=admin_user.id,
            actor_role=admin_user.role.value,
            action="admin.number_upserted",
            target_type="phone_number",
            target_id=e164,
            details={"risk_level": payload.risk_level.value},
        )
    )
    db.commit()
    db.refresh(rec)
    return AdminNumberOut(
        id=rec.id,
        number_e164=rec.number_e164,
        risk_level=rec.risk_level,
        region_reported=rec.region_reported,
        report_count=rec.report_count,
        tags=list(rec.tags or []),
        is_demo=rec.is_demo,
    )


@admin_router.delete("/numbers/{number_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Remove a flagged number (admin only)")
def admin_delete_number(
    number_id: str,
    admin_user: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
) -> None:
    rec = db.query(PhoneNumberRecord).filter(PhoneNumberRecord.id == number_id).first()
    if not rec:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Number record not found.")
    e164 = rec.number_e164
    db.delete(rec)
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            actor_id=admin_user.id,
            actor_role=admin_user.role.value,
            action="admin.number_deleted",
            target_type="phone_number",
            target_id=e164,
            details={},
        )
    )
    db.commit()


@admin_router.post("/news/refresh", summary="Refresh real RSS cyber-fraud news portal (admin only)")
async def admin_refresh_news(
    admin_user: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    summary = await refresh_news_from_rss(db, max_per_feed=5)
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            actor_id=admin_user.id,
            actor_role=admin_user.role.value,
            action="admin.news_refreshed",
            target_type="news",
            target_id="rss",
            details=summary,
        )
    )
    db.commit()
    return summary


@admin_router.post("/retention/purge", summary="Run DPDP retention purge for expired scans & call events (admin only)")
def admin_run_retention_purge(
    admin_user: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    summary = purge_expired_records(db)
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            actor_id=admin_user.id,
            actor_role=admin_user.role.value,
            action="admin.retention_purged",
            target_type="system",
            target_id="retention",
            details=summary,
        )
    )
    db.commit()
    return summary
