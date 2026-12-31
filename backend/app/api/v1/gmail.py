from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.crypto import decrypt_field, encrypt_field, mask_email, sha256_hex
from app.core.database import get_db
from app.core.security import enforce_rate_limit, get_current_user, get_optional_user
from app.models.entities import (
    AuditLog,
    Consent,
    ConsentScope,
    ConsentState,
    GmailConnection,
    GmailFraudAlert,
    GmailSeenMessage,
    RiskResult,
    Scan,
    ScanSource,
    User,
)
from app.schemas.gmail import (
    EmailPreviewInspectIn,
    EmailVerdictOut,
    GmailConnectStartOut,
    GmailMessageHeaderOut,
    GmailModeUpdateIn,
    GmailScanSelectedIn,
    GmailStatusOut,
)
from app.services.email_analyzer import analyze_email_signals
from app.services.extractor import extract_entities
from app.services.gmail_service import (
    GMAIL_READONLY_SCOPE,
    GmailReconnectRequired,
    build_google_oauth_url,
    create_signed_oauth_state,
    exchange_code_for_tokens,
    fetch_gmail_profile_email,
    fetch_message_for_inspection,
    list_recent_message_headers,
    refresh_access_token,
    revoke_google_token,
    verify_signed_oauth_state,
)
from app.services.link_inspector import inspect_url
from app.services.masking import mask_sensitive_data
from app.services.risk_engine import assess_risk, score_to_level

router = APIRouter(prefix="/gmail", tags=["Gmail Integration (gmail.readonly)"], dependencies=[Depends(enforce_rate_limit)])


async def _get_valid_access_token(conn: GmailConnection, db: Session) -> str:
    access_token = decrypt_field(conn.access_token_encrypted) if conn.access_token_encrypted else None
    refresh_token = decrypt_field(conn.refresh_token_encrypted) if conn.refresh_token_encrypted else None

    if refresh_token:
        try:
            refreshed = await refresh_access_token(refresh_token)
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
                detail="Gmail session expired or revoked. Please click Reconnect Gmail.",
            ) from exc

    if access_token:
        return access_token

    conn.status = "reconnect_required"
    db.commit()
    raise HTTPException(
        status_code=status.HTTP_409_CONFLICT,
        detail="Gmail reconnection required.",
    )


async def _run_email_inspection(
    from_header: str,
    reply_to_header: str | None,
    auth_results_header: str | None,
    subject: str,
    body_text: str,
    attachment_names: list[str],
    allow_network_link_check: bool,
    db: Session,
    message_id: str | None = None,
    preview_only: bool = False,
) -> EmailVerdictOut:
    header_signals = analyze_email_signals(
        from_header=from_header,
        reply_to_header=reply_to_header,
        auth_results_header=auth_results_header,
        attachment_names=attachment_names,
    )

    combined_text = f"Subject: {subject}\n{body_text}"
    masking = mask_sensitive_data(combined_text)
    entities = extract_entities(combined_text)

    link_results = []
    for url in entities.urls[:5]:
        lr = await inspect_url(url, allow_network=allow_network_link_check)
        link_results.append(lr)

    assessment = await assess_risk(
        masked_text=masking.masked_text,
        entities=entities,
        link_results=link_results,
        db=db,
        use_ai=True,
    )

    # Blend email authentication / header signals cleanly without letting AI dilute header failures
    total_score = min(
        100,
        max(
            header_signals.email_score,
            assessment.total_score + int(round(header_signals.email_score * 0.45)),
        ),
    )
    level = score_to_level(total_score)

    reasons_en = list(dict.fromkeys(header_signals.reasons_en + assessment.reasons_en))[:10]
    reasons_hi = list(dict.fromkeys(header_signals.reasons_hi + assessment.reasons_hi))[:10]

    return EmailVerdictOut(
        message_id=message_id,
        subject=subject[:180],
        sender_domain=header_signals.sender_domain,
        reply_to_domain=header_signals.reply_to_domain,
        reply_to_mismatch=header_signals.reply_to_mismatch,
        spf=header_signals.spf,
        dkim=header_signals.dkim,
        dmarc=header_signals.dmarc,
        attachment_names=header_signals.attachment_names,
        risky_attachments=header_signals.risky_attachments,
        total_score=total_score,
        level=level,
        scam_type=assessment.scam_type if assessment.scam_type != "low_signal" else ("email_phishing" if total_score >= 35 else "low_signal"),
        reasons_en=reasons_en,
        reasons_hi=reasons_hi,
        action_en=assessment.action_en,
        action_hi=assessment.action_hi,
        ai_used=assessment.ai_used,
        ai_fallback_reason=assessment.ai_fallback_reason,
        full_email_stored=False,
        attachments_opened=False,
        preview_only=preview_only,
    )


@router.get("/status", response_model=GmailStatusOut, summary="Check Gmail OAuth configuration and connection status")
def get_gmail_status(
    current_user: Annotated[User | None, Depends(get_optional_user)],
    db: Annotated[Session, Depends(get_db)],
) -> GmailStatusOut:
    settings = get_settings()
    if current_user is None:
        return GmailStatusOut(
            oauth_configured=settings.gmail_configured,
            connection_status="disconnected",
        )
    conn = db.query(GmailConnection).filter(GmailConnection.user_id == current_user.id).first()
    if not conn:
        return GmailStatusOut(
            oauth_configured=settings.gmail_configured,
            connection_status="disconnected",
        )
    return GmailStatusOut(
        oauth_configured=settings.gmail_configured,
        connection_status=conn.status,  # type: ignore[arg-type]
        email_masked=conn.email_masked,
        scan_mode=conn.scan_mode,  # type: ignore[arg-type]
        scope=GMAIL_READONLY_SCOPE,
        last_sync_at=conn.last_sync_at,
    )


@router.post("/connect/start", response_model=GmailConnectStartOut, summary="Start Google OAuth flow (gmail.readonly only)")
def start_gmail_connect(
    current_user: Annotated[User, Depends(get_current_user)],
) -> GmailConnectStartOut:
    settings = get_settings()
    if not settings.gmail_configured:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gmail OAuth is not configured yet. Add GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET to backend/.env.",
        )
    state = create_signed_oauth_state(current_user.id)
    return GmailConnectStartOut(auth_url=build_google_oauth_url(state), scope=GMAIL_READONLY_SCOPE)


@router.get("/connect/callback", summary="Handle Google OAuth callback, store encrypted tokens, and redirect back to web UI")
async def gmail_connect_callback(
    code: str = Query(...),
    state: str = Query(...),
    db: Session = Depends(get_db),
):
    frontend_base = get_settings().cors_origin_list[0].rstrip("/") if get_settings().cors_origin_list else "http://localhost:3000"
    user_id = verify_signed_oauth_state(state)
    if not user_id:
        return RedirectResponse(url=f"{frontend_base}/scan?tab=gmail&gmail=invalid_state", status_code=302)
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        return RedirectResponse(url=f"{frontend_base}/scan?tab=gmail&gmail=user_not_found", status_code=302)

    try:
        tokens = await exchange_code_for_tokens(code)
    except Exception:
        # Handle single-use authorization code reload cleanly instead of HTTP 500
        existing = db.query(GmailConnection).filter(GmailConnection.user_id == user.id).first()
        if existing and existing.status == "connected":
            return RedirectResponse(url=f"{frontend_base}/scan?tab=gmail&gmail=connected", status_code=302)
        return RedirectResponse(url=f"{frontend_base}/scan?tab=gmail&gmail=error", status_code=302)

    access_token = tokens.get("access_token", "")
    refresh_token = tokens.get("refresh_token")
    email_addr = await fetch_gmail_profile_email(access_token) if access_token else None

    conn = db.query(GmailConnection).filter(GmailConnection.user_id == user.id).first()
    if conn is None:
        conn = GmailConnection(id=str(uuid.uuid4()), user_id=user.id)
        db.add(conn)

    conn.email_masked = mask_email(email_addr)
    conn.access_token_encrypted = encrypt_field(access_token)
    if refresh_token:
        conn.refresh_token_encrypted = encrypt_field(refresh_token)
    conn.scopes = GMAIL_READONLY_SCOPE
    conn.status = "connected"
    conn.updated_at = datetime.now(timezone.utc)

    consent = db.query(Consent).filter(Consent.user_id == user.id, Consent.scope == ConsentScope.GMAIL_SCAN).first()
    if consent:
        consent.state = ConsentState.ALWAYS
    else:
        db.add(Consent(id=str(uuid.uuid4()), user_id=user.id, scope=ConsentScope.GMAIL_SCAN, state=ConsentState.ALWAYS))

    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            actor_id=user.id,
            actor_role=user.role.value,
            action="gmail.connected",
            target_type="gmail_connection",
            target_id=conn.id,
            details={"scope": GMAIL_READONLY_SCOPE},
        )
    )
    db.commit()
    return RedirectResponse(url=f"{frontend_base}/scan?tab=gmail&gmail=connected", status_code=302)


@router.patch("/mode", response_model=GmailStatusOut, summary="Switch between scanning selected emails or periodic new-email checks")
def update_scan_mode(
    payload: GmailModeUpdateIn,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> GmailStatusOut:
    conn = db.query(GmailConnection).filter(GmailConnection.user_id == current_user.id).first()
    if not conn:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Gmail is not connected.")
    conn.scan_mode = payload.scan_mode
    conn.updated_at = datetime.now(timezone.utc)
    db.commit()
    return get_gmail_status(current_user, db)


@router.get("/messages", response_model=list[GmailMessageHeaderOut], summary="List recent inbox message headers for user selection")
async def list_gmail_messages(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    limit: int = Query(default=10, ge=1, le=25),
) -> list[GmailMessageHeaderOut]:
    conn = db.query(GmailConnection).filter(GmailConnection.user_id == current_user.id).first()
    if not conn or conn.status == "disconnected":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Gmail is not connected.")
    token = await _get_valid_access_token(conn, db)
    try:
        items = await list_recent_message_headers(token, max_results=limit)
    except GmailReconnectRequired as exc:
        conn.status = "reconnect_required"
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Gmail token expired. Please click Reconnect Gmail.",
        ) from exc
    return [
        GmailMessageHeaderOut(
            id=i["id"],
            from_header=i["from"],
            subject=i["subject"],
            date=i["date"],
            snippet=i["snippet"],
        )
        for i in items
    ]


@router.post("/scan", response_model=list[EmailVerdictOut], summary="Scan selected Gmail messages (stores verdict & reasons only, never full emails)")
async def scan_selected_gmail(
    payload: GmailScanSelectedIn,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> list[EmailVerdictOut]:
    conn = db.query(GmailConnection).filter(GmailConnection.user_id == current_user.id).first()
    if not conn or conn.status == "disconnected":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Gmail is not connected.")

    token = await _get_valid_access_token(conn, db)
    settings = get_settings()
    verdicts: list[EmailVerdictOut] = []

    for msg_id in payload.message_ids:
        try:
            msg = await fetch_message_for_inspection(token, msg_id)
        except GmailReconnectRequired as exc:
            conn.status = "reconnect_required"
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Gmail token expired. Please click Reconnect Gmail.",
            ) from exc

        verdict = await _run_email_inspection(
            from_header=msg["from"],
            reply_to_header=msg["reply_to"],
            auth_results_header=msg["auth_results"],
            subject=msg["subject"],
            body_text=msg["body_text"],
            attachment_names=msg["attachment_names"],
            allow_network_link_check=True,
            db=db,
            message_id=msg_id,
            preview_only=False,
        )
        verdicts.append(verdict)

        # Store VERDICT AND REASONS ONLY — never store the full email body!
        now = datetime.now(timezone.utc)
        summary_only = f"[Gmail verdict only] From domain: {verdict.sender_domain} | Subject: {verdict.subject[:80]}"
        scan = Scan(
            id=str(uuid.uuid4()),
            user_id=current_user.id,
            source=ScanSource.GMAIL,
            lang=payload.lang,
            masked_content=summary_only,
            content_hash=sha256_hex(f"gmail:{msg_id}"),
            extracted_entities={
                "sender_domain": verdict.sender_domain,
                "reply_to_mismatch": verdict.reply_to_mismatch,
                "spf": verdict.spf,
                "dkim": verdict.dkim,
                "dmarc": verdict.dmarc,
                "risky_attachments": verdict.risky_attachments,
            },
            created_at=now,
            expires_at=now + timedelta(days=max(7, settings.data_retention_days)),
        )
        db.add(scan)
        db.flush()
        db.add(
            RiskResult(
                id=str(uuid.uuid4()),
                scan_id=scan.id,
                total_score=verdict.total_score,
                level=verdict.level,
                scam_type=verdict.scam_type,
                reasons={"en": verdict.reasons_en, "hi": verdict.reasons_hi},
                action_en=verdict.action_en,
                action_hi=verdict.action_hi,
                ai_used=verdict.ai_used,
                ai_fallback_reason=verdict.ai_fallback_reason,
                created_at=now,
            )
        )

    conn.last_sync_at = datetime.now(timezone.utc)
    db.commit()
    return verdicts


@router.post("/inspect-preview", response_model=EmailVerdictOut, summary="Inspect pasted email headers, attachment names & text without Gmail OAuth")
async def inspect_email_preview(
    payload: EmailPreviewInspectIn,
    db: Annotated[Session, Depends(get_db)],
) -> EmailVerdictOut:
    """Allows testing the real email phishing analyzer before connecting Google OAuth."""
    return await _run_email_inspection(
        from_header=payload.from_header,
        reply_to_header=payload.reply_to_header,
        auth_results_header=payload.auth_results_header,
        subject=payload.subject,
        body_text=payload.body_text,
        attachment_names=payload.attachment_names,
        allow_network_link_check=payload.allow_network_link_check,
        db=db,
        preview_only=True,
    )


@router.post("/disconnect", summary="Revoke Google OAuth token and delete all stored Gmail data")
async def disconnect_gmail(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict:
    conn = db.query(GmailConnection).filter(GmailConnection.user_id == current_user.id).first()
    revoked = False
    if conn:
        token_to_revoke = None
        if conn.refresh_token_encrypted:
            try:
                token_to_revoke = decrypt_field(conn.refresh_token_encrypted)
            except Exception:
                token_to_revoke = None
        elif conn.access_token_encrypted:
            try:
                token_to_revoke = decrypt_field(conn.access_token_encrypted)
            except Exception:
                token_to_revoke = None

        if token_to_revoke:
            revoked = await revoke_google_token(token_to_revoke)

        db.delete(conn)

    # Delete stored Gmail scan verdicts, fraud alerts, and seen message hashes for this user
    db.query(Scan).filter(Scan.user_id == current_user.id, Scan.source == ScanSource.GMAIL).delete()
    db.query(GmailFraudAlert).filter(GmailFraudAlert.user_id == current_user.id).delete()
    db.query(GmailSeenMessage).filter(GmailSeenMessage.user_id == current_user.id).delete()

    consent = db.query(Consent).filter(Consent.user_id == current_user.id, Consent.scope == ConsentScope.GMAIL_SCAN).first()
    if consent:
        consent.state = ConsentState.REVOKED

    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            actor_id=current_user.id,
            actor_role=current_user.role.value,
            action="gmail.disconnected",
            target_type="gmail_connection",
            target_id=current_user.id,
            details={"token_revoked": revoked},
        )
    )
    db.commit()
    return {"disconnected": True, "token_revoked": revoked, "gmail_scans_deleted": True}
