from __future__ import annotations

import json
import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture()
def client() -> TestClient:
    return TestClient(app)


def _auth(uid: str, role: str = "user") -> dict:
    return {"Authorization": f"Bearer dev:fraudlens-test-secret:{uid}:{role}:{uid}@example.in"}


def test_muletrace_rbac_blocks_unauth_and_non_admin(client: TestClient) -> None:
    assert client.get("/api/v1/muletrace/datasets").status_code == 401
    user_h = _auth("uid-mt-normal-user", "user")
    assert client.get("/api/v1/muletrace/datasets", headers=user_h).status_code == 403
    assert client.post("/api/v1/muletrace/datasets/generate", json={"seed": 1}, headers=user_h).status_code == 403


def test_muletrace_end_to_end_generate_detect_legit_eval_graphml_review(client: TestClient) -> None:
    admin_h = _auth("uid-mt-admin", "admin")

    # 1. Generate seeded synthetic graph & auto-run detection + evaluation
    gen = client.post(
        "/api/v1/muletrace/datasets/generate",
        json={"name": "Test Graph", "seed": 2027},
        headers=admin_h,
    )
    assert gen.status_code == 201
    body = gen.json()
    ds_id = body["dataset"]["id"]
    assert body["dataset"]["is_synthetic"] is True
    assert body["flagged_count"] >= 5

    ev = body["evaluation"]
    assert ev["test_account_count"] >= 10
    assert ev["rules_metrics"]["recall"] > 0.5
    assert ev["rules_metrics"]["precision"] > 0.5

    # 2. Prioritised alerts with bilingual disclaimers
    al_res = client.get(f"/api/v1/muletrace/alerts?dataset_id={ds_id}", headers=admin_h)
    assert al_res.status_code == 200
    alerts = al_res.json()["alerts"]
    assert len(alerts) >= 5
    top = alerts[0]
    assert "potential risk" in top["disclaimer_en"].lower()
    assert len(top["reasons_en"]) >= 1 and len(top["reasons_hi"]) >= 1

    # 3. Alert detail + subgraph + review update + case summary
    det = client.get(f"/api/v1/muletrace/alerts/{top['id']}", headers=admin_h)
    assert det.status_code == 200
    assert len(det.json()["supporting_transfers"]) >= 1

    graph = client.get(f"/api/v1/muletrace/accounts/{top['account_key']}/graph?dataset_id={ds_id}", headers=admin_h)
    assert graph.status_code == 200
    assert len(graph.json()["nodes"]) >= 2

    upd = client.patch(
        f"/api/v1/muletrace/alerts/{top['id']}",
        json={"review_status": "reviewing", "note": "Escalating for manual verification."},
        headers=admin_h,
    )
    assert upd.status_code == 200
    assert upd.json()["review_status"] == "reviewing"

    cs = client.get(f"/api/v1/muletrace/alerts/{top['id']}/case-summary", headers=admin_h)
    assert cs.status_code == 200
    assert "potential risk" in cs.json()["summary_en"].lower()

    # 4. Correctly unflagged legitimate look-alike account
    legit = client.get(f"/api/v1/muletrace/legitimate-example?dataset_id={ds_id}", headers=admin_h)
    assert legit.status_code == 200
    assert legit.json()["alert"]["flagged"] is False
    assert legit.json()["account_type"] in {"merchant", "salary_payer", "retail"}

    # 5. GraphML export returns valid GraphML XML
    gml = client.get(f"/api/v1/muletrace/datasets/{ds_id}/export/graphml?flagged_only=true", headers=admin_h)
    assert gml.status_code == 200
    assert "<graphml" in gml.text


def test_muletrace_configurable_column_mapping_upload_and_validation(client: TestClient) -> None:
    admin_h = _auth("uid-mt-upload-admin", "admin")

    bad_csv = b"wrong_a,wrong_b\n1,2\n"
    bad = client.post(
        "/api/v1/muletrace/datasets/upload",
        files={"transfers_file": ("tx.csv", bad_csv, "text/csv")},
        data={"name": "Bad CSV"},
        headers=admin_h,
    )
    assert bad.status_code == 400

    custom_csv = (
        "from_acct,to_acct,amt_rs,ts,dev\n"
        "A1,A2,1000,2026-11-15T10:00:00Z,D1\n"
        "A2,A3,950,2026-11-15T10:05:00Z,D1\n"
        "A3,A1,900,2026-11-15T10:12:00Z,D1\n"
    ).encode("utf-8")
    mapping = json.dumps({
        "src_account": "from_acct",
        "dst_account": "to_acct",
        "amount_inr": "amt_rs",
        "timestamp": "ts",
        "device_key": "dev",
    })
    ok = client.post(
        "/api/v1/muletrace/datasets/upload",
        files={"transfers_file": ("custom.csv", custom_csv, "text/csv")},
        data={"name": "Custom Mapped Graph", "transfer_mapping_json": mapping},
        headers=admin_h,
    )
    assert ok.status_code == 201
    assert ok.json()["dataset"]["account_count"] == 3
    assert ok.json()["dataset"]["transfer_count"] == 3
