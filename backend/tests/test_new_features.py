from __future__ import annotations

from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture()
def client() -> TestClient:
    return TestClient(app)


def _auth(uid: str, role: str = "user") -> dict:
    return {"Authorization": f"Bearer dev:fraudlens-test-secret:{uid}:{role}:{uid}@example.in"}


def test_family_protect_invite_accept_consent_alert_and_remove(client: TestClient) -> None:
    inviter = _auth("uid-fam-parent")
    invitee = _auth("uid-fam-child")

    inv = client.post(
        "/api/v1/family/invite",
        json={"invitee_email": "child@example.in"},
        headers=inviter,
    )
    assert inv.status_code == 201
    link_id = inv.json()["id"]
    code = inv.json()["invite_code"]
    assert inv.json()["status"] == "pending"

    # Invitee accepts WITH consent
    acc = client.post(
        "/api/v1/family/accept",
        json={"invite_code": code, "consent_share_high_risk": True},
        headers=invitee,
    )
    assert acc.status_code == 200
    assert acc.json()["status"] == "accepted"
    assert acc.json()["consent_share_high_risk"] is True

    # High-risk scan by invitee emits masked FamilyAlert to inviter
    scan = client.post(
        "/api/v1/scans/message",
        json={
            "text": "URGENT: SBI KYC expired! Share OTP 482910 at https://sbi-kyc-update.xyz",
            "allow_network_link_check": False,
        },
        headers=invitee,
    )
    assert scan.status_code == 200
    assert scan.json()["level"] == "high"

    alerts = client.get("/api/v1/family/alerts", headers=inviter)
    assert alerts.status_code == 200
    assert len(alerts.json()) >= 1
    assert "482910" not in alerts.json()[0]["masked_summary"]

    # Revoke sharing consent -> next high-risk scan must NOT add alert
    prev_count = len(alerts.json())
    rev = client.patch(
        f"/api/v1/family/links/{link_id}/consent",
        json={"consent_share_high_risk": False},
        headers=invitee,
    )
    assert rev.status_code == 200
    assert rev.json()["consent_share_high_risk"] is False

    client.post(
        "/api/v1/scans/message",
        json={
            "text": "URGENT: HDFC KYC blocked! Share OTP 556677 at https://hdfcbank-verify.top",
            "allow_network_link_check": False,
        },
        headers=invitee,
    )
    assert len(client.get("/api/v1/family/alerts", headers=inviter).json()) == prev_count

    # Either side can remove the link
    rm = client.delete(f"/api/v1/family/links/{link_id}", headers=inviter)
    assert rm.status_code == 204
    assert client.get("/api/v1/family/links", headers=invitee).json() == []


def test_breach_check_returns_honest_503_without_key(client: TestClient) -> None:
    bad = client.post("/api/v1/breach/check", json={"email": "not-an-email"})
    assert bad.status_code == 400

    res = client.post("/api/v1/breach/check", json={"email": "person@example.com"})
    assert res.status_code == 503
    assert "HIBP_API_KEY" in res.json()["detail"]


def test_demo_alerts_isolated_from_real_analytics(client: TestClient) -> None:
    admin_h = _auth("uid-demo-check-admin", "admin")
    before = client.get("/api/v1/alerts/stats", headers=admin_h).json()["total"]

    created = client.post(
        "/api/v1/demo-alerts",
        json={"feature_key": "screen_share", "title": "Simulated AnyDesk warning", "severity": "high"},
    )
    assert created.status_code == 201
    assert created.json()["is_demo"] is True

    after = client.get("/api/v1/alerts/stats", headers=admin_h).json()["total"]
    assert after == before  # strictly isolated!

    listed = client.get("/api/v1/demo-alerts").json()
    assert any(d["feature_key"] == "screen_share" and d["is_demo"] for d in listed)


def test_victim_report_tracking_lifecycle(client: TestClient) -> None:
    user_h = _auth("uid-report-tracker")
    created = client.post(
        "/api/v1/reports/incident",
        json={
            "incident_time": datetime.now(timezone.utc).isoformat(),
            "amount_inr": 8500.0,
            "txn_id": "UTR987654",
            "suspect_numbers": ["+919876543210"],
            "suspect_links": ["https://example.com/fake"],
            "notes": "Lost money via fake KYC call.",
            "evidence_refs": ["sms.png"],
        },
        headers=user_h,
    )
    assert created.status_code == 201
    rid = created.json()["id"]
    assert created.json()["status"] == "draft"

    upd = client.patch(
        f"/api/v1/reports/incident/{rid}/status",
        json={"status": "filed_portal", "ack_number": "ACK-2026-12345"},
        headers=user_h,
    )
    assert upd.status_code == 200
    assert upd.json()["status"] == "filed_portal"
    assert upd.json()["ack_number"] == "ACK-2026-12345"

    rows = client.get("/api/v1/reports/incident", headers=user_h).json()
    assert any(r["id"] == rid and r["ack_number"] == "ACK-2026-12345" for r in rows)


def test_voice_message_auth_and_validation(client: TestClient) -> None:
    # Unauthenticated list & upload must return 401
    assert client.get("/api/v1/assistant/voice-messages").status_code == 401
    unauth = client.post(
        "/api/v1/assistant/voice-message",
        files={"audio": ("clip.webm", b"fake", "audio/webm")},
        data={"lang": "en"},
    )
    assert unauth.status_code == 401

    # Unsupported mime rejected cleanly
    user_h = _auth("uid-voice-val")
    bad_mime = client.post(
        "/api/v1/assistant/voice-message",
        files={"audio": ("clip.txt", b"hello", "text/plain")},
        data={"lang": "en"},
        headers=user_h,
    )
    assert bad_mime.status_code == 400

    # Empty audio rejected cleanly
    empty_audio = client.post(
        "/api/v1/assistant/voice-message",
        files={"audio": ("clip.webm", b"", "audio/webm")},
        data={"lang": "en"},
        headers=user_h,
    )
    assert empty_audio.status_code == 400

    # Owner list returns empty initially, delete missing returns 404
    assert client.get("/api/v1/assistant/voice-messages", headers=user_h).json() == []
    assert client.delete("/api/v1/assistant/voice-messages/nonexistent-id", headers=user_h).status_code == 404

