from __future__ import annotations

from dataclasses import dataclass, field
from typing import Optional

from sqlalchemy.orm import Session

from app.models.entities import CommunityReport, PhoneNumberRecord, RiskLevel
from app.services.ai_service import AiScamAssessment, analyze_with_gemini
from app.services.extractor import ExtractedEntities
from app.services.link_inspector import LinkInspectionResult


@dataclass
class RiskAssessmentOutput:
    total_score: int
    level: RiskLevel
    scam_type: str
    reasons_en: list[str] = field(default_factory=list)
    reasons_hi: list[str] = field(default_factory=list)
    action_en: str = ""
    action_hi: str = ""
    ai_used: bool = False
    ai_fallback_reason: Optional[str] = None
    rules_score: int = 0
    link_score: int = 0
    community_score: int = 0
    ai_score: Optional[int] = None


def score_to_level(score: int) -> RiskLevel:
    if score >= 70:
        return RiskLevel.HIGH
    if score >= 35:
        return RiskLevel.MEDIUM
    return RiskLevel.LOW


def _compute_rules_score(entities: ExtractedEntities) -> tuple[int, str, list[str], list[str]]:
    score = 0
    reasons_en: list[str] = []
    reasons_hi: list[str] = []
    scam_type = "low_signal"

    if entities.credential_phrases:
        score += min(45, 25 + 10 * (len(entities.credential_phrases) - 1))
        scam_type = "credential_or_otp_scam"
        reasons_en.append(
            f"Requests sensitive action or credentials ({', '.join(entities.credential_phrases[:3])})."
        )
        reasons_hi.append(
            f"संवेदनशील जानकारी या कार्रवाई की मांग ({', '.join(entities.credential_phrases[:3])})।"
        )

    if entities.urgency_phrases:
        score += min(30, 15 + 6 * (len(entities.urgency_phrases) - 1))
        if scam_type == "low_signal":
            scam_type = "urgency_or_threat_scam"
        reasons_en.append(
            f"Uses urgency or threat language ({', '.join(entities.urgency_phrases[:3])})."
        )
        reasons_hi.append(
            f"जल्दबाज़ी या धमकी वाली भाषा ({', '.join(entities.urgency_phrases[:3])})।"
        )

    if entities.reward_phrases:
        score += min(28, 16 + 6 * (len(entities.reward_phrases) - 1))
        if scam_type == "low_signal":
            scam_type = "reward_or_job_lure"
        reasons_en.append(
            f"Promises a reward, refund, lottery, or easy income ({', '.join(entities.reward_phrases[:3])})."
        )
        reasons_hi.append(
            f"इनाम, रिफंड, लॉटरी या आसान कमाई का लालच ({', '.join(entities.reward_phrases[:3])})।"
        )

    if entities.impersonation_terms and (entities.urgency_phrases or entities.urls or entities.credential_phrases):
        score += 18
        if scam_type in {"low_signal", "urgency_or_threat_scam"}:
            scam_type = "brand_or_govt_impersonation"
        reasons_en.append(
            f"Mentions trusted organizations alongside action cues ({', '.join(entities.impersonation_terms[:3])})."
        )
        reasons_hi.append(
            f"विश्वसनीय संस्थानों के नाम के साथ कार्रवाई का दबाव ({', '.join(entities.impersonation_terms[:3])})।"
        )

    if entities.upi_ids:
        score += 10
        reasons_en.append(f"Contains UPI ID(s) requesting attention: {', '.join(entities.upi_ids[:2])}.")
        reasons_hi.append(f"संदेश में UPI ID शामिल है: {', '.join(entities.upi_ids[:2])}।")

    if entities.amounts and (entities.reward_phrases or entities.urgency_phrases):
        score += 8
        reasons_en.append(f"References money amount ({', '.join(entities.amounts[:2])}) with pressure or reward cues.")
        reasons_hi.append(f"दबाव या लालच के साथ राशि ({', '.join(entities.amounts[:2])}) का उल्लेख।")

    return min(100, score), scam_type, reasons_en, reasons_hi


def _lookup_community_signals(
    db: Optional[Session],
    entities: ExtractedEntities,
    link_results: list[LinkInspectionResult],
) -> tuple[int, list[str], list[str]]:
    if db is None:
        return 0, [], []

    score = 0
    reasons_en: list[str] = []
    reasons_hi: list[str] = []

    for phone in entities.phone_numbers:
        rec = db.query(PhoneNumberRecord).filter(PhoneNumberRecord.number_e164 == phone).first()
        if rec and rec.risk_level in {RiskLevel.HIGH, RiskLevel.MEDIUM}:
            pts = 35 if rec.risk_level == RiskLevel.HIGH else 18
            score += pts
            label = "DEMO-seeded " if rec.is_demo else ""
            reasons_en.append(
                f"Phone number {phone} matches {label}reported scam records ({rec.report_count} reports)."
            )
            reasons_hi.append(
                f"फ़ोन नंबर {phone} {label}रिपोर्ट किए गए स्कैम रिकॉर्ड से मेल खाता है ({rec.report_count} रिपोर्ट)।"
            )

    domains = {lr.canonical_domain for lr in link_results if lr.canonical_domain}
    for domain in domains:
        count = (
            db.query(CommunityReport)
            .filter(CommunityReport.target_type == "domain", CommunityReport.target_value == domain)
            .count()
        )
        if count > 0:
            score += min(35, 15 * count)
            reasons_en.append(f"Domain {domain} has {count} community scam report(s).")
            reasons_hi.append(f"डोमेन {domain} के खिलाफ {count} सामुदायिक रिपोर्ट मौजूद हैं।")

    for upi in entities.upi_ids:
        count = (
            db.query(CommunityReport)
            .filter(CommunityReport.target_type == "upi", CommunityReport.target_value == upi)
            .count()
        )
        if count > 0:
            score += min(35, 15 * count)
            reasons_en.append(f"UPI ID {upi} has {count} community scam report(s).")
            reasons_hi.append(f"UPI ID {upi} के खिलाफ {count} सामुदायिक रिपोर्ट मौजूद हैं।")

    return min(100, score), reasons_en, reasons_hi


def _default_actions(level: RiskLevel) -> tuple[str, str]:
    if level == RiskLevel.HIGH:
        return (
            "Do NOT click links, share OTP/PIN, or send money. Block and verify directly through your bank's official app. If money was lost, call 1930 and report at cybercrime.gov.in.",
            "लिंक न खोलें, OTP/PIN साझा न करें और पैसे न भेजें। आधिकारिक बैंक ऐप से पुष्टि करें। पैसे कटने पर तुरंत 1930 पर कॉल करें और cybercrime.gov.in पर रिपोर्ट करें।",
        )
    if level == RiskLevel.MEDIUM:
        return (
            "Pause before acting. Verify this request using an official phone number or app before clicking links or paying. Never share OTPs or PINs.",
            "कोई भी कदम उठाने से पहले रुकें। लिंक खोलने या भुगतान से पहले आधिकारिक ऐप या नंबर से पुष्टि करें। OTP या PIN कभी साझा न करें।",
        )
    return (
        "No strong scam indicators were found by current checks, but no automated check can guarantee safety. Stay cautious with unexpected links, payments, or OTP requests.",
        "मौजूदा जाँच में कोई बड़ा स्कैम संकेत नहीं मिला, लेकिन कोई भी जाँच पूर्ण सुरक्षा की गारंटी नहीं दे सकती। अनजान लिंक, भुगतान या OTP अनुरोध से सावधान रहें।",
    )


def combine_scores(
    rules_score: int,
    link_score: int,
    community_score: int,
    ai_assessment: Optional[AiScamAssessment],
) -> int:
    """Combine signals into a 0–100 score.

    Strong deterministic/reputation/community hits cannot be diluted down by AI.
    """
    deterministic_base = min(100, int(round(max(rules_score, link_score) + 0.35 * min(rules_score, link_score) + 0.5 * community_score)))
    if ai_assessment is None:
        return min(100, max(0, deterministic_base))

    blended = int(round(0.6 * deterministic_base + 0.4 * ai_assessment.risk_score))
    # Safety floor: if deterministic/Web Risk/community flags are already strong, don't let AI downgrade below floor
    floor = max(
        rules_score if rules_score >= 65 else 0,
        link_score if link_score >= 70 else 0,
        community_score if community_score >= 60 else 0,
    )
    return min(100, max(0, max(blended, floor)))


async def assess_risk(
    masked_text: str,
    entities: ExtractedEntities,
    link_results: list[LinkInspectionResult],
    db: Optional[Session] = None,
    use_ai: bool = True,
) -> RiskAssessmentOutput:
    rules_score, scam_type, r_en, r_hi = _compute_rules_score(entities)
    link_score = max((lr.link_score for lr in link_results), default=0)
    community_score, c_en, c_hi = _lookup_community_signals(db, entities, link_results)

    reasons_en = list(r_en)
    reasons_hi = list(r_hi)
    for lr in link_results:
        reasons_en.extend(lr.reasons_en)
        reasons_hi.extend(lr.reasons_hi)
    reasons_en.extend(c_en)
    reasons_hi.extend(c_hi)

    ai_assessment: Optional[AiScamAssessment] = None
    ai_fallback_reason: Optional[str] = None
    if use_ai:
        ai_assessment, ai_fallback_reason = await analyze_with_gemini(
            masked_text=masked_text,
            extracted_summary=entities.to_dict(),
            link_summaries=[lr.to_dict() for lr in link_results],
        )
    else:
        ai_fallback_reason = "ai_disabled_for_request"

    total = combine_scores(rules_score, link_score, community_score, ai_assessment)
    level = score_to_level(total)

    if ai_assessment is not None:
        if scam_type == "low_signal" and ai_assessment.scam_type:
            scam_type = ai_assessment.scam_type
        for item in ai_assessment.reasons_en:
            if item not in reasons_en:
                reasons_en.append(item)
        for item in ai_assessment.reasons_hi:
            if item not in reasons_hi:
                reasons_hi.append(item)
        action_en = ai_assessment.action_en
        action_hi = ai_assessment.action_hi
    else:
        action_en, action_hi = _default_actions(level)
        if not reasons_en:
            reasons_en.append("No high-risk keywords or malicious link traits detected by rules.")
            reasons_hi.append("नियम-आधारित जाँच में कोई उच्च-जोखिम संकेत नहीं मिला।")

    # Deduplicate while preserving order
    reasons_en = list(dict.fromkeys(reasons_en))[:8]
    reasons_hi = list(dict.fromkeys(reasons_hi))[:8]

    return RiskAssessmentOutput(
        total_score=total,
        level=level,
        scam_type=scam_type,
        reasons_en=reasons_en,
        reasons_hi=reasons_hi,
        action_en=action_en,
        action_hi=action_hi,
        ai_used=ai_assessment is not None,
        ai_fallback_reason=ai_fallback_reason,
        rules_score=rules_score,
        link_score=link_score,
        community_score=community_score,
        ai_score=ai_assessment.risk_score if ai_assessment is not None else None,
    )
