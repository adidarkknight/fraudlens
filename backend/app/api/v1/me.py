from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.crypto import encrypt_field, sha256_hex
from app.core.database import get_db
from app.core.security import enforce_rate_limit, get_current_user
from app.models.entities import (
    AuditLog,
    CallEvent,
    Consent,
    DemoAlert,
    FamilyAlert,
    FamilyLink,
    FcmToken,
    GmailConnection,
    IncidentReport,
    LinkQuestionAnswer,
    Scan,
    TrustedContact,
    User,
    VoiceMessage,
)
from app.schemas.common import (
    DataDeletionResponse,
    FcmTokenIn,
    PreferencesUpdate,
    UserOut,
)

router = APIRouter(prefix="/me", tags=["Account & Privacy"], dependencies=[Depends(enforce_rate_limit)])


@router.get("", response_model=UserOut, summary="Get current authenticated user profile")
def read_me(current_user: Annotated[User, Depends(get_current_user)]) -> UserOut:
    return UserOut(
        id=current_user.id,
        email_masked=current_user.email_masked,
        phone_masked=current_user.phone_masked,
        display_name=current_user.display_name,
        city=current_user.city,
        role=current_user.role,
        lang=current_user.lang,
        theme=current_user.theme,
        created_at=current_user.created_at,
    )


@router.patch("/preferences", response_model=UserOut, summary="Update profile, language, and theme preferences")
def update_preferences(
    payload: PreferencesUpdate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> UserOut:
    if payload.lang is not None:
        current_user.lang = payload.lang
    if payload.theme is not None:
        current_user.theme = payload.theme
    if payload.display_name is not None:
        current_user.display_name = payload.display_name.strip()
    if payload.city is not None:
        current_user.city = payload.city.strip() or None
    current_user.updated_at = datetime.now(timezone.utc)
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            actor_id=current_user.id,
            actor_role=current_user.role.value,
            action="user.preferences_updated",
            target_type="user",
            target_id=current_user.id,
            details={"lang": current_user.lang, "theme": current_user.theme},
        )
    )
    db.commit()
    db.refresh(current_user)
    return read_me(current_user)


@router.post("/devices/fcm", status_code=status.HTTP_201_CREATED, summary="Register FCM push token")
def register_fcm_token(
    payload: FcmTokenIn,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    token_hash = sha256_hex(payload.token)
    existing = db.query(FcmToken).filter(FcmToken.token_hash == token_hash).first()
    if existing:
        existing.user_id = current_user.id
        existing.platform = payload.platform
        existing.token_encrypted = encrypt_field(payload.token) or ""
    else:
        db.add(
            FcmToken(
                id=str(uuid.uuid4()),
                user_id=current_user.id,
                token_hash=token_hash,
                token_encrypted=encrypt_field(payload.token) or "",
                platform=payload.platform,
            )
        )
    db.commit()
    return {"registered": True, "platform": payload.platform}


@router.delete("/data", response_model=DataDeletionResponse, summary="Erase all personal data (DPDP Act right to erasure)")
def delete_my_data(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> DataDeletionResponse:
    user_id = current_user.id
    # Remove user-owned personal records; Gmail OAuth token revocation hook runs in Phase 4.
    db.query(LinkQuestionAnswer).filter(LinkQuestionAnswer.user_id == user_id).delete()
    db.query(FamilyAlert).filter(FamilyAlert.recipient_user_id == user_id).delete()
    db.query(FamilyLink).filter(FamilyLink.inviter_user_id == user_id).delete()
    db.query(FamilyLink).filter(FamilyLink.invitee_user_id == user_id).update({"invitee_user_id": None, "status": "removed", "consent_share_high_risk": False})
    db.query(DemoAlert).filter(DemoAlert.user_id == user_id).delete()
    db.query(VoiceMessage).filter(VoiceMessage.user_id == user_id).delete()
    db.query(CallEvent).filter(CallEvent.user_id == user_id).delete()
    db.query(IncidentReport).filter(IncidentReport.user_id == user_id).delete()
    db.query(TrustedContact).filter(TrustedContact.user_id == user_id).delete()
    db.query(GmailConnection).filter(GmailConnection.user_id == user_id).delete()
    db.query(FcmToken).filter(FcmToken.user_id == user_id).delete()
    db.query(Scan).filter(Scan.user_id == user_id).delete()
    db.query(Consent).filter(Consent.user_id == user_id).delete()

    current_user.email_masked = None
    current_user.email_encrypted = None
    current_user.display_name = None
    current_user.city = None
    current_user.phone_masked = None
    current_user.phone_encrypted = None
    current_user.deleted_at = datetime.now(timezone.utc)

    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            actor_id=user_id,
            actor_role=current_user.role.value,
            action="user.data_erased",
            target_type="user",
            target_id=user_id,
            details={"reason": "dpdp_user_request"},
        )
    )
    db.commit()
    return DataDeletionResponse(
        deleted=True,
        message="All stored personal data, consents, scans, contacts, and tokens have been deleted.",
    )
