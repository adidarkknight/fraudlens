from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.core.database import Base, engine
from app.main import app
from app.models.entities import RiskLevel
from app.services.ai_service import AiScamAssessment, _sanitize_no_guarantee
from app.services.extractor import extract_entities
from app.services.link_inspector import detect_lookalike, validate_url_ssrf
from app.services.masking import mask_sensitive_data
from app.services.risk_engine import combine_scores, score_to_level

get_settings.cache_clear()
Base.metadata.create_all(bind=engine)


@pytest.fixture()
def client() -> TestClient:
    return TestClient(app)


def _auth(uid: str, role: str = "user") -> dict:
    return {"Authorization": f"Bearer dev:fraudlens-test-secret:{uid}:{role}:{uid}@example.in"}


def test_masking_hides_otp_pan_aadhaar_account_and_preserves_phone() -> None:
    sample = (
        "URGENT: Share OTP 482910 for a/c 123456789012. "
        "Verify PAN ABCDE1234F and Aadhaar 2345 6789 0123. "
        "Card 4111 1111 1111 1111. Call +919876543210."
    )
    res = mask_sensitive_data(sample)
    assert "482910" not in res.masked_text
    assert "123456789012" not in res.masked_text
    assert "ABCDE1234F" not in res.masked_text
    assert "2345 6789 0123" not in res.masked_text
    assert "4111 1111 1111 1111" not in res.masked_text
    assert "[REDACTED_OTP]" in res.masked_text
    assert "[REDACTED_PAN]" in res.masked_text
    assert "[REDACTED_AADHAAR_0123]" in res.masked_text
    assert "[REDACTED_CARD_1111]" in res.masked_text
    assert "+919876543210" in res.masked_text


def test_extractor_finds_links_upi_amounts_phones_and_hindi_cues() -> None:
    msg = (
        "तुरंत! आपका SBI खाता ब्लॉक हो जाएगा। ₹50,000 रिफंड पाने के लिए "
        "paynow@okaxis पर क्लिक करें http://bit.ly/fake-kyc या कॉल करें 9876543210।"
    )
    ent = extract_entities(msg)
    assert any("bit.ly/fake-kyc" in u for u in ent.urls)
    assert "+919876543210" in ent.phone_numbers
    assert "paynow@okaxis" in ent.upi_ids
    assert any("50,000" in a for a in ent.amounts)
    assert len(ent.urgency_phrases) >= 1
    assert len(ent.reward_phrases) >= 1


@pytest.mark.parametrize(
    "bad_url",
    [
        "http://127.0.0.1/admin",
        "http://localhost:8000/api/v1/health",
        "http://169.254.169.254/latest/meta-data/",
        "http://10.0.0.5/internal",
        "http://192.168.1.1/router",
        "file:///etc/passwd",
        "javascript:alert(1)",
    ],
)
def test_ssrf_blocks_internal_and_non_http_urls(bad_url: str) -> None:
    ok, reason = validate_url_ssrf(bad_url, resolve_dns=False)
    assert ok is False
    assert reason


def test_lookalike_detection_flags_fakes_and_respects_official() -> None:
    assert detect_lookalike("sbi-kyc-update.xyz") == "sbi"
    assert detect_lookalike("hdfcbank-verify.top") == "hdfc"
    assert detect_lookalike("onlinesbi.sbi") is None
    assert detect_lookalike("hdfcbank.com") is None
    assert detect_lookalike("uidai.gov.in") is None


def test_scoring_bands_and_ai_dilution_floor() -> None:
    assert score_to_level(0) == RiskLevel.LOW
    assert score_to_level(34) == RiskLevel.LOW
    assert score_to_level(35) == RiskLevel.MEDIUM
    assert score_to_level(69) == RiskLevel.MEDIUM
    assert score_to_level(70) == RiskLevel.HIGH
    assert score_to_level(100) == RiskLevel.HIGH

    low_ai = AiScamAssessment(
        risk_score=5,
        scam_type="low_signal",
        reasons_en=["looks ok"],
        reasons_hi=["ठीक दिखता है"],
        action_en="Stay alert.",
        action_hi="सतर्क रहें।",
    )
    # Strong rules/link score MUST NOT be diluted down to Low by a rogue AI score
    combined = combine_scores(rules_score=75, link_score=80, community_score=0, ai_assessment=low_ai)
    assert combined >= 70
    assert "100% safe" not in _sanitize_no_guarantee("This link is 100% safe!", "en").lower()


def test_message_scan_anonymous_preview_masks_and_falls_back_cleanly(client: TestClient) -> None:
    res = client.post(
        "/api/v1/scans/message",
        json={
            "text": "URGENT: Your SBI KYC expired! Share OTP 998877 or click https://sbi-kyc-update.xyz/login",
            "lang": "en",
            "allow_network_link_check": False,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["persisted"] is False
    assert body["level"] == "high"
    assert body["total_score"] >= 70
    assert "998877" not in body["masked_text"]
    assert body["ai_used"] is False
    assert body["ai_fallback_reason"] == "gemini_api_key_missing"
    assert "100% safe" not in body["action_en"].lower()


def test_authenticated_scan_history_credits_dedupe_and_daily_cap(client: TestClient) -> None:
    headers = _auth("uid-phase2-user")

    # History & credits require auth
    assert client.get("/api/v1/scans").status_code == 401
    assert client.get("/api/v1/credits/summary").status_code == 401

    # Persisted scan
    scan = client.post(
        "/api/v1/scans/link",
        json={"url": "https://example.com/harmless-test", "lang": "en", "allow_network_link_check": False},
        headers=headers,
    )
    assert scan.status_code == 200
    scan_id = scan.json()["scan_id"]
    assert scan.json()["persisted"] is True
    assert scan_id

    # History now includes the scan
    hist = client.get("/api/v1/scans", headers=headers)
    assert hist.status_code == 200
    assert any(item["id"] == scan_id for item in hist.json())

    # First answer awards 10 points (whatever the answer!)
    q1 = client.post(
        "/api/v1/scans/questions",
        json={
            "link_url": "https://example.com/harmless-test",
            "scan_id": scan_id,
            "base_risk_score": 15,
            "promised_reward_job_refund": False,
            "asked_pay_or_otp": False,
            "rushed_or_threatened": False,
        },
        headers=headers,
    )
    assert q1.status_code == 200
    assert q1.json()["points_awarded"] == 10

    # Answering again for the SAME unique link awards 0 points
    q2 = client.post(
        "/api/v1/scans/questions",
        json={
            "link_url": "https://example.com/harmless-test",
            "scan_id": scan_id,
            "base_risk_score": 15,
            "promised_reward_job_refund": True,
            "asked_pay_or_otp": True,
            "rushed_or_threatened": True,
        },
        headers=headers,
    )
    assert q2.status_code == 200
    assert q2.json()["points_awarded"] == 0
    assert q2.json()["caution_level"] == "high"

    # Daily limit (50 pts = 5 unique links) enforced
    for i in range(6):
        client.post(
            "/api/v1/scans/questions",
            json={
                "link_url": f"https://example.com/test-unique-{i}",
                "base_risk_score": 10,
                "promised_reward_job_refund": False,
                "asked_pay_or_otp": False,
                "rushed_or_threatened": False,
            },
            headers=headers,
        )
    summary = client.get("/api/v1/credits/summary", headers=headers).json()
    assert summary["earned_today"] == 50
    assert summary["total_points"] == 50
    assert "no cash" in summary["no_cash_value_notice"].lower()


def test_sms_consent_denied_blocks_android_sms_scan(client: TestClient) -> None:
    headers = _auth("uid-sms-consent")
    client.put("/api/v1/consents/sms_unknown_check", json={"state": "denied"}, headers=headers)
    blocked = client.post(
        "/api/v1/scans/message",
        json={"text": "test sms from unknown sender", "source": "android_sms", "allow_network_link_check": False},
        headers=headers,
    )
    assert blocked.status_code == 403


def test_ask_fraudlens_fallback_in_english_and_hindi(client: TestClient) -> None:
    en = client.post("/api/v1/assistant/ask", json={"question": "Someone asked for my OTP", "lang": "en"})
    assert en.status_code == 200
    assert "never share" in en.json()["reply"].lower()
    assert en.json()["ai_used"] is False

    hi = client.post("/api/v1/assistant/ask", json={"question": "मेरे पैसे कट गए", "lang": "hi"})
    assert hi.status_code == 200
    assert "1930" in hi.json()["reply"]


def test_ask_secret_guardrail_distinguishes_warning_from_request() -> None:
    from app.services.ai_service import _is_asking_for_secret

    assert _is_asking_for_secret("Never share your OTP with anyone.") is False
    assert _is_asking_for_secret("Do not enter your UPI PIN on unknown links.") is False
    assert _is_asking_for_secret("Please send me your OTP to verify.") is True
    assert _is_asking_for_secret("Enter your password below.") is True
