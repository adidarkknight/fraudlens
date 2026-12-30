from __future__ import annotations

from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services.news_fetcher import parse_rss_xml


@pytest.fixture()
def client() -> TestClient:
    return TestClient(app)


def _auth(uid: str, role: str = "user") -> dict:
    return {"Authorization": f"Bearer dev:fraudlens-test-secret:{uid}:{role}:{uid}@example.in"}


def test_trusted_contacts_and_sos_alert_flow(client: TestClient) -> None:
    headers = _auth("uid-sos-1")
    added = client.post(
        "/api/v1/trusted-contacts",
        json={"name": "Mom", "phone": "+919876543210", "channel": "sms"},
        headers=headers,
    )
    assert added.status_code == 201
    cid = added.json()["id"]
    assert "*" in added.json()["phone_masked"]

    sos = client.post(
        "/api/v1/sos/alert",
        json={"include_location": True, "latitude": 12.97, "longitude": 77.59},
        headers=headers,
    )
    assert sos.status_code == 200
    assert sos.json()["helpline"] == "1930"
    assert sos.json()["contacts_notified_count"] >= 1
    assert sos.json()["location_included"] is True

    assert client.delete(f"/api/v1/trusted-contacts/{cid}", headers=headers).status_code == 204


def test_incident_pdf_preview_returns_real_pdf(client: TestClient) -> None:
    res = client.post(
        "/api/v1/reports/incident/preview-pdf",
        json={
            "incident_time": datetime.now(timezone.utc).isoformat(),
            "amount_inr": 15000.0,
            "txn_id": "UTR1234567890",
            "suspect_numbers": ["+919999900001"],
            "suspect_links": ["https://example.com/fake-kyc"],
            "notes": "Asked for OTP 998877 over phone.",
            "evidence_refs": ["screenshot_1.png"],
        },
    )
    assert res.status_code == 200
    assert res.headers["content-type"] == "application/pdf"
    assert res.content.startswith(b"%PDF")


def test_analyst_alerts_rbac_filters_and_audit_log(client: TestClient) -> None:
    user_h = _auth("uid-alert-user", "user")
    analyst_h = _auth("uid-alert-analyst", "analyst")
    admin_h = _auth("uid-alert-admin", "admin")

    assert client.get("/api/v1/alerts").status_code == 401
    assert client.get("/api/v1/alerts", headers=user_h).status_code == 403
    assert client.get("/api/v1/alerts", headers=analyst_h).status_code == 403
    assert client.get("/api/v1/alerts/stats", headers=analyst_h).status_code == 403

    listed = client.get("/api/v1/alerts", headers=admin_h)
    assert listed.status_code == 200
    alerts = listed.json()
    assert len(alerts) >= 1
    assert any(a["is_demo"] for a in alerts)

    target_id = alerts[0]["id"]
    upd = client.patch(
        f"/api/v1/alerts/{target_id}",
        json={"status": "reviewing"},
        headers=admin_h,
    )
    assert upd.status_code == 200
    assert upd.json()["status"] == "reviewing"

    stats = client.get("/api/v1/alerts/stats", headers=admin_h)
    assert stats.status_code == 200
    assert stats.json()["total"] >= 1


def test_high_risk_scan_creates_live_alert_on_dashboard(client: TestClient) -> None:
    admin_h = _auth("uid-alert-admin-2", "admin")
    client.post(
        "/api/v1/scans/message",
        json={
            "text": "URGENT: SBI KYC blocked! Share OTP 112233 at https://sbi-kyc-update.xyz",
            "allow_network_link_check": False,
        },
    )
    res = client.get("/api/v1/alerts", params={"severity": "high"}, headers=admin_h)
    assert res.status_code == 200
    assert any("[REDACTED_OTP]" in a["masked_summary"] and not a["is_demo"] for a in res.json())


def test_admin_number_crud_rbac(client: TestClient) -> None:
    user_h = _auth("uid-adm-u", "user")
    admin_h = _auth("uid-adm-a", "admin")
    assert client.post("/api/v1/admin/numbers", json={"number": "9888877777"}, headers=user_h).status_code == 403

    created = client.post(
        "/api/v1/admin/numbers",
        json={"number": "9888877777", "risk_level": "high", "region_reported": "Reported Delhi", "tags": ["kyc"]},
        headers=admin_h,
    )
    assert created.status_code == 201
    nid = created.json()["id"]
    assert client.delete(f"/api/v1/admin/numbers/{nid}", headers=admin_h).status_code == 204


def test_rss_xml_parser_extracts_indian_financial_scams_and_dedupes() -> None:
    sample_xml = b"""<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0"><channel><title>Google News India</title>
      <item>
        <title>Mumbai man loses Rs 12 lakh in UPI KYC scam - The Hindu</title>
        <link>https://example.org/upi-kyc-scam-1</link>
        <description>&lt;p&gt;Attackers sent fake KYC link asking for OTP.&lt;/p&gt;</description>
        <pubDate>Tue, 30 Dec 2026 09:00:00 GMT</pubDate>
      </item>
      <item>
        <title>Mumbai man loses Rs 12 lakh in UPI KYC scam - Times of India</title>
        <link>https://example.org/upi-kyc-scam-dup</link>
        <description>Duplicate headline from another feed.</description>
        <pubDate>Tue, 30 Dec 2026 10:00:00 GMT</pubDate>
      </item>
      <item>
        <title>New Linux kernel patch fixes desktop Wi-Fi driver</title>
        <link>https://example.org/linux-wifi</link>
        <description>Open-source hardware update for laptops and wireless routers.</description>
      </item>
      <item>
        <title>Best Coffee Recipes for Winter</title>
        <link>https://example.org/coffee</link>
        <description>Tasty latte tips.</description>
      </item>
    </channel></rss>"""
    parsed = parse_rss_xml("Google News India", sample_xml, limit=8)
    assert len(parsed) == 1
    assert "UPI KYC scam" in parsed[0]["title"]
    assert parsed[0]["source_name"] == "The Hindu"
    assert "<p>" not in parsed[0]["summary_en"]
