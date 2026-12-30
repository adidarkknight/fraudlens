from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import enforce_rate_limit, require_roles
from app.models.entities import AuditLog, User, UserRole
from app.schemas.common import AuditLogOut

router = APIRouter(prefix="/audit-logs", tags=["Analyst & Admin"], dependencies=[Depends(enforce_rate_limit)])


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
