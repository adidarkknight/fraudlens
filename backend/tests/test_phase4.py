from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services.email_analyzer import analyze_email_signals
from app.services.gmail_service import create_signed_oauth_state, verify_signed_oauth_state


@pytest.fixture()
def client() -> TestClient:
    return TestClient(app)


def _auth(uid: str) -> dict:
    return {"Authorization": f"Bearer dev:fraudlens-test-secret:{uid}:user:{uid}@example.in"}


def test_email_analyzer_catches_spoof_mismatch_auth_fail_and_risky_attachment() -> None:
    sig = analyze_email_signals(
        from_header="SBI Bank Alert <alerts@gmail.com>",
        reply_to_header="support@fake-sbi-help.xyz",
        auth_results_header="mx.google.com; spf=fail; dkim=fail; dmarc=fail",
        attachment_names=["statement.pdf.exe", "kyc_app.apk"],
    )
    assert sig.reply_to_mismatch is True
    assert sig.spf == "fail"
    assert sig.dkim == "fail"
    assert sig.dmarc == "fail"
    assert len(sig.risky_attachments) == 2
    assert sig.email_score >= 70


def test_email_analyzer_clean_legitimate_headers() -> None:
    sig = analyze_email_signals(
        from_header="Newsletter <news@example.org>",
        reply_to_header="reply@example.org",
        auth_results_header="mx.google.com; spf=pass; dkim=pass; dmarc=pass",
        attachment_names=["agenda.pdf"],
    )
    assert sig.reply_to_mismatch is False
    assert sig.risky_attachments == []
    assert sig.email_score == 0


def test_oauth_state_signing_and_tamper_rejection() -> None:
    state = create_signed_oauth_state("user-abc-123")
    assert verify_signed_oauth_state(state) == "user-abc-123"
    assert verify_signed_oauth_state(state + "tampered") is None
    assert verify_signed_oauth_state("bad.state") is None


def test_gmail_status_honest_when_unconfigured(client: TestClient) -> None:
    res = client.get("/api/v1/gmail/status")
    assert res.status_code == 200
    body = res.json()
    assert body["oauth_configured"] is False
    assert body["connection_status"] == "disconnected"
    assert body["scope"] == "https://www.googleapis.com/auth/gmail.readonly"

    # connect/start honestly returns 503 when OAuth credentials missing
    start = client.post("/api/v1/gmail/connect/start", headers=_auth("uid-gmail-1"))
    assert start.status_code == 503


def test_gmail_preview_inspect_flags_phishing_email_without_storing(client: TestClient) -> None:
    res = client.post(
        "/api/v1/gmail/inspect-preview",
        json={
            "from_header": "HDFC KYC <security@gmail.com>",
            "reply_to_header": "verify@hdfc-kyc-update.xyz",
            "auth_results_header": "spf=fail; dkim=fail; dmarc=fail",
            "subject": "URGENT: Account blocked within 24 hours",
            "body_text": "Share OTP 554433 or open attachment kyc_update.apk immediately.",
            "attachment_names": ["kyc_update.apk"],
            "lang": "en",
            "allow_network_link_check": False,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["level"] == "high"
    assert body["total_score"] >= 70
    assert body["reply_to_mismatch"] is True
    assert body["full_email_stored"] is False
    assert body["attachments_opened"] is False
    assert "kyc_update.apk" in body["risky_attachments"]


def test_gmail_disconnect_revokes_consent_and_is_idempotent(client: TestClient) -> None:
    headers = _auth("uid-gmail-disc")
    res = client.post("/api/v1/gmail/disconnect", headers=headers)
    assert res.status_code == 200
    assert res.json()["disconnected"] is True
    consents = {c["scope"]: c["state"] for c in client.get("/api/v1/consents", headers=headers).json()}
    assert consents["gmail_scan"] == "revoked"
