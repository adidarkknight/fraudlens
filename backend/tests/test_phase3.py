from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture()
def client() -> TestClient:
    return TestClient(app)


def _auth(uid: str) -> dict:
    return {"Authorization": f"Bearer dev:fraudlens-test-secret:{uid}:user:{uid}@example.in"}


def test_call_lookup_flags_demo_high_risk_number(client: TestClient) -> None:
    res = client.get("/api/v1/calls/lookup", params={"number": "9999900001"})
    assert res.status_code == 200
    body = res.json()
    assert body["number_e164"] == "+919999900001"
    assert body["risk_level"] == "high"
    assert body["is_demo"] is True
    assert "never live" in body["region_disclaimer"].lower()


def test_call_lookup_flags_spam_prefix(client: TestClient) -> None:
    res = client.get("/api/v1/calls/lookup", params={"number": "+911401234567"})
    assert res.status_code == 200
    body = res.json()
    assert body["matched_prefix"] == "+91140"
    assert body["risk_level"] in {"medium", "high"}


def test_offline_call_cache_snapshot(client: TestClient) -> None:
    res = client.get("/api/v1/calls/cache")
    assert res.status_code == 200
    body = res.json()
    assert "+91140" in body["flagged_prefixes"]
    assert any(n["number_e164"] == "+919999900001" and n["is_demo"] for n in body["numbers"])


def test_report_scam_number_and_log_event(client: TestClient) -> None:
    rep = client.post(
        "/api/v1/calls/report",
        json={"number": "09811122334", "category": "digital_arrest", "region_reported": "Reported Mumbai"},
    )
    assert rep.status_code == 201
    assert rep.json()["number_e164"] == "+919811122334"
    assert rep.json()["found_in_db"] is True

    # Event logging requires auth
    assert client.post("/api/v1/calls/events", json={"number": "09811122334", "risk_level": "medium", "user_action": "blocked_next"}).status_code == 401
    ev = client.post(
        "/api/v1/calls/events",
        json={"number": "09811122334", "risk_level": "medium", "user_action": "blocked_next"},
        headers=_auth("uid-call-user"),
    )
    assert ev.status_code == 201
    assert ev.json()["user_action"] == "blocked_next"
