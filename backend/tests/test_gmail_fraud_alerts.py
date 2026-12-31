from __future__ import annotations

import io
import uuid
from unittest.mock import AsyncMock, patch

import pytest
import qrcode
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.main import app
from app.models.entities import GmailConnection, GmailFraudAlert, GmailSeenMessage, User
from app.services.gmail_alert_scanner import (
    analyze_email_for_alert,
    decode_qr_from_image_bytes,
    score_to_gmail_alert_level,
)


@pytest.fixture()
def client() -> TestClient:
    return TestClient(app)


@pytest.fixture()
def db_session():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _make_qr_png(payload: str) -> bytes:
    img = qrcode.make(payload)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_gmail_alert_thresholds():
    assert score_to_gmail_alert_level(0) == "low"
    assert score_to_gmail_alert_level(39) == "low"
    assert score_to_gmail_alert_level(40) == "medium"
    assert score_to_gmail_alert_level(69) == "medium"
    assert score_to_gmail_alert_level(70) == "high"
    assert score_to_gmail_alert_level(100) == "high"


def test_demo_endpoint_no_auth_and_real_qr_decode(client: TestClient):
    res = client.get("/api/v1/gmail/alerts/demo")
    assert res.status_code == 200
    data = res.json()
    assert data["is_demo"] is True
    alerts = data["alerts"]
    assert len(alerts) == 5

    by_id = {a["id"]: a for a in alerts}
    assert by_id["demo-safe-1"]["risk_level"] == "low"
    assert by_id["demo-link-2"]["risk_level"] == "high"
    assert by_id["demo-qr-3"]["risk_level"] == "high"
    assert by_id["demo-hindi-4"]["risk_level"] == "high"
    assert by_id["demo-marathi-5"]["risk_level"] == "high"

    qr_items = [x for x in by_id["demo-qr-3"]["suspicious_items"] if x["kind"] == "qr"]
    assert len(qr_items) == 1
    assert qr_items[0]["value"] == "http://bit.ly/parcel-customs-demo.example"
    # HTML link text mismatch detected in text-link fraud
    assert any("actually points to" in r for r in by_id["demo-link-2"]["reasons_en"])
    # Hindi & Marathi languages detected
    assert any("Hindi" in r for r in by_id["demo-hindi-4"]["reasons_en"])
    assert any("Marathi" in r for r in by_id["demo-marathi-5"]["reasons_en"])


def test_unreadable_image_marked_could_not_check():
    payloads, err = decode_qr_from_image_bytes(b"not-a-real-image", label="broken.png")
    assert payloads == []
    assert err is not None
    assert "Could not check" in err

    res = analyze_email_for_alert(
        from_header="Friend <friend@college.example>",
        subject="Photo attached",
        body_text="See image.",
        unreadable_parts=[err],
    )
    assert any("Could not check" in u for u in res.unreadable_parts)
    assert any("could not be read" in r.lower() for r in res.reasons_en)


def test_raw_ip_and_offline_guarantee():
    with patch("httpx.AsyncClient") as mock_http:
        res = analyze_email_for_alert(
            from_header="HDFC Support <help@random-mail.example>",
            reply_to_header="collect@other-site.example",
            auth_results_header="spf=fail dkim=fail dmarc=fail",
            subject="Urgent: verify OTP immediately",
            body_text="Click http://192.0.2.45/login to confirm password and KYC.",
            images=[{"label": "pay.png", "data": _make_qr_png("http://bit.ly/qr-test.example")}],
        )
        mock_http.assert_not_called()

    assert res.risk_level == "high"
    assert any("raw IP address" in r for r in res.reasons_en)
    assert any(i["kind"] == "qr" for i in res.suspicious_items)


def _auth_headers(uid: str, email: str) -> dict[str, str]:
    from app.core.config import get_settings

    secret = get_settings().dev_auth_secret
    return {"Authorization": f"Bearer dev:{secret}:{uid}:user:{email}"}


def test_sync_dedup_isolation_consent_count_feedback_and_disconnect(client: TestClient, db_session: Session):
    headers_a = _auth_headers("gm-user-a", "alice@test.example")
    headers_b = _auth_headers("gm-user-b", "bob@test.example")

    # Ensure both users exist via /me
    assert client.get("/api/v1/me", headers=headers_a).status_code == 200
    assert client.get("/api/v1/me", headers=headers_b).status_code == 200

    user_a = db_session.query(User).filter(User.firebase_uid == "gm-user-a").first()
    user_b = db_session.query(User).filter(User.firebase_uid == "gm-user-b").first()
    assert user_a and user_b

    from app.core.crypto import encrypt_field

    db_session.add(
        GmailConnection(
            id=str(uuid.uuid4()),
            user_id=user_a.id,
            email_masked="a***e@test.example",
            access_token_encrypted=encrypt_field("fake-access-a"),
            status="connected",
            share_link_count_consent=True,
        )
    )
    db_session.add(
        GmailConnection(
            id=str(uuid.uuid4()),
            user_id=user_b.id,
            email_masked="b***b@test.example",
            access_token_encrypted=encrypt_field("fake-access-b"),
            status="connected",
            share_link_count_consent=False,
        )
    )
    db_session.commit()

    fraud_msg = {
        "id": "msg-fraud-1",
        "from": "SBI Alert <alerts@fake-sender.example>",
        "reply_to": "reply@other.example",
        "to": "alice@test.example",
        "cc": "team@test.example",
        "auth_results": "spf=fail dmarc=fail",
        "subject": "Urgent: KYC suspended",
        "date": "Wed, 31 Dec 2026 10:00:00 +0000",
        "internal_date_ms": "1798711200000",
        "body_text": "Verify OTP immediately at http://sbi-kyc-shared.example/login",
        "body_html": "",
        "attachment_names": [],
        "images": [],
        "unreadable_parts": [],
    }
    safe_msg = {
        "id": "msg-safe-1",
        "from": "Classmate <peer@school.example>",
        "reply_to": "",
        "to": "alice@test.example",
        "cc": "",
        "auth_results": "spf=pass dkim=pass dmarc=pass",
        "subject": "Notes",
        "date": "Wed, 31 Dec 2026 09:00:00 +0000",
        "internal_date_ms": "1798707600000",
        "body_text": "Here are today's notes.",
        "body_html": "",
        "attachment_names": [],
        "images": [],
        "unreadable_parts": [],
    }

    with (
        patch("app.api.v1.gmail_alerts.list_inbox_message_ids", new=AsyncMock(return_value=["msg-fraud-1", "msg-safe-1"])),
        patch(
            "app.api.v1.gmail_alerts.fetch_message_with_images_for_alert_scan",
            new=AsyncMock(side_effect=lambda _tok, mid: fraud_msg if mid == "msg-fraud-1" else safe_msg),
        ),
    ):
        sync1 = client.post("/api/v1/gmail/alerts/sync", headers=headers_a)
        assert sync1.status_code == 200
        s1 = sync1.json()
        assert s1["scanned_count"] == 2
        assert s1["new_alerts_count"] == 1
        assert s1["low_count"] == 1

        # Second sync MUST skip both already-seen emails (never scan twice!)
        sync2 = client.post("/api/v1/gmail/alerts/sync", headers=headers_a)
        assert sync2.status_code == 200
        assert sync2.json()["scanned_count"] == 0
        assert sync2.json()["skipped_count"] == 2

    # User A sees 1 unread High alert; User B sees 0
    list_a = client.get("/api/v1/gmail/alerts", headers=headers_a).json()
    assert list_a["unread_count"] == 1
    assert len(list_a["alerts"]) == 1
    alert_id = list_a["alerts"][0]["id"]
    assert list_a["alerts"][0]["other_consenting_users_count"] == 0
    assert list_a["alerts"][0]["cc_recipients"] == ["team@test.example"]

    list_b_before = client.get("/api/v1/gmail/alerts", headers=headers_b).json()
    assert list_b_before["alerts"] == []

    # User B cannot submit feedback on User A's alert
    fb_denied = client.post(
        f"/api/v1/gmail/alerts/{alert_id}/feedback",
        json={"feedback": "false_alarm"},
        headers=headers_b,
    )
    assert fb_denied.status_code == 404

    # Sync same link for User B (consent=False initially) -> count for A stays 0
    fraud_msg_b = {**fraud_msg, "id": "msg-fraud-b"}
    with (
        patch("app.api.v1.gmail_alerts.list_inbox_message_ids", new=AsyncMock(return_value=["msg-fraud-b"])),
        patch("app.api.v1.gmail_alerts.fetch_message_with_images_for_alert_scan", new=AsyncMock(return_value=fraud_msg_b)),
    ):
        assert client.post("/api/v1/gmail/alerts/sync", headers=headers_b).status_code == 200

    assert client.get("/api/v1/gmail/alerts", headers=headers_a).json()["alerts"][0]["other_consenting_users_count"] == 0

    # Once User B opts in, User A sees count=1 (NO name/email exposed!)
    assert client.patch("/api/v1/gmail/alerts/consent", json={"share_link_count_consent": True}, headers=headers_b).status_code == 200
    a_after = client.get("/api/v1/gmail/alerts", headers=headers_a).json()["alerts"][0]
    assert a_after["other_consenting_users_count"] == 1
    assert "bob" not in str(a_after).lower()

    # Feedback & mark-read
    assert client.post(f"/api/v1/gmail/alerts/{alert_id}/feedback", json={"feedback": "correct"}, headers=headers_a).status_code == 200
    assert client.post("/api/v1/gmail/alerts/mark-read", headers=headers_a).status_code == 200
    list_a_read = client.get("/api/v1/gmail/alerts", headers=headers_a).json()
    assert list_a_read["unread_count"] == 0
    assert list_a_read["alerts"][0]["user_feedback"] == "correct"

    # Disconnect deletes Gmail alerts + seen hashes for User A, keeps User B intact
    with patch("app.api.v1.gmail.revoke_google_token", new=AsyncMock(return_value=True)):
        disc = client.post("/api/v1/gmail/disconnect", headers=headers_a)
        assert disc.status_code == 200

    assert db_session.query(GmailFraudAlert).filter(GmailFraudAlert.user_id == user_a.id).count() == 0
    assert db_session.query(GmailSeenMessage).filter(GmailSeenMessage.user_id == user_a.id).count() == 0
    assert db_session.query(GmailFraudAlert).filter(GmailFraudAlert.user_id == user_b.id).count() == 1
