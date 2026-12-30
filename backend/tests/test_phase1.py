from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.core.crypto import decrypt_field, encrypt_field, mask_email, mask_phone
from app.core.database import Base, engine
from app.main import app

get_settings.cache_clear()
Base.metadata.create_all(bind=engine)


@pytest.fixture()
def client() -> TestClient:
    return TestClient(app)


def _auth_headers(uid: str, role: str = "user", email: str = "u@example.com") -> dict:
    return {"Authorization": f"Bearer dev:fraudlens-test-secret:{uid}:{role}:{email}"}


def test_health_reports_honest_integration_status(client: TestClient) -> None:
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["integrations"]["database"] == "sqlite_dev_fallback"
    assert body["integrations"]["dev_auth_mode"] is True


def test_openapi_schema_generated(client: TestClient) -> None:
    res = client.get("/api/v1/openapi.json")
    assert res.status_code == 200
    paths = res.json()["paths"]
    assert "/api/v1/health" in paths
    assert "/api/v1/me" in paths
    assert "/api/v1/consents" in paths
    assert "/api/v1/me/data" in paths


def test_unauthenticated_access_returns_401(client: TestClient) -> None:
    assert client.get("/api/v1/me").status_code == 401
    assert client.get("/api/v1/consents").status_code == 401
    assert client.get("/api/v1/audit-logs").status_code == 401


def test_invalid_dev_secret_returns_401(client: TestClient) -> None:
    headers = {"Authorization": "Bearer dev:wrong-secret:u1:user:a@b.com"}
    assert client.get("/api/v1/me", headers=headers).status_code == 401


def test_user_profile_preferences_and_default_consents(client: TestClient) -> None:
    headers = _auth_headers("uid-user-1", "user", "citizen@example.in")
    res = client.get("/api/v1/me", headers=headers)
    assert res.status_code == 200
    data = res.json()
    assert data["role"] == "user"
    assert data["email_masked"] == "c***n@example.in"

    # Update preferences including profile fields
    pref = client.patch(
        "/api/v1/me/preferences",
        json={"lang": "hi", "theme": "dark", "display_name": "Aarav Verma", "city": "Mumbai"},
        headers=headers,
    )
    assert pref.status_code == 200
    assert pref.json()["lang"] == "hi"
    assert pref.json()["theme"] == "dark"
    assert pref.json()["display_name"] == "Aarav Verma"
    assert pref.json()["city"] == "Mumbai"

    # Default consents: sms_unknown_check starts as 'ask', others 'denied'
    consents = client.get("/api/v1/consents", headers=headers)
    assert consents.status_code == 200
    by_scope = {c["scope"]: c["state"] for c in consents.json()}
    assert by_scope["sms_unknown_check"] == "ask"
    assert by_scope["gmail_scan"] == "denied"
    assert by_scope["analyst_share"] == "denied"

    # Grant and revoke consent
    upd = client.put("/api/v1/consents/sms_unknown_check", json={"state": "always"}, headers=headers)
    assert upd.status_code == 200
    assert upd.json()["state"] == "always"

    rev = client.put("/api/v1/consents/sms_unknown_check", json={"state": "revoked"}, headers=headers)
    assert rev.status_code == 200
    assert rev.json()["state"] == "revoked"


def test_rbac_blocks_user_from_analyst_and_admin(client: TestClient) -> None:
    user_h = _auth_headers("uid-plain", "user")
    analyst_h = _auth_headers("uid-analyst", "analyst")
    admin_h = _auth_headers("uid-admin", "admin")

    # Audit logs: admin only (user & analyst denied)
    assert client.get("/api/v1/audit-logs", headers=user_h).status_code == 403
    assert client.get("/api/v1/audit-logs", headers=analyst_h).status_code == 403
    assert client.get("/api/v1/audit-logs", headers=admin_h).status_code == 200

    # Admin check: admin only
    assert client.get("/api/v1/audit-logs/admin-check", headers=user_h).status_code == 403
    assert client.get("/api/v1/audit-logs/admin-check", headers=analyst_h).status_code == 403
    assert client.get("/api/v1/audit-logs/admin-check", headers=admin_h).status_code == 200

    # Credits/Rewards removed completely
    assert client.get("/api/v1/credits/summary", headers=user_h).status_code == 404


def test_dpdp_data_erasure(client: TestClient) -> None:
    headers = _auth_headers("uid-erase-1", "user", "delete-me@example.in")
    assert client.get("/api/v1/me", headers=headers).status_code == 200

    erased = client.delete("/api/v1/me/data", headers=headers)
    assert erased.status_code == 200
    assert erased.json()["deleted"] is True


def test_field_encryption_and_masking() -> None:
    secret = "+919876543210"
    cipher = encrypt_field(secret)
    assert cipher != secret
    assert decrypt_field(cipher) == secret
    assert mask_phone(secret).endswith("3210")
    assert "*" in mask_phone(secret)
    assert mask_email("rahul.sharma@example.com") == "r***a@example.com"


def test_dev_auth_forbidden_in_production(monkeypatch: pytest.MonkeyPatch) -> None:
    get_settings.cache_clear()
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("DEV_AUTH_MODE", "true")
    with pytest.raises(RuntimeError, match="DEV_AUTH_MODE"):
        get_settings()
    get_settings.cache_clear()
