from __future__ import annotations

import secrets
import uuid
from datetime import datetime, timezone
from typing import Annotated, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.crypto import mask_email, sha256_hex
from app.core.database import get_db
from app.core.security import enforce_rate_limit, get_current_user
from app.models.entities import FamilyAlert, FamilyLink, RiskLevel, User

router = APIRouter(prefix="/family", tags=["Family Protect"], dependencies=[Depends(enforce_rate_limit)])


class FamilyInviteIn(BaseModel):
    invitee_email: str = Field(..., min_length=5, max_length=200)


class FamilyAcceptIn(BaseModel):
    invite_code: str = Field(..., min_length=4, max_length=24)
    consent_share_high_risk: bool = True


class FamilyConsentIn(BaseModel):
    consent_share_high_risk: bool


class FamilyLinkOut(BaseModel):
    id: str
    direction: str  # sent | received
    other_party_label: str
    invitee_email_masked: str
    invite_code: str
    status: str
    consent_share_high_risk: bool
    created_at: datetime
    accepted_at: Optional[datetime] = None


class FamilyAlertOut(BaseModel):
    id: str
    family_link_id: str
    member_label: str
    scam_type: str
    risk_score: int
    masked_summary: str
    created_at: datetime


def _generate_code() -> str:
    return "FL-" + secrets.token_hex(3).upper()


def _to_link_out(link: FamilyLink, current_user_id: str) -> FamilyLinkOut:
    is_sender = link.inviter_user_id == current_user_id
    return FamilyLinkOut(
        id=link.id,
        direction="sent" if is_sender else "received",
        other_party_label=link.invitee_email_masked if is_sender else link.inviter_label,
        invitee_email_masked=link.invitee_email_masked,
        invite_code=link.invite_code,
        status=link.status,
        consent_share_high_risk=link.consent_share_high_risk,
        created_at=link.created_at,
        accepted_at=link.accepted_at,
    )


def notify_family_if_high_risk(
    db: Session,
    user: User,
    scan_id: Optional[str],
    scam_type: str,
    risk_score: int,
    level: RiskLevel,
    masked_summary: str,
) -> int:
    """Create masked FamilyAlert rows ONLY for accepted links where the scanned user consented."""
    if level != RiskLevel.HIGH:
        return 0
    links = (
        db.query(FamilyLink)
        .filter(
            FamilyLink.invitee_user_id == user.id,
            FamilyLink.status == "accepted",
            FamilyLink.consent_share_high_risk.is_(True),
        )
        .all()
    )
    if not links:
        return 0
    label = user.display_name or user.email_masked or "Family member"
    for lk in links:
        db.add(
            FamilyAlert(
                id=str(uuid.uuid4()),
                family_link_id=lk.id,
                recipient_user_id=lk.inviter_user_id,
                member_label=label[:120],
                scan_id=scan_id,
                scam_type=scam_type,
                risk_score=risk_score,
                masked_summary=masked_summary[:240],
            )
        )
    db.commit()
    return len(links)


@router.get("/links", response_model=list[FamilyLinkOut], summary="List sent and received Family Protect links")
def list_family_links(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> list[FamilyLinkOut]:
    rows = (
        db.query(FamilyLink)
        .filter(
            or_(
                FamilyLink.inviter_user_id == current_user.id,
                FamilyLink.invitee_user_id == current_user.id,
            ),
            FamilyLink.status != "removed",
        )
        .order_by(FamilyLink.created_at.desc())
        .all()
    )
    return [_to_link_out(r, current_user.id) for r in rows]


@router.post("/invite", response_model=FamilyLinkOut, status_code=status.HTTP_201_CREATED, summary="Invite a family member (they must accept and consent)")
def invite_family_member(
    payload: FamilyInviteIn,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> FamilyLinkOut:
    email_clean = payload.invitee_email.strip().lower()
    if "@" not in email_clean or "." not in email_clean.split("@")[-1]:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Please enter a valid email address.")

    active_count = (
        db.query(FamilyLink)
        .filter(FamilyLink.inviter_user_id == current_user.id, FamilyLink.status != "removed")
        .count()
    )
    if active_count >= 5:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Maximum 5 active family links allowed.")

    code = _generate_code()
    while db.query(FamilyLink).filter(FamilyLink.invite_code == code).first():
        code = _generate_code()

    link = FamilyLink(
        id=str(uuid.uuid4()),
        inviter_user_id=current_user.id,
        inviter_label=(current_user.display_name or current_user.email_masked or "Family member")[:120],
        invitee_email_masked=mask_email(email_clean) or email_clean,
        invitee_email_hash=sha256_hex(f"family:{email_clean}"),
        invite_code=code,
        status="pending",
        consent_share_high_risk=False,
    )
    db.add(link)
    db.commit()
    db.refresh(link)
    return _to_link_out(link, current_user.id)


@router.post("/accept", response_model=FamilyLinkOut, summary="Accept a Family Protect invite with explicit consent")
def accept_family_invite(
    payload: FamilyAcceptIn,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> FamilyLinkOut:
    code = payload.invite_code.strip().upper()
    link = db.query(FamilyLink).filter(FamilyLink.invite_code == code, FamilyLink.status == "pending").first()
    if not link:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pending invite code not found.")
    if link.inviter_user_id == current_user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot accept your own invite.")

    link.invitee_user_id = current_user.id
    link.status = "accepted"
    link.consent_share_high_risk = bool(payload.consent_share_high_risk)
    link.accepted_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(link)
    return _to_link_out(link, current_user.id)


@router.patch("/links/{link_id}/consent", response_model=FamilyLinkOut, summary="Toggle high-risk alert sharing consent (invitee only)")
def update_family_consent(
    link_id: str,
    payload: FamilyConsentIn,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> FamilyLinkOut:
    link = db.query(FamilyLink).filter(FamilyLink.id == link_id, FamilyLink.status == "accepted").first()
    if not link:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Accepted link not found.")
    if link.invitee_user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the invited member can change sharing consent.")
    link.consent_share_high_risk = bool(payload.consent_share_high_risk)
    db.commit()
    db.refresh(link)
    return _to_link_out(link, current_user.id)


@router.delete("/links/{link_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Remove a Family Protect link (either side)")
def remove_family_link(
    link_id: str,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> None:
    link = (
        db.query(FamilyLink)
        .filter(
            FamilyLink.id == link_id,
            or_(
                FamilyLink.inviter_user_id == current_user.id,
                FamilyLink.invitee_user_id == current_user.id,
            ),
        )
        .first()
    )
    if not link:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Family link not found.")
    db.query(FamilyAlert).filter(FamilyAlert.family_link_id == link.id).delete()
    db.delete(link)
    db.commit()


@router.get("/alerts", response_model=list[FamilyAlertOut], summary="View consented high-risk alerts from linked family members")
def list_family_alerts(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> list[FamilyAlertOut]:
    rows = (
        db.query(FamilyAlert)
        .filter(FamilyAlert.recipient_user_id == current_user.id)
        .order_by(FamilyAlert.created_at.desc())
        .limit(50)
        .all()
    )
    return [
        FamilyAlertOut(
            id=r.id,
            family_link_id=r.family_link_id,
            member_label=r.member_label,
            scam_type=r.scam_type,
            risk_score=r.risk_score,
            masked_summary=r.masked_summary,
            created_at=r.created_at,
        )
        for r in rows
    ]
