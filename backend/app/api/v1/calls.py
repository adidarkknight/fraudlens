from __future__ import annotations

import re
import uuid
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import enforce_rate_limit, get_current_user, get_optional_user
from app.models.entities import (
    CallEvent,
    CommunityReport,
    PhoneNumberRecord,
    RiskLevel,
    User,
)
from app.schemas.calls import (
    CallEventIn,
    CallEventOut,
    CallLookupOut,
    CallReportIn,
    OfflineCallCacheOut,
    OfflineCacheNumber,
)
from app.services.masking import mask_sensitive_data

router = APIRouter(prefix="/calls", tags=["Call Screening & Flags"], dependencies=[Depends(enforce_rate_limit)])

# High-frequency spam/telemarketing/scam-associated Indian prefix cues (heuristic only, never proof)
FLAGGED_PREFIXES = ("+91140", "+91160", "+918000", "+92", "+855", "+44", "+1800")


def normalize_phone_e164(raw: str) -> str:
    """Normalize phone number into E.164-ish form for Indian & international lookup."""
    cleaned = re.sub(r"[^\d+]", "", raw.strip())
    if not cleaned:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid phone number.")
    if cleaned.startswith("+"):
        return cleaned
    digits = re.sub(r"\D", "", cleaned)
    if len(digits) == 10 and digits[0] in "6789":
        return f"+91{digits}"
    if len(digits) == 11 and digits.startswith("0") and digits[1] in "6789":
        return f"+91{digits[1:]}"
    if len(digits) == 12 and digits.startswith("91"):
        return f"+{digits}"
    return f"+{digits}"


def ensure_demo_flagged_numbers(db: Session) -> None:
    """Seed clearly labelled DEMO test numbers for Phase 3 real-phone call screening tests."""
    demo_entries = [
        {
            "number_e164": "+919999900001",
            "prefix": "+91999",
            "region_reported": "DEMO — Simulated report (Jamtara/Delhi NCR pattern)",
            "risk_level": RiskLevel.HIGH,
            "report_count": 42,
            "tags": ["DEMO", "kyc_impersonation", "otp_scam"],
        },
        {
            "number_e164": "+911409990002",
            "prefix": "+91140",
            "region_reported": "DEMO — Simulated promotional/spam series",
            "risk_level": RiskLevel.MEDIUM,
            "report_count": 14,
            "tags": ["DEMO", "telemarketing", "loan_lure"],
        },
    ]
    changed = False
    for entry in demo_entries:
        exists = db.query(PhoneNumberRecord).filter(PhoneNumberRecord.number_e164 == entry["number_e164"]).first()
        if not exists:
            db.add(
                PhoneNumberRecord(
                    id=str(uuid.uuid4()),
                    number_e164=entry["number_e164"],
                    prefix=entry["prefix"],
                    region_reported=entry["region_reported"],
                    risk_level=entry["risk_level"],
                    report_count=entry["report_count"],
                    tags=entry["tags"],
                    is_demo=True,
                )
            )
            changed = True
    if changed:
        db.commit()


@router.get("/lookup", response_model=CallLookupOut, summary="Fast scam risk lookup for an unknown caller number")
def lookup_number(
    number: str = Query(..., min_length=4, max_length=24),
    db: Session = Depends(get_db),
) -> CallLookupOut:
    ensure_demo_flagged_numbers(db)
    e164 = normalize_phone_e164(number)
    rec = db.query(PhoneNumberRecord).filter(PhoneNumberRecord.number_e164 == e164).first()

    community_count = (
        db.query(CommunityReport)
        .filter(CommunityReport.target_type == "number", CommunityReport.target_value == e164)
        .count()
    )

    matched_prefix = next((p for p in FLAGGED_PREFIXES if e164.startswith(p)), None)
    reasons_en: list[str] = []
    reasons_hi: list[str] = []
    score = 0
    tags: list[str] = []
    region_reported: str | None = None
    is_demo = False
    report_count = community_count

    if rec:
        is_demo = rec.is_demo
        region_reported = rec.region_reported
        tags = list(rec.tags or [])
        report_count = max(rec.report_count, community_count)
        if rec.risk_level == RiskLevel.HIGH:
            score += 78
        elif rec.risk_level == RiskLevel.MEDIUM:
            score += 48
        label = "DEMO-seeded " if rec.is_demo else ""
        reasons_en.append(
            f"Matches {label}flagged scam number database ({report_count} report(s))."
        )
        reasons_hi.append(
            f"यह नंबर {label}फ़्लैग किए गए स्कैम डेटाबेस से मेल खाता है ({report_count} रिपोर्ट)।"
        )

    if matched_prefix:
        score = max(score, 40) if score < 40 else min(100, score + 10)
        reasons_en.append(f"Prefix {matched_prefix} is frequently linked with unsolicited or spoofing calls.")
        reasons_hi.append(f"प्रीफ़िक्स {matched_prefix} अक्सर अनचाही या स्पूफ कॉल से जुड़ा होता है।")

    if community_count > 0 and not rec:
        score += min(75, 25 * community_count)
        reasons_en.append(f"Reported by {community_count} community user(s).")
        reasons_hi.append(f"{community_count} उपयोगकर्ताओं ने इस नंबर की रिपोर्ट की है।")

    if not reasons_en:
        reasons_en.append("No reports found in FraudLens database. Stay cautious with unknown callers asking for money or OTP.")
        reasons_hi.append("FraudLens डेटाबेस में कोई रिपोर्ट नहीं मिली। पैसे या OTP माँगने वाली अनजान कॉल से सावधान रहें।")

    score = min(100, score)
    level = RiskLevel.HIGH if score >= 70 else RiskLevel.MEDIUM if score >= 35 else RiskLevel.LOW

    return CallLookupOut(
        number_e164=e164,
        risk_level=level,
        risk_score=score,
        matched_prefix=matched_prefix,
        region_reported=region_reported,
        report_count=report_count,
        tags=tags,
        reasons_en=reasons_en,
        reasons_hi=reasons_hi,
        is_demo=is_demo,
        found_in_db=rec is not None,
    )


@router.get("/cache", response_model=OfflineCallCacheOut, summary="Offline high/medium-risk cache snapshot for Android CallScreeningService")
def get_offline_cache(db: Session = Depends(get_db)) -> OfflineCallCacheOut:
    ensure_demo_flagged_numbers(db)
    rows = (
        db.query(PhoneNumberRecord)
        .filter(PhoneNumberRecord.risk_level.in_([RiskLevel.HIGH, RiskLevel.MEDIUM]))
        .order_by(PhoneNumberRecord.report_count.desc())
        .limit(500)
        .all()
    )
    return OfflineCallCacheOut(
        generated_at=datetime.now(timezone.utc),
        flagged_prefixes=list(FLAGGED_PREFIXES),
        numbers=[
            OfflineCacheNumber(
                number_e164=r.number_e164,
                risk_level=r.risk_level,
                region_reported=r.region_reported,
                report_count=r.report_count,
                tags=list(r.tags or []),
                is_demo=r.is_demo,
            )
            for r in rows
        ],
        demo_note="Entries tagged DEMO are simulated test records for safe device verification.",
    )


@router.post("/events", response_model=CallEventOut, status_code=status.HTTP_201_CREATED, summary="Log user action on an unknown call warning")
def log_call_event(
    payload: CallEventIn,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> CallEventOut:
    e164 = normalize_phone_e164(payload.number)
    ev = CallEvent(
        id=str(uuid.uuid4()),
        user_id=current_user.id,
        number_e164=e164,
        risk_level=payload.risk_level,
        user_action=payload.user_action,
    )
    db.add(ev)
    db.commit()
    db.refresh(ev)
    return CallEventOut(
        id=ev.id,
        number_e164=ev.number_e164,
        risk_level=ev.risk_level,
        user_action=ev.user_action,
        created_at=ev.created_at,
    )


@router.post("/report", response_model=CallLookupOut, status_code=status.HTTP_201_CREATED, summary="Report a suspected scam phone number")
def report_scam_number(
    payload: CallReportIn,
    current_user: Annotated[User | None, Depends(get_optional_user)],
    db: Annotated[Session, Depends(get_db)],
) -> CallLookupOut:
    e164 = normalize_phone_e164(payload.number)
    masked_desc = mask_sensitive_data(payload.description).masked_text if payload.description else None

    db.add(
        CommunityReport(
            id=str(uuid.uuid4()),
            user_id=current_user.id if current_user else None,
            target_type="number",
            target_value=e164,
            category=payload.category,
            description_masked=masked_desc,
            status="pending",
            is_demo=False,
        )
    )

    rec = db.query(PhoneNumberRecord).filter(PhoneNumberRecord.number_e164 == e164).first()
    if rec is None:
        db.add(
            PhoneNumberRecord(
                id=str(uuid.uuid4()),
                number_e164=e164,
                prefix=e164[:6],
                region_reported=payload.region_reported,
                risk_level=RiskLevel.MEDIUM,
                report_count=1,
                tags=[payload.category],
                is_demo=False,
            )
        )
    else:
        rec.report_count += 1
        if payload.region_reported and not rec.region_reported:
            rec.region_reported = payload.region_reported
        if rec.report_count >= 5:
            rec.risk_level = RiskLevel.HIGH
        elif rec.risk_level == RiskLevel.LOW:
            rec.risk_level = RiskLevel.MEDIUM
        tags = set(rec.tags or [])
        tags.add(payload.category)
        rec.tags = sorted(tags)

    db.commit()
    return lookup_number(number=e164, db=db)
