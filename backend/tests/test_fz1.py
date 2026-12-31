from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services.quishing_service import build_inert_eml_fixtures


@pytest.fixture()
def client() -> TestClient:
    return TestClient(app)


def _auth(uid: str, role: str = "user") -> dict:
    return {"Authorization": f"Bearer dev:fraudlens-test-secret:{uid}:{role}:{uid}@example.in"}


def test_fz1_rbac_blocks_unauth_and_non_admin(client: TestClient) -> None:
    assert client.get("/api/v1/fz1/incidents").status_code == 401
    user_h = _auth("uid-fz1-user", "user")
    assert client.get("/api/v1/fz1/incidents", headers=user_h).status_code == 403
    assert client.post("/api/v1/fz1/demo/run-fixtures", headers=user_h).status_code == 403


def test_fz1_end_to_end_eml_qr_decode_ml_logs_correlation_eval_feedback(client: TestClient) -> None:
    admin_h = _auth("uid-fz1-admin", "admin")

    # 1. Full pipeline: EN/HI/MR inert .eml fixtures -> server QR decode -> fixture short-link -> ML -> login logs -> 3->1 correlation -> evaluation
    run = client.post("/api/v1/fz1/demo/run-fixtures?seed=2027", headers=admin_h)
    assert run.status_code == 201
    body = run.json()
    assert len(body["ingested_events"]) == 4
    assert body["incidents_created"] >= 3
    assert body["logs_generated"] >= 20

    # Verify hidden QR was decoded server-side AND short link resolved via local fixture (not live!)
    en_ev = next(e for e in body["ingested_events"] if e["language"] == "en" and e["decoded_qr_urls"])
    assert "bit.ly/fz1-kyc-trap" in en_ev["decoded_qr_urls"][0]
    qr_res = next(d for d in en_ev["resolved_destinations"] if d["from_qr"])
    assert qr_res["resolved_via_local_fixture"] is True
    assert "sbi-kyc-update.xyz" in qr_res["resolved"]

    # 2. Check correlated incident replaces 3 alerts -> 1 timeline
    incs = client.get("/api/v1/fz1/incidents", headers=admin_h).json()
    assert len(incs) >= 3
    top = next(i for i in incs if i["user_key"] == "usr_aarav" and i["raw_alert_count"] == 3)
    stages = {s["stage"] for s in top["timeline"]}
    assert stages == {"email_ingested", "qr_decoded", "login_anomaly"}

    # 3. Direct .eml upload endpoint test
    fx = build_inert_eml_fixtures()[0]
    up = client.post(
        "/api/v1/fz1/ingest/eml",
        files={"file": ("sample.eml", fx["eml_bytes"], "message/rfc822")},
        data={"user_key": "usr_aarav", "language": "en"},
        headers=admin_h,
    )
    assert up.status_code == 201
    assert len(up.json()["event"]["decoded_qr_urls"]) == 1

    # 4. Update incident status & notes
    upd = client.patch(
        f"/api/v1/fz1/incidents/{top['id']}",
        json={"status": "investigating", "analyst_notes": "Confirmed inert quishing test fixture."},
        headers=admin_h,
    )
    assert upd.status_code == 200
    assert upd.json()["status"] == "investigating"

    # 5. Evaluation metrics returned (non-hardcoded)
    ev_res = client.post("/api/v1/fz1/evaluate", headers=admin_h)
    assert ev_res.status_code == 200
    ev = ev_res.json()
    assert ev["sample_count"] >= 10
    assert ev["precision"] >= 0.7 and ev["recall"] >= 0.7
    assert ev["avg_latency_ms"] >= 0.0

    # 6. Bonus: Sandboxed inert HTML fixture + analyst feedback + retrain
    sb = client.get("/api/v1/fz1/fixtures/en_quish_sbi/sandbox-html", headers=admin_h)
    assert sb.status_code == 200
    assert "sandbox" in sb.headers.get("Content-Security-Policy", "")

    fb = client.post(
        "/api/v1/fz1/feedback",
        json={
            "incident_id": top["id"],
            "url_sample": "http://brand-new-phish.xyz/otp",
            "text_sample": "Urgent OTP verify now",
            "analyst_label": 1,
            "note": "Analyst confirmed lure",
        },
        headers=admin_h,
    )
    assert fb.status_code == 201

    rt = client.post("/api/v1/fz1/model/retrain", headers=admin_h)
    assert rt.status_code == 200
    assert rt.json()["extra_feedback_rows"] >= 1
