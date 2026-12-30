from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import enforce_rate_limit, get_current_user
from app.models.entities import AuditLog, Consent, ConsentScope, ConsentState, User
from app.schemas.common import ConsentOut, ConsentUpdate

router = APIRouter(prefix="/consents", tags=["Consent & Permissions"], dependencies=[Depends(enforce_rate_limit)])


@router.get("", response_model=list[ConsentOut], summary="List all consent settings for the current user")
def list_consents(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> list[ConsentOut]:
    rows = db.query(Consent).filter(Consent.user_id == current_user.id).all()
    by_scope = {row.scope: row for row in rows}
    result: list[ConsentOut] = []
    for scope in ConsentScope:
        if scope in by_scope:
            row = by_scope[scope]
            result.append(ConsentOut(scope=row.scope, state=row.state, updated_at=row.updated_at))
        else:
            default_state = (
                ConsentState.ASK if scope == ConsentScope.SMS_UNKNOWN_CHECK else ConsentState.DENIED
            )
            new_row = Consent(
                id=str(uuid.uuid4()),
                user_id=current_user.id,
                scope=scope,
                state=default_state,
            )
            db.add(new_row)
            db.commit()
            db.refresh(new_row)
            result.append(ConsentOut(scope=new_row.scope, state=new_row.state, updated_at=new_row.updated_at))
    return result


@router.put("/{scope}", response_model=ConsentOut, summary="Update or revoke consent for a specific scope")
def update_consent(
    scope: ConsentScope,
    payload: ConsentUpdate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> ConsentOut:
    row = (
        db.query(Consent)
        .filter(Consent.user_id == current_user.id, Consent.scope == scope)
        .first()
    )
    previous_state = row.state.value if row else None
    if row is None:
        row = Consent(
            id=str(uuid.uuid4()),
            user_id=current_user.id,
            scope=scope,
            state=payload.state,
        )
        db.add(row)
    else:
        row.state = payload.state
        row.updated_at = datetime.now(timezone.utc)

    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            actor_id=current_user.id,
            actor_role=current_user.role.value,
            action="consent.updated",
            target_type="consent",
            target_id=scope.value,
            details={"from": previous_state, "to": payload.state.value},
        )
    )
    db.commit()
    db.refresh(row)
    return ConsentOut(scope=row.scope, state=row.state, updated_at=row.updated_at)
