from __future__ import annotations

import asyncio
import email as stdlib_email
import uuid
from datetime import datetime, timezone
from email import policy as email_policy
from typing import Annotated, Literal, Optional

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.crypto import decrypt_field, encrypt_field, sha256_hex
from app.core.database import get_db
from app.core.security import enforce_rate_limit, get_current_user
from app.models.entities import GmailConnection, GmailFraudAlert, GmailSeenMessage, User
from app.services.gmail_alert_scanner import analyze_email_for_alert, build_demo_gmail_alerts
from app.services.safe_preview import render_safe_preview
from app.services.gmail_service import (
    GmailReconnectRequired,
    fetch_message_with_images_for_alert_scan,
    list_inbox_message_ids,
    refresh_access_token,
)

router = APIRouter(
    prefix="/gmail/alerts",
    tags=["Gmail Fraud Alerts"],
    dependencies=[Depends(enforce_rate_limit)],
)


class AlertFeedbackIn(BaseModel):
    feedback: Literal["correct", "false_alarm"]


class AlertConsentIn(BaseModel):
    share_link_count_consent: bool


class SafePreviewIn(BaseModel):
    url: str = Field(..., min_length=4, max_length=2000)


async def _ensure_access_token(conn: GmailConnection, db: Session) -> str:
    refresh_tok = decrypt_field(conn.refresh_token_encrypted) if conn.refresh_token_encrypted else None
    access_tok = decrypt_field(conn.access_token_encrypted) if conn.access_token_encrypted else None

    if refresh_tok:
        try:
            refreshed = await refresh_access_token(refresh_tok)
            new_access = refreshed.get("access_token")
            if new_access:
                conn.access_token_encrypted = encrypt_field(new_access)
                conn.status = "connected"
                conn.updated_at = datetime.now(timezone.utc)
                db.commit()
                return new_access
        except GmailReconnectRequired as exc:
            conn.status = "reconnect_required"
            conn.updated_at = datetime.now(timezone.utc)
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Your Gmail access expired. Please click Reconnect Gmail.",
            ) from exc

    if access_tok:
        return access_tok

    conn.status = "reconnect_required"
    db.commit()
    raise HTTPException(
        status_code=status.HTTP_409_CONFLICT,
        detail="Gmail reconnection required.",
    )


def _count_other_consenting_users(db: Session, current_user_id: str, link_hashes: list[str]) -> int:
    """Count OTHER consenting users who received any matching link hash — NEVER reveal names or emails."""
    if not link_hashes:
        return 0
    target_set = set(link_hashes)
    consenting_user_ids = [
        row[0]
        for row in db.query(GmailConnection.user_id)
        .filter(
            GmailConnection.user_id != current_user_id,
            GmailConnection.share_link_count_consent.is_(True),
        )
        .all()
    ]
    if not consenting_user_ids:
        return 0
    other_alerts = (
        db.query(GmailFraudAlert.user_id, GmailFraudAlert.link_hashes)
        .filter(GmailFraudAlert.user_id.in_(consenting_user_ids))
        .all()
    )
    matched_users: set[str] = set()
    for uid, hashes in other_alerts:
        if uid in matched_users:
            continue
        if isinstance(hashes, list) and any(h in target_set for h in hashes):
            matched_users.add(uid)
    return len(matched_users)


def _serialize_alert(a: GmailFraudAlert, other_count: int) -> dict:
    return {
        "id": a.id,
        "is_demo": False,
        "sender_display": a.sender_display,
        "sender_email": a.sender_email,
        "subject": a.subject,
        "to_recipients": a.to_recipients or [],
        "cc_recipients": a.cc_recipients or [],
        "received_at": a.received_at.isoformat() if a.received_at else a.created_at.isoformat(),
        "risk_score": a.risk_score,
        "risk_level": a.risk_level,
        "scam_type": a.scam_type,
        "suspicious_items": a.suspicious_items or [],
        "reasons_en": a.reasons_en or [],
        "reasons_hi": a.reasons_hi or [],
        "what_could_happen_en": a.what_could_happen_en,
        "what_could_happen_hi": a.what_could_happen_hi,
        "recommended_actions_en": a.recommended_actions_en or [],
        "recommended_actions_hi": a.recommended_actions_hi or [],
        "unreadable_parts": a.unreadable_parts or [],
        "other_consenting_users_count": other_count,
        "is_read": a.is_read,
        "user_feedback": a.user_feedback,
    }


@router.get("/latest-preview", summary="Offline score preview of the user's newest 2 inbox emails (no Gemini, no network URL visits)")
async def get_latest_inbox_preview(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    conn = db.query(GmailConnection).filter(GmailConnection.user_id == current_user.id).first()
    if not conn or conn.status != "connected":
        return {"items": []}

    token = await _ensure_access_token(conn, db)
    try:
        msg_ids = await list_inbox_message_ids(token, max_results=2)
    except GmailReconnectRequired as exc:
        conn.status = "reconnect_required"
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Your Gmail access expired. Please click Reconnect Gmail.",
        ) from exc

    if not msg_ids:
        return {"items": []}

    sem = asyncio.Semaphore(2)

    async def _fetch(mid: str) -> dict:
        async with sem:
            return await fetch_message_with_images_for_alert_scan(token, mid)

    outcomes = await asyncio.gather(*[_fetch(mid) for mid in msg_ids], return_exceptions=True)
    items: list[dict] = []
    for mid, msg in zip(msg_ids, outcomes):
        if isinstance(msg, GmailReconnectRequired):
            conn.status = "reconnect_required"
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Your Gmail access expired. Please click Reconnect Gmail.",
            ) from msg
        if isinstance(msg, Exception):
            continue
        res = analyze_email_for_alert(
            from_header=msg["from"],
            reply_to_header=msg["reply_to"],
            to_header=msg["to"],
            cc_header=msg["cc"],
            auth_results_header=msg["auth_results"],
            subject=msg["subject"],
            body_text=msg["body_text"],
            body_html=msg["body_html"],
            date_header=msg["date"],
            internal_date_ms=msg["internal_date_ms"],
            attachment_names=msg["attachment_names"],
            images=msg["images"],
            unreadable_parts=msg["unreadable_parts"],
        )
        items.append(
            {
                "id": f"latest-{mid}",
                "is_demo": False,
                "is_latest_email": True,
                "sender_display": res.sender_display,
                "sender_email": res.sender_email,
                "subject": res.subject,
                "to_recipients": res.to_recipients,
                "cc_recipients": res.cc_recipients,
                "received_at": res.received_at.isoformat() if res.received_at else None,
                "risk_score": res.risk_score,
                "risk_level": res.risk_level,
                "scam_type": res.scam_type,
                "suspicious_items": res.suspicious_items,
                "reasons_en": res.reasons_en,
                "reasons_hi": res.reasons_hi,
                "what_could_happen_en": res.what_could_happen_en,
                "what_could_happen_hi": res.what_could_happen_hi,
                "recommended_actions_en": res.recommended_actions_en,
                "recommended_actions_hi": res.recommended_actions_hi,
                "unreadable_parts": res.unreadable_parts,
                "other_consenting_users_count": 0,
                "is_read": True,
                "user_feedback": None,
            }
        )
    return {"items": items}


@router.get("/demo", summary="Clearly labelled offline demo alerts using reserved .example domains (no sign-in needed)")
def get_demo_gmail_alerts() -> dict:
    items = build_demo_gmail_alerts()
    flagged = [x for x in items if x["risk_level"] in {"medium", "high"}]
    return {
        "is_demo": True,
        "note": "Demo emails use made-up .example domains and are scanned live by the real offline analyzer and QR decoder.",
        "alerts": items,
        "flagged_count": len(flagged),
        "safe_count": len(items) - len(flagged),
    }


@router.get("", summary="List current user's Gmail fraud alerts (newest first) and unread count")
def list_gmail_fraud_alerts(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    settings = get_settings()
    conn = db.query(GmailConnection).filter(GmailConnection.user_id == current_user.id).first()
    alerts = (
        db.query(GmailFraudAlert)
        .filter(GmailFraudAlert.user_id == current_user.id)
        .order_by(GmailFraudAlert.received_at.desc().nullslast(), GmailFraudAlert.created_at.desc())
        .limit(100)
        .all()
    )
    unread_count = sum(1 for a in alerts if not a.is_read and a.risk_level in {"medium", "high"})

    serialized = [
        _serialize_alert(a, _count_other_consenting_users(db, current_user.id, a.link_hashes or []))
        for a in alerts
    ]
    return {
        "oauth_configured": settings.gmail_configured,
        "connection_status": conn.status if conn else "disconnected",
        "email_masked": conn.email_masked if conn else None,
        "share_link_count_consent": bool(conn.share_link_count_consent) if conn else False,
        "last_sync_at": conn.last_sync_at.isoformat() if conn and conn.last_sync_at else None,
        "unread_count": unread_count,
        "alerts": serialized,
    }


@router.post("/sync", summary="Fetch latest 20 inbox emails, skip already-seen IDs, scan offline (with QR decoding), and save alerts")
async def sync_gmail_fraud_alerts(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    conn = db.query(GmailConnection).filter(GmailConnection.user_id == current_user.id).first()
    if not conn or conn.status == "disconnected":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Gmail is not connected.")

    token = await _ensure_access_token(conn, db)

    try:
        msg_ids = await list_inbox_message_ids(token, max_results=20)
    except GmailReconnectRequired as exc:
        conn.status = "reconnect_required"
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Your Gmail access expired. Please click Reconnect Gmail.",
        ) from exc

    if not msg_ids:
        conn.last_sync_at = datetime.now(timezone.utc)
        db.commit()
        return {
            "empty_inbox": True,
            "fetched_count": 0,
            "scanned_count": 0,
            "skipped_count": 0,
            "new_alerts_count": 0,
            "low_count": 0,
        }

    # Check already-seen message ID hashes so we NEVER scan the same email twice
    existing_hashes = {
        row[0]
        for row in db.query(GmailSeenMessage.message_id_hash)
        .filter(GmailSeenMessage.user_id == current_user.id)
        .all()
    }

    unseen_ids: list[tuple[str, str]] = []
    skipped = 0
    for msg_id in msg_ids:
        msg_hash = sha256_hex(f"gmail-alert:{msg_id}")
        if msg_hash in existing_hashes:
            skipped += 1
        else:
            unseen_ids.append((msg_id, msg_hash))

    # Fetch unseen emails concurrently (up to 5 at a time) for fast inbox syncing
    sem = asyncio.Semaphore(5)

    async def _fetch_one(mid: str) -> dict:
        async with sem:
            return await fetch_message_with_images_for_alert_scan(token, mid)

    fetched_results: list[tuple[str, str, dict]] = []
    if unseen_ids:
        tasks = [_fetch_one(mid) for mid, _ in unseen_ids]
        outcomes = await asyncio.gather(*tasks, return_exceptions=True)
        for (mid, mhash), out in zip(unseen_ids, outcomes):
            if isinstance(out, GmailReconnectRequired):
                conn.status = "reconnect_required"
                db.commit()
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Your Gmail access expired. Please click Reconnect Gmail.",
                ) from out
            if isinstance(out, Exception):
                continue
            fetched_results.append((mid, mhash, out))

    scanned = 0
    new_alerts = 0
    low_count = 0

    for _msg_id, msg_hash, msg in fetched_results:
        result = analyze_email_for_alert(
            from_header=msg["from"],
            reply_to_header=msg["reply_to"],
            to_header=msg["to"],
            cc_header=msg["cc"],
            auth_results_header=msg["auth_results"],
            subject=msg["subject"],
            body_text=msg["body_text"],
            body_html=msg["body_html"],
            date_header=msg["date"],
            internal_date_ms=msg["internal_date_ms"],
            attachment_names=msg["attachment_names"],
            images=msg["images"],
            unreadable_parts=msg["unreadable_parts"],
        )

        # Record seen hash regardless of score so Low/safe emails are never re-scanned
        db.add(
            GmailSeenMessage(
                id=str(uuid.uuid4()),
                user_id=current_user.id,
                message_id_hash=msg_hash,
            )
        )
        existing_hashes.add(msg_hash)
        scanned += 1

        # Store only Medium/High risk alert essentials (never full email bodies)
        if result.risk_level in {"medium", "high"}:
            db.add(
                GmailFraudAlert(
                    id=str(uuid.uuid4()),
                    user_id=current_user.id,
                    gmail_message_id_hash=msg_hash,
                    sender_display=result.sender_display,
                    sender_email=result.sender_email,
                    subject=result.subject,
                    to_recipients=result.to_recipients,
                    cc_recipients=result.cc_recipients,
                    received_at=result.received_at,
                    risk_score=result.risk_score,
                    risk_level=result.risk_level,
                    scam_type=result.scam_type,
                    suspicious_items=result.suspicious_items,
                    reasons_en=result.reasons_en,
                    reasons_hi=result.reasons_hi,
                    what_could_happen_en=result.what_could_happen_en,
                    what_could_happen_hi=result.what_could_happen_hi,
                    recommended_actions_en=result.recommended_actions_en,
                    recommended_actions_hi=result.recommended_actions_hi,
                    unreadable_parts=result.unreadable_parts,
                    link_hashes=result.link_hashes,
                    is_read=False,
                )
            )
            new_alerts += 1
        else:
            low_count += 1

    conn.last_sync_at = datetime.now(timezone.utc)
    conn.updated_at = datetime.now(timezone.utc)
    db.commit()

    return {
        "empty_inbox": False,
        "fetched_count": len(msg_ids),
        "scanned_count": scanned,
        "skipped_count": skipped,
        "new_alerts_count": new_alerts,
        "low_count": low_count,
    }


@router.post("/mark-read", summary="Mark all unread Gmail fraud alerts as read (clears profile badge)")
def mark_gmail_alerts_read(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    updated = (
        db.query(GmailFraudAlert)
        .filter(GmailFraudAlert.user_id == current_user.id, GmailFraudAlert.is_read.is_(False))
        .update({"is_read": True}, synchronize_session=False)
    )
    db.commit()
    return {"marked_read": int(updated)}


@router.post("/{alert_id}/feedback", summary="Save user feedback (correct or false_alarm) for an alert")
def submit_gmail_alert_feedback(
    alert_id: str,
    payload: AlertFeedbackIn,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    alert = (
        db.query(GmailFraudAlert)
        .filter(GmailFraudAlert.id == alert_id, GmailFraudAlert.user_id == current_user.id)
        .first()
    )
    if not alert:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found.")
    alert.user_feedback = payload.feedback
    db.commit()
    return {"id": alert.id, "user_feedback": alert.user_feedback}


@router.patch("/consent", summary="Opt in/out of anonymous cross-user suspicious link count sharing")
def update_link_count_consent(
    payload: AlertConsentIn,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    conn = db.query(GmailConnection).filter(GmailConnection.user_id == current_user.id).first()
    if not conn:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Connect Gmail first.")
    conn.share_link_count_consent = payload.share_link_count_consent
    conn.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {"share_link_count_consent": conn.share_link_count_consent}


@router.post("/safe-preview", summary="Render mapped local HTML fixture in isolated headless Playwright (never visits email URLs)")
async def safe_preview_endpoint(payload: SafePreviewIn) -> dict:
    try:
        return await render_safe_preview(payload.url)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Safe Preview browser could not render right now: {exc}",
        ) from exc


_EML_MAX_BYTES = 10 * 1024 * 1024  # 10 MB
_EML_IMAGE_EXTS = (".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp")


@router.post("/inspect-eml", summary="Analyze an uploaded .eml file offline (HTML links, QR codes, EN/HI/MR; nothing stored)")
async def inspect_eml_upload(file: UploadFile = File(...)) -> dict:
    raw = await file.read(_EML_MAX_BYTES + 1)
    if not raw:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded .eml file is empty.")
    if len(raw) > _EML_MAX_BYTES:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="File must be 10 MB or smaller.")

    try:
        msg = stdlib_email.message_from_bytes(raw, policy=email_policy.default)
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Could not parse this .eml file.") from exc

    plain_parts: list[str] = []
    html_parts: list[str] = []
    attachment_names: list[str] = []
    images: list[dict] = []
    unreadable: list[str] = []

    if msg.is_multipart():
        for part in msg.walk():
            if part.is_multipart():
                continue
            ctype = (part.get_content_type() or "").lower()
            filename = (part.get_filename() or "").strip()
            if filename:
                attachment_names.append(filename[:120])

            is_image = ctype.startswith("image/") or filename.lower().endswith(_EML_IMAGE_EXTS)
            if is_image:
                label = filename or f"inline-image ({ctype or 'image'})"
                if len(images) >= 6:
                    unreadable.append(f"Could not check: {label} (too many images)")
                    continue
                payload = part.get_payload(decode=True)
                if not payload:
                    unreadable.append(f"Could not check: {label} (empty image)")
                elif len(payload) > 3 * 1024 * 1024:
                    unreadable.append(f"Could not check: {label} (larger than 3 MB)")
                else:
                    images.append({"label": label, "data": payload})
                continue

            if ctype == "text/plain" and not filename:
                try:
                    plain_parts.append(part.get_content())
                except Exception:
                    unreadable.append("Could not check: plain-text part")
            elif ctype == "text/html" and not filename:
                try:
                    html_parts.append(part.get_content())
                except Exception:
                    unreadable.append("Could not check: HTML body part")
    else:
        ctype = (msg.get_content_type() or "").lower()
        try:
            body_str = msg.get_content()
            if isinstance(body_str, str):
                if ctype == "text/html":
                    html_parts.append(body_str)
                else:
                    plain_parts.append(body_str)
        except Exception:
            unreadable.append("Could not check: email body")

    result = analyze_email_for_alert(
        from_header=str(msg.get("From") or ""),
        reply_to_header=str(msg.get("Reply-To") or ""),
        to_header=str(msg.get("To") or ""),
        cc_header=str(msg.get("Cc") or ""),
        auth_results_header=str(msg.get("Authentication-Results") or ""),
        subject=str(msg.get("Subject") or "(No subject)"),
        body_text="\n".join(str(p) for p in plain_parts)[:20000],
        body_html="\n".join(str(p) for p in html_parts)[:60000],
        date_header=str(msg.get("Date") or ""),
        attachment_names=attachment_names,
        images=images,
        unreadable_parts=unreadable,
    )

    return {
        "id": "eml-upload",
        "is_demo": False,
        "is_eml_upload": True,
        "filename": (file.filename or "email.eml")[:120],
        "sender_display": result.sender_display,
        "sender_email": result.sender_email,
        "subject": result.subject,
        "to_recipients": result.to_recipients,
        "cc_recipients": result.cc_recipients,
        "received_at": result.received_at.isoformat() if result.received_at else None,
        "risk_score": result.risk_score,
        "risk_level": result.risk_level,
        "scam_type": result.scam_type,
        "suspicious_items": result.suspicious_items,
        "reasons_en": result.reasons_en,
        "reasons_hi": result.reasons_hi,
        "what_could_happen_en": result.what_could_happen_en,
        "what_could_happen_hi": result.what_could_happen_hi,
        "recommended_actions_en": result.recommended_actions_en,
        "recommended_actions_hi": result.recommended_actions_hi,
        "unreadable_parts": result.unreadable_parts,
        "other_consenting_users_count": 0,
        "is_read": True,
        "user_feedback": None,
    }
