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

    assert client.get("/api/v1/alerts").status_code == 401
    assert client.get("/api/v1/alerts", headers=user_h).status_code == 403

    listed = client.get("/api/v1/alerts", headers=analyst_h)
    assert listed.status_code == 200
    alerts = listed.json()
    assert len(alerts) >= 1
    assert any(a["is_demo"] for a in alerts)

    target_id = alerts[0]["id"]
    upd = client.patch(
        f"/api/v1/alerts/{target_id}",
        json={"status": "reviewing"},
        headers=analyst_h,
    )
    assert upd.status_code == 200
    assert upd.json()["status"] == "reviewing"

    stats = client.get("/api/v1/alerts/stats", headers=analyst_h)
    assert stats.status_code == 200
    assert stats.json()["total"] >= 1


def test_high_risk_scan_creates_live_alert_on_dashboard(client: TestClient) -> None:
    analyst_h = _auth("uid-alert-analyst-2", "analyst")
    client.post(
        "/api/v1/scans/message",
        json={
            "text": "URGENT: SBI KYC blocked! Share OTP 112233 at https://sbi-kyc-update.xyz",
            "allow_network_link_check": False,
        },
    )
    res = client.get("/api/v1/alerts", params={"severity": "high"}, headers=analyst_h)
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


def test_rss_xml_parser_extracts_relevant_articles_only() -> None:
    sample_xml = b"""<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0"><channel><title>Test Feed</title>
      <item>
        <title>New Android Banking SMS Phishing Campaign Targets Users</title>
        <link>https://example.org/phishing-alert</link>
        <description>&lt;p&gt;Attackers send fake KYC links asking for OTP.&lt;/p&gt;</description>
        <pubDate>Tue, 30 Dec 2026 09:00:00 GMT</pubDate>
      </item>
      <item>
        <title>Best Coffee Recipes for Winter</title>
        <link>https://example.org/coffee</link>
        <description>Tasty latte tips.</description>
      </item>
    </channel></rss>"""
    parsed = parse_rss_xml("Test Feed", sample_xml, limit=5)
    assert len(parsed) == 1
    assert "Phishing" in parsed[0]["title"]
    assert "<p>" not in parsed[0]["summary_en"]
