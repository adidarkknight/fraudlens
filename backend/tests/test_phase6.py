from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.core.database import SessionLocal
from app.jobs.retention import purge_expired_records
from app.main import app
from app.models.entities import Scan, ScanSource, User, UserRole


@pytest.fixture()
def client() -> TestClient:
    return TestClient(app)


def _auth(uid: str, role: str = "user") -> dict:
    return {"Authorization": f"Bearer dev:fraudlens-test-secret:{uid}:{role}:{uid}@example.in"}


def test_security_headers_present(client: TestClient) -> None:
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    assert res.headers.get("x-content-type-options") == "nosniff"
    assert res.headers.get("x-frame-options") == "DENY"
    assert res.headers.get("referrer-policy") == "strict-origin-when-cross-origin"


def test_idor_prevents_other_user_reading_incident_pdf(client: TestClient) -> None:
    user_a = _auth("uid-idor-a")
    user_b = _auth("uid-idor-b")
    created = client.post(
        "/api/v1/reports/incident",
        json={
            "incident_time": datetime.now(timezone.utc).isoformat(),
            "amount_inr": 5000,
            "txn_id": "UTRSECRET",
            "notes": "Private incident",
        },
        headers=user_a,
    )
    assert created.status_code == 201
    report_id = created.json()["id"]

    # User B must NOT be able to download User A's PDF
    assert client.get(f"/api/v1/reports/incident/{report_id}/pdf", headers=user_b).status_code == 404
    # User A can download their own PDF
    own = client.get(f"/api/v1/reports/incident/{report_id}/pdf", headers=user_a)
    assert own.status_code == 200
    assert own.content.startswith(b"%PDF")


def test_dpdp_retention_purge_deletes_expired_scans_only(client: TestClient) -> None:
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.firebase_uid == "uid-ret-test").first()
        if not user:
            user = User(id="ret-user-id", firebase_uid="uid-ret-test", role=UserRole.USER, lang="en", theme="dark")
            db.add(user)
            db.commit()

        old_scan = Scan(
            id="scan-expired-id",
            user_id=user.id,
            source=ScanSource.MANUAL_TEXT,
            lang="en",
            masked_content="expired sample",
            content_hash="oldhash",
            extracted_entities={},
            created_at=datetime.now(timezone.utc) - timedelta(days=120),
            expires_at=datetime.now(timezone.utc) - timedelta(days=1),
        )
        fresh_scan = Scan(
            id="scan-fresh-id",
            user_id=user.id,
            source=ScanSource.MANUAL_TEXT,
            lang="en",
            masked_content="fresh sample",
            content_hash="freshhash",
            extracted_entities={},
            created_at=datetime.now(timezone.utc),
            expires_at=datetime.now(timezone.utc) + timedelta(days=90),
        )
        db.add_all([old_scan, fresh_scan])
        db.commit()

        summary = purge_expired_records(db, retention_days=90)
        assert summary["deleted_scans"] >= 1
        assert db.query(Scan).filter(Scan.id == "scan-expired-id").first() is None
        assert db.query(Scan).filter(Scan.id == "scan-fresh-id").first() is not None
    finally:
        db.query(Scan).filter(Scan.id == "scan-fresh-id").delete()
        db.commit()
        db.close()


def test_admin_retention_purge_endpoint_rbac(client: TestClient) -> None:
    assert client.post("/api/v1/admin/retention/purge", headers=_auth("u-ret", "user")).status_code == 403
    res = client.post("/api/v1/admin/retention/purge", headers=_auth("a-ret", "admin"))
    assert res.status_code == 200
    assert "deleted_scans" in res.json()
