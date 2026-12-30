from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.crypto import sha256_hex
from app.core.database import get_db
from app.core.security import enforce_rate_limit, get_current_user, get_optional_user
from app.models.entities import (
    Alert,
    AlertSeverity,
    AlertStatus,
    Consent,
    ConsentScope,
    ConsentState,
    CreditLedgerEntry,
    LinkQuestionAnswer,
    LinkRecord,
    RiskLevel,
    RiskResult,
    Scan,
    ScanSource,
    User,
)
from app.api.v1.alerts import serialize_alert
from app.services.ws_manager import alert_ws_manager
from app.schemas.scans import (
    LinkCheckOut,
    LinkScanIn,
    MessageScanIn,
    QuickQuestionsIn,
    QuickQuestionsOut,
    ScanHistoryItem,
    ScanResultOut,
)
from app.services.extractor import extract_entities
from app.services.link_inspector import LinkInspectionResult, inspect_url
from app.services.masking import mask_sensitive_data
from app.services.risk_engine import assess_risk, score_to_level

router = APIRouter(prefix="/scans", tags=["Scans & Risk Engine"], dependencies=[Depends(enforce_rate_limit)])

POINTS_PER_UNIQUE_LINK = 10
DAILY_CREDIT_LIMIT = 50


def _upsert_link_record(db: Session, lr: LinkInspectionResult) -> None:
    existing = db.query(LinkRecord).filter(LinkRecord.url_hash == lr.url_hash).first()
    now = datetime.now(timezone.utc)
    if existing:
        existing.canonical_domain = lr.canonical_domain
        existing.domain_age_days = lr.domain_age_days
        existing.lookalike_target = lr.lookalike_target
        existing.is_shortener = lr.is_shortener
        existing.redirect_chain = lr.redirect_chain
        existing.reputation_source = lr.reputation_source
        existing.reputation_verdict = lr.reputation_verdict
        existing.last_checked_at = now
    else:
        db.add(
            LinkRecord(
                id=str(uuid.uuid4()),
                url_hash=lr.url_hash,
                canonical_domain=lr.canonical_domain,
                domain_age_days=lr.domain_age_days,
                lookalike_target=lr.lookalike_target,
                is_shortener=lr.is_shortener,
                redirect_chain=lr.redirect_chain,
                reputation_source=lr.reputation_source,
                reputation_verdict=lr.reputation_verdict,
                is_demo=False,
                last_checked_at=now,
            )
        )


def _to_link_out(lr: LinkInspectionResult) -> LinkCheckOut:
    return LinkCheckOut(
        url=lr.url,
        url_hash=lr.url_hash,
        canonical_domain=lr.canonical_domain,
        scheme_is_http=lr.scheme_is_http,
        is_shortener=lr.is_shortener,
        is_ip_literal=lr.is_ip_literal,
        is_punycode=lr.is_punycode,
        suspicious_tld=lr.suspicious_tld,
        lookalike_target=lr.lookalike_target,
        suspicious_keywords=lr.suspicious_keywords,
        domain_age_days=lr.domain_age_days,
        redirect_chain=lr.redirect_chain,
        reputation_source=lr.reputation_source,
        reputation_verdict=lr.reputation_verdict,
        ssrf_blocked=lr.ssrf_blocked,
        ssrf_reason=lr.ssrf_reason,
        link_score=lr.link_score,
    )


def _persist_scan(
    db: Session,
    user: User,
    source: ScanSource,
    lang: str,
    masked_text: str,
    entities_dict: dict,
    link_results: list[LinkInspectionResult],
    assessment,
) -> tuple[str, datetime]:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    expires = now + timedelta(days=max(7, settings.data_retention_days))

    scan_id = str(uuid.uuid4())
    scan = Scan(
        id=scan_id,
        user_id=user.id,
        source=source,
        lang=lang,
        masked_content=masked_text[:4000],
        content_hash=sha256_hex(masked_text),
        extracted_entities=entities_dict,
        created_at=now,
        expires_at=expires,
    )
    db.add(scan)
    db.flush()

    db.add(
        RiskResult(
            id=str(uuid.uuid4()),
            scan_id=scan_id,
            total_score=assessment.total_score,
            level=assessment.level,
            scam_type=assessment.scam_type,
            reasons={"en": assessment.reasons_en, "hi": assessment.reasons_hi},
            action_en=assessment.action_en,
            action_hi=assessment.action_hi,
            ai_used=assessment.ai_used,
            ai_fallback_reason=assessment.ai_fallback_reason,
            rules_score=assessment.rules_score,
            link_score=assessment.link_score,
            community_score=assessment.community_score,
            ai_score=assessment.ai_score,
            created_at=now,
        )
    )

    for lr in link_results:
        _upsert_link_record(db, lr)

    db.commit()
    return scan_id, now


@router.post("/message", response_model=ScanResultOut, summary="Check a message (SMS/email/WhatsApp text) for scam risk")
async def scan_message(
    payload: MessageScanIn,
    current_user: Annotated[User | None, Depends(get_optional_user)],
    db: Annotated[Session, Depends(get_db)],
) -> ScanResultOut:
    source = ScanSource(payload.source)

    # Enforce SMS consent if source is android_sms for authenticated user
    if source == ScanSource.ANDROID_SMS and current_user is not None:
        consent = (
            db.query(Consent)
            .filter(Consent.user_id == current_user.id, Consent.scope == ConsentScope.SMS_UNKNOWN_CHECK)
            .first()
        )
        if consent and consent.state in {ConsentState.DENIED, ConsentState.REVOKED}:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="SMS check consent is disabled. Enable it in Settings first.",
            )

    masking = mask_sensitive_data(payload.text)
    entities = extract_entities(payload.text)

    link_results: list[LinkInspectionResult] = []
    for url in entities.urls[:5]:
        lr = await inspect_url(url, allow_network=payload.allow_network_link_check)
        link_results.append(lr)

    assessment = await assess_risk(
        masked_text=masking.masked_text,
        entities=entities,
        link_results=link_results,
        db=db,
        use_ai=True,
    )

    now = datetime.now(timezone.utc)
    scan_id: str | None = None
    persisted = False
    if current_user is not None:
        scan_id, now = _persist_scan(
            db=db,
            user=current_user,
            source=source,
            lang=payload.lang,
            masked_text=masking.masked_text,
            entities_dict=entities.to_dict(),
            link_results=link_results,
            assessment=assessment,
        )
        persisted = True

    # Emit live masked alert to Analyst Dashboard WS for High/Medium detections
    if assessment.level in {RiskLevel.HIGH, RiskLevel.MEDIUM}:
        alert = Alert(
            id=str(uuid.uuid4()),
            scan_id=scan_id,
            severity=AlertSeverity(assessment.level.value),
            status=AlertStatus.NEW,
            scam_type=assessment.scam_type,
            masked_summary=masking.masked_text[:280],
            reasons={"en": assessment.reasons_en, "hi": assessment.reasons_hi},
            is_demo=False,
        )
        db.add(alert)
        db.commit()
        db.refresh(alert)
        await alert_ws_manager.broadcast("alert_created", serialize_alert(alert))

    return ScanResultOut(
        scan_id=scan_id,
        persisted=persisted,
        masked_text=masking.masked_text,
        masked_counts=masking.counts,
        extracted_entities=entities.to_dict(),
        links=[_to_link_out(lr) for lr in link_results],
        total_score=assessment.total_score,
        level=assessment.level,
        scam_type=assessment.scam_type,
        reasons_en=assessment.reasons_en,
        reasons_hi=assessment.reasons_hi,
        action_en=assessment.action_en,
        action_hi=assessment.action_hi,
        ai_used=assessment.ai_used,
        ai_fallback_reason=assessment.ai_fallback_reason,
        rules_score=assessment.rules_score,
        link_score=assessment.link_score,
        community_score=assessment.community_score,
        ai_score=assessment.ai_score,
        created_at=now,
    )


@router.post("/link", response_model=ScanResultOut, summary="Inspect a suspicious link without opening it on the user's device")
async def scan_link(
    payload: LinkScanIn,
    current_user: Annotated[User | None, Depends(get_optional_user)],
    db: Annotated[Session, Depends(get_db)],
) -> ScanResultOut:
    masking = mask_sensitive_data(payload.url)
    entities = extract_entities(payload.url)
    lr = await inspect_url(payload.url, allow_network=payload.allow_network_link_check)
    link_results = [lr]

    assessment = await assess_risk(
        masked_text=masking.masked_text,
        entities=entities,
        link_results=link_results,
        db=db,
        use_ai=True,
    )

    now = datetime.now(timezone.utc)
    scan_id: str | None = None
    persisted = False
    if current_user is not None:
        scan_id, now = _persist_scan(
            db=db,
            user=current_user,
            source=ScanSource.MANUAL_LINK,
            lang=payload.lang,
            masked_text=masking.masked_text,
            entities_dict=entities.to_dict(),
            link_results=link_results,
            assessment=assessment,
        )
        persisted = True

    return ScanResultOut(
        scan_id=scan_id,
        persisted=persisted,
        masked_text=masking.masked_text,
        masked_counts=masking.counts,
        extracted_entities=entities.to_dict(),
        links=[_to_link_out(lr)],
        total_score=assessment.total_score,
        level=assessment.level,
        scam_type=assessment.scam_type,
        reasons_en=assessment.reasons_en,
        reasons_hi=assessment.reasons_hi,
        action_en=assessment.action_en,
        action_hi=assessment.action_hi,
        ai_used=assessment.ai_used,
        ai_fallback_reason=assessment.ai_fallback_reason,
        rules_score=assessment.rules_score,
        link_score=assessment.link_score,
        community_score=assessment.community_score,
        ai_score=assessment.ai_score,
        created_at=now,
    )


@router.post("/questions", response_model=QuickQuestionsOut, summary="Evaluate 3 yes/no safety questions and award non-cash credits once per unique link")
def submit_quick_questions(
    payload: QuickQuestionsIn,
    current_user: Annotated[User | None, Depends(get_optional_user)],
    db: Annotated[Session, Depends(get_db)],
) -> QuickQuestionsOut:
    # Combine user answers with base risk score
    boost = 0
    if payload.asked_pay_or_otp:
        boost += 40
    if payload.rushed_or_threatened:
        boost += 25
    if payload.promised_reward_job_refund:
        boost += 25

    combined = min(100, max(payload.base_risk_score, int(round(payload.base_risk_score * 0.65 + boost))))
    if payload.asked_pay_or_otp and (payload.rushed_or_threatened or payload.promised_reward_job_refund):
        combined = max(combined, 75)
    caution = score_to_level(combined)

    if caution == RiskLevel.HIGH:
        title_en = "High caution — pause before opening or paying"
        title_hi = "उच्च सावधानी — खोलने या भुगतान से पहले रुकें"
        msg_en = "Your answers plus the risk check show strong scam warning signs. Do not click the link, pay, or share an OTP/PIN. Verify directly on the official app or website."
        msg_hi = "आपके उत्तर और जोखिम जाँच में गंभीर धोखाधड़ी के संकेत हैं। लिंक न खोलें, भुगतान न करें और OTP/PIN साझा न करें।"
    elif caution == RiskLevel.MEDIUM:
        title_en = "Proceed with caution"
        title_hi = "सावधानी के साथ आगे बढ़ें"
        msg_en = "Some warning signs are present. Double-check the sender through an independent, official source before taking action. Never share OTPs or PINs."
        msg_hi = "कुछ संदिग्ध संकेत मौजूद हैं। कोई भी कदम उठाने से पहले आधिकारिक स्रोत से पुष्टि करें।"
    else:
        title_en = "Lower warning signals — stay alert"
        title_hi = "कम चेतावनी संकेत — फिर भी सतर्क रहें"
        msg_en = "You answered No to the common scam lures and the score is in the Low band. Still, no check can guarantee a link is 100% safe — stay alert."
        msg_hi = "कम जोखिम संकेत मिले हैं, लेकिन कोई भी जाँच 100% सुरक्षा की गारंटी नहीं दे सकती — सतर्क रहें।"

    points_awarded = 0
    credit_note = "Sign in to earn non-cash awareness points once per unique link (no cash value)."
    requires_sign_in = current_user is None

    if current_user is not None:
        link_basis = (payload.link_url or payload.scan_id or "manual-check").strip().lower()
        link_hash = sha256_hex(link_basis)

        # Save answers when tied to a valid owned scan
        if payload.scan_id:
            owned = db.query(Scan).filter(Scan.id == payload.scan_id, Scan.user_id == current_user.id).first()
            if owned:
                db.add(
                    LinkQuestionAnswer(
                        id=str(uuid.uuid4()),
                        user_id=current_user.id,
                        scan_id=owned.id,
                        link_hash=link_hash,
                        answers={
                            "promised_reward_job_refund": payload.promised_reward_job_refund,
                            "asked_pay_or_otp": payload.asked_pay_or_otp,
                            "rushed_or_threatened": payload.rushed_or_threatened,
                        },
                        caution_level=caution,
                    )
                )

        # Check deduplication (once per unique link per user)
        already = (
            db.query(CreditLedgerEntry)
            .filter(
                CreditLedgerEntry.user_id == current_user.id,
                CreditLedgerEntry.unique_link_hash == link_hash,
            )
            .first()
        )
        if already:
            credit_note = "Points were already awarded for this unique link."
        else:
            start_of_day = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
            earned_today = (
                db.query(func.coalesce(func.sum(CreditLedgerEntry.points), 0))
                .filter(
                    CreditLedgerEntry.user_id == current_user.id,
                    CreditLedgerEntry.created_at >= start_of_day,
                )
                .scalar()
                or 0
            )
            if earned_today >= DAILY_CREDIT_LIMIT:
                credit_note = f"Daily credit limit ({DAILY_CREDIT_LIMIT} pts) reached. Try again tomorrow."
            else:
                award = min(POINTS_PER_UNIQUE_LINK, DAILY_CREDIT_LIMIT - int(earned_today))
                db.add(
                    CreditLedgerEntry(
                        id=str(uuid.uuid4()),
                        user_id=current_user.id,
                        unique_link_hash=link_hash,
                        points=award,
                        reason="Completed safety check questions (no cash value)",
                    )
                )
                points_awarded = award
                credit_note = f"+{award} awareness point(s) awarded (no cash value)."
        db.commit()

    return QuickQuestionsOut(
        caution_level=caution,
        combined_score=combined,
        title_en=title_en,
        title_hi=title_hi,
        message_en=msg_en,
        message_hi=msg_hi,
        points_awarded=points_awarded,
        credit_note=credit_note,
        requires_sign_in_to_save=requires_sign_in,
    )


@router.get("", response_model=list[ScanHistoryItem], summary="List masked scan history for authenticated user")
def list_my_scans(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    limit: int = Query(default=30, ge=1, le=100),
) -> list[ScanHistoryItem]:
    rows = (
        db.query(Scan, RiskResult)
        .join(RiskResult, RiskResult.scan_id == Scan.id)
        .filter(Scan.user_id == current_user.id)
        .order_by(Scan.created_at.desc())
        .limit(limit)
        .all()
    )
    return [
        ScanHistoryItem(
            id=scan.id,
            source=scan.source.value,
            masked_content=scan.masked_content,
            total_score=res.total_score,
            level=res.level,
            scam_type=res.scam_type,
            ai_used=res.ai_used,
            created_at=scan.created_at,
            expires_at=scan.expires_at,
        )
        for scan, res in rows
    ]
