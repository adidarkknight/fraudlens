from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Annotated, Literal, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import enforce_rate_limit, require_roles
from app.models.entities import AuditLog, User, UserRole
from app.models.muletrace import (
    MtAccount,
    MtAlert,
    MtDataset,
    MtEvalRun,
    MtReviewNote,
    MtTransfer,
)
from app.services.muletrace_data import (
    DEFAULT_ACCOUNT_MAPPING,
    DEFAULT_TRANSFER_MAPPING,
    DataValidationError,
    generate_synthetic_graph,
    parse_uploaded_transfers_and_accounts,
    persist_graph_bundle,
)
from app.services.muletrace_detect import (
    build_account_subgraph,
    export_dataset_graphml,
)
from app.services.muletrace_eval import run_detection_and_evaluation

router = APIRouter(prefix="/muletrace", tags=["FZ-2 MuleTrace India"], dependencies=[Depends(enforce_rate_limit)])

AdminUser = Annotated[User, Depends(require_roles(UserRole.ADMIN))]
DbSession = Annotated[Session, Depends(get_db)]

DISCLAIMER_EN = (
    "Potential risk, needs review — synthetic/analytical signal only, NOT proof of wrongdoing by any account holder."
)
DISCLAIMER_HI = (
    "संभावित जोखिम, समीक्षा आवश्यक — यह केवल विश्लेषणात्मक संकेत है, किसी खाताधारक के दोषी होने का प्रमाण नहीं।"
)


class GenerateDatasetIn(BaseModel):
    name: str = Field(default="Synthetic India Payment Graph", min_length=3, max_length=140)
    seed: int = Field(default=2027, ge=1, le=999999)


class AlertReviewUpdateIn(BaseModel):
    review_status: Literal["needs_review", "reviewing", "escalated", "cleared"]
    note: str = Field(default="", max_length=1000)


def _ds_out(ds: MtDataset) -> dict:
    return {
        "id": ds.id,
        "name": ds.name,
        "source": ds.source,
        "is_synthetic": ds.is_synthetic,
        "seed": ds.seed,
        "description": ds.description,
        "column_mapping": ds.column_mapping,
        "account_count": ds.account_count,
        "transfer_count": ds.transfer_count,
        "created_at": ds.created_at.isoformat(),
    }


def _eval_out(ev: MtEvalRun) -> dict:
    return {
        "id": ev.id,
        "dataset_id": ev.dataset_id,
        "active_detector": ev.active_detector,
        "rules_metrics": ev.rules_metrics,
        "baseline_metrics": ev.baseline_metrics,
        "ml_metrics": ev.ml_metrics,
        "ml_beat_rules": ev.ml_beat_rules,
        "test_account_count": ev.test_account_count,
        "train_account_count": ev.train_account_count,
        "threshold_rule": ev.threshold_rule,
        "threshold_baseline_amount": ev.threshold_baseline_amount,
        "notes": ev.notes,
        "created_at": ev.created_at.isoformat(),
    }


def _alert_out(a: MtAlert, acc: Optional[MtAccount] = None) -> dict:
    return {
        "id": a.id,
        "dataset_id": a.dataset_id,
        "account_key": a.account_key,
        "region": acc.region if acc else None,
        "risk_score": a.risk_score,
        "severity": a.severity,
        "flagged": a.flagged,
        "detector_used": a.detector_used,
        "signals": a.signals,
        "reasons_en": a.reasons_en,
        "reasons_hi": a.reasons_hi,
        "supporting_tx_keys": a.supporting_tx_keys,
        "trail_events": a.trail_events,
        "review_status": a.review_status,
        "analyst_notes": a.analyst_notes,
        "updated_at": a.updated_at.isoformat(),
        "disclaimer_en": DISCLAIMER_EN,
        "disclaimer_hi": DISCLAIMER_HI,
    }


@router.get("/schema", summary="Get default configurable CSV/JSON column mapping for organizer graph upload (admin only)")
def get_default_mapping(_admin: AdminUser) -> dict:
    return {
        "transfer_mapping": DEFAULT_TRANSFER_MAPPING,
        "account_mapping": DEFAULT_ACCOUNT_MAPPING,
        "note": "PaySim, IEEE-CIS, and Elliptic are method reference benchmarks only, not Indian UPI records.",
    }


@router.get("/datasets", summary="List loaded MuleTrace synthetic/approved datasets (admin only)")
def list_datasets(_admin: AdminUser, db: DbSession) -> list[dict]:
    rows = db.query(MtDataset).order_by(MtDataset.created_at.desc()).limit(20).all()
    return [_ds_out(r) for r in rows]


@router.post("/datasets/generate", status_code=status.HTTP_201_CREATED, summary="Generate & persist a seeded synthetic graph with mule rings, fan-in/out, rapid transfers, and legitimate look-alikes (admin only)")
def generate_dataset(payload: GenerateDatasetIn, admin: AdminUser, db: DbSession) -> dict:
    bundle = generate_synthetic_graph(seed=payload.seed)
    ds = persist_graph_bundle(
        db=db,
        bundle=bundle,
        name=f"{payload.name.strip()} (seed {payload.seed})",
        source="synthetic_generated",
        is_synthetic=True,
        seed=payload.seed,
        description="Deterministic synthetic graph with injected mule rings, fan-in aggregators, fan-out splitters, rapid onward sweeps, shared devices/beneficiaries, and legitimate merchant/payroll/high-value look-alikes.",
        column_mapping={"transfers": DEFAULT_TRANSFER_MAPPING, "accounts": DEFAULT_ACCOUNT_MAPPING},
        created_by=admin.id,
    )
    ev, flagged_count = run_detection_and_evaluation(db, ds.id)
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            actor_id=admin.id,
            actor_role=admin.role.value,
            action="muletrace.dataset_generated",
            target_type="mt_dataset",
            target_id=ds.id,
            details={"seed": payload.seed, "accounts": ds.account_count, "transfers": ds.transfer_count, "flagged": flagged_count},
        )
    )
    db.commit()
    return {"dataset": _ds_out(ds), "evaluation": _eval_out(ev), "flagged_count": flagged_count, "warnings": bundle.warnings}


@router.post("/datasets/upload", status_code=status.HTTP_201_CREATED, summary="Upload organizer CSV/JSON graph with configurable column mapping (admin only)")
async def upload_dataset(
    admin: AdminUser,
    db: DbSession,
    name: str = Form("Uploaded Synthetic Graph"),
    transfers_file: UploadFile = File(...),
    accounts_file: Optional[UploadFile] = File(None),
    transfer_mapping_json: Optional[str] = Form(None),
    account_mapping_json: Optional[str] = Form(None),
) -> dict:
    try:
        t_map = json.loads(transfer_mapping_json) if transfer_mapping_json else None
        a_map = json.loads(account_mapping_json) if account_mapping_json else None
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid JSON in column mapping.") from exc

    t_bytes = await transfers_file.read()
    a_bytes = await accounts_file.read() if accounts_file else None
    try:
        bundle = parse_uploaded_transfers_and_accounts(
            transfers_bytes=t_bytes,
            transfers_filename=transfers_file.filename or "transfers.csv",
            transfer_mapping=t_map,
            accounts_bytes=a_bytes,
            accounts_filename=accounts_file.filename if accounts_file else None,
            account_mapping=a_map,
        )
    except DataValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    ds = persist_graph_bundle(
        db=db,
        bundle=bundle,
        name=name.strip()[:140] or "Uploaded Graph",
        source="organizer_upload",
        is_synthetic=True,
        description="Organizer-supplied labelled graph loaded via configurable column mapping.",
        column_mapping={"transfers": {**DEFAULT_TRANSFER_MAPPING, **(t_map or {})}, "accounts": {**DEFAULT_ACCOUNT_MAPPING, **(a_map or {})}},
        created_by=admin.id,
    )
    ev, flagged_count = run_detection_and_evaluation(db, ds.id)
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            actor_id=admin.id,
            actor_role=admin.role.value,
            action="muletrace.dataset_uploaded",
            target_type="mt_dataset",
            target_id=ds.id,
            details={"accounts": ds.account_count, "transfers": ds.transfer_count, "flagged": flagged_count},
        )
    )
    db.commit()
    return {"dataset": _ds_out(ds), "evaluation": _eval_out(ev), "flagged_count": flagged_count, "warnings": bundle.warnings}


@router.post("/datasets/{dataset_id}/detect", summary="Re-run rule+graph detection, optional ML comparison, and held-out evaluation (admin only)")
def run_detect(dataset_id: str, admin: AdminUser, db: DbSession) -> dict:
    ds = db.query(MtDataset).filter(MtDataset.id == dataset_id).first()
    if not ds:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset not found.")
    ev, flagged_count = run_detection_and_evaluation(db, ds.id)
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            actor_id=admin.id,
            actor_role=admin.role.value,
            action="muletrace.detect_run",
            target_type="mt_dataset",
            target_id=ds.id,
            details={"active_detector": ev.active_detector, "flagged": flagged_count},
        )
    )
    db.commit()
    return {"evaluation": _eval_out(ev), "flagged_count": flagged_count}


@router.get("/alerts", summary="List prioritised MuleTrace alerts for a dataset (admin only)")
def list_muletrace_alerts(
    _admin: AdminUser,
    db: DbSession,
    dataset_id: Optional[str] = Query(default=None),
    flagged_only: bool = Query(default=True),
    severity: Optional[str] = Query(default=None),
) -> dict:
    ds = (
        db.query(MtDataset).filter(MtDataset.id == dataset_id).first()
        if dataset_id
        else db.query(MtDataset).order_by(MtDataset.created_at.desc()).first()
    )
    if not ds:
        return {"dataset": None, "alerts": [], "disclaimer_en": DISCLAIMER_EN, "disclaimer_hi": DISCLAIMER_HI}

    q = db.query(MtAlert).filter(MtAlert.dataset_id == ds.id)
    if flagged_only:
        q = q.filter(MtAlert.flagged.is_(True))
    if severity in {"high", "medium", "low"}:
        q = q.filter(MtAlert.severity == severity)
    rows = q.order_by(MtAlert.risk_score.desc()).limit(200).all()
    acc_map = {
        a.account_key: a
        for a in db.query(MtAccount).filter(MtAccount.dataset_id == ds.id).all()
    }
    return {
        "dataset": _ds_out(ds),
        "alerts": [_alert_out(r, acc_map.get(r.account_key)) for r in rows],
        "disclaimer_en": DISCLAIMER_EN,
        "disclaimer_hi": DISCLAIMER_HI,
    }


@router.get("/alerts/{alert_id}", summary="Get full MuleTrace alert detail, supporting transfers, replay trail & notes (admin only)")
def get_alert_detail(alert_id: str, _admin: AdminUser, db: DbSession) -> dict:
    al = db.query(MtAlert).filter(MtAlert.id == alert_id).first()
    if not al:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found.")
    acc = (
        db.query(MtAccount)
        .filter(MtAccount.dataset_id == al.dataset_id, MtAccount.account_key == al.account_key)
        .first()
    )
    txs = (
        db.query(MtTransfer)
        .filter(MtTransfer.dataset_id == al.dataset_id, MtTransfer.tx_key.in_(al.supporting_tx_keys or []))
        .order_by(MtTransfer.timestamp.asc())
        .all()
    )
    notes = (
        db.query(MtReviewNote)
        .filter(MtReviewNote.alert_id == al.id)
        .order_by(MtReviewNote.created_at.desc())
        .all()
    )
    return {
        "alert": _alert_out(al, acc),
        "supporting_transfers": [
            {
                "tx_key": t.tx_key,
                "src_account": t.src_account,
                "dst_account": t.dst_account,
                "amount_inr": t.amount_inr,
                "timestamp": t.timestamp.isoformat(),
                "channel": t.channel,
                "device_key": t.device_key,
                "beneficiary_key": t.beneficiary_key,
            }
            for t in txs
        ],
        "review_history": [
            {
                "id": n.id,
                "actor_role": n.actor_role,
                "status_set": n.status_set,
                "note": n.note,
                "created_at": n.created_at.isoformat(),
            }
            for n in notes
        ],
    }


@router.patch("/alerts/{alert_id}", summary="Update analyst review status and add investigation note (admin only)")
def update_alert_review(
    alert_id: str,
    payload: AlertReviewUpdateIn,
    admin: AdminUser,
    db: DbSession,
) -> dict:
    al = db.query(MtAlert).filter(MtAlert.id == alert_id).first()
    if not al:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found.")
    al.review_status = payload.review_status
    if payload.note.strip():
        al.analyst_notes = payload.note.strip()
        db.add(
            MtReviewNote(
                id=str(uuid.uuid4()),
                alert_id=al.id,
                actor_id=admin.id,
                actor_role=admin.role.value,
                status_set=payload.review_status,
                note=payload.note.strip(),
            )
        )
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            actor_id=admin.id,
            actor_role=admin.role.value,
            action="muletrace.alert_reviewed",
            target_type="mt_alert",
            target_id=al.id,
            details={"account": al.account_key, "status": payload.review_status},
        )
    )
    db.commit()
    db.refresh(al)
    return _alert_out(al)


@router.get("/accounts/{account_key}/graph", summary="Get Cytoscape.js connected-account graph (admin only)")
def get_account_graph(
    account_key: str,
    _admin: AdminUser,
    db: DbSession,
    dataset_id: Optional[str] = Query(default=None),
) -> dict:
    ds = (
        db.query(MtDataset).filter(MtDataset.id == dataset_id).first()
        if dataset_id
        else db.query(MtDataset).order_by(MtDataset.created_at.desc()).first()
    )
    if not ds:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No dataset loaded.")
    return build_account_subgraph(db, ds.id, account_key)


@router.get("/legitimate-example", summary="Return a correctly unflagged legitimate look-alike account and explain why (admin only)")
def get_legitimate_example(
    _admin: AdminUser,
    db: DbSession,
    dataset_id: Optional[str] = Query(default=None),
) -> dict:
    ds = (
        db.query(MtDataset).filter(MtDataset.id == dataset_id).first()
        if dataset_id
        else db.query(MtDataset).order_by(MtDataset.created_at.desc()).first()
    )
    if not ds:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No dataset loaded.")

    # Prefer legitimate look-alikes (merchant or salary_payer) that were correctly NOT flagged!
    candidates = (
        db.query(MtAccount, MtAlert)
        .join(MtAlert, (MtAlert.dataset_id == MtAccount.dataset_id) & (MtAlert.account_key == MtAccount.account_key))
        .filter(
            MtAccount.dataset_id == ds.id,
            MtAccount.label_is_mule.is_(False),
            MtAlert.flagged.is_(False),
        )
        .all()
    )
    if not candidates:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No unflagged legitimate account found in this dataset.")

    ranked = sorted(
        candidates,
        key=lambda pair: (
            0 if pair[0].account_type in {"merchant", "salary_payer"} else 1,
            -int(pair[1].signals.get("in_degree_unique", 0) + pair[1].signals.get("out_degree_unique", 0)),
        ),
    )
    best_acc, best_alert = ranked[0]
    return {
        "dataset_id": ds.id,
        "account_key": best_acc.account_key,
        "account_type": best_acc.account_type,
        "pattern_tag": best_acc.pattern_tag,
        "alert": _alert_out(best_alert, best_acc),
        "why_not_flagged_en": (
            f"Correctly NOT flagged (risk score {best_alert.risk_score}/100). "
            + " ".join(best_alert.reasons_en)
        ),
        "why_not_flagged_hi": (
            f"सही रूप से फ़्लैग नहीं किया गया (जोखिम स्कोर {best_alert.risk_score}/100)। "
            + " ".join(best_alert.reasons_hi)
        ),
    }


@router.get("/evaluation", summary="Get latest held-out precision, recall, false-alert rate vs amount-threshold baseline (admin only)")
def get_evaluation(
    _admin: AdminUser,
    db: DbSession,
    dataset_id: Optional[str] = Query(default=None),
) -> dict:
    ds = (
        db.query(MtDataset).filter(MtDataset.id == dataset_id).first()
        if dataset_id
        else db.query(MtDataset).order_by(MtDataset.created_at.desc()).first()
    )
    if not ds:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No dataset loaded.")
    ev = (
        db.query(MtEvalRun)
        .filter(MtEvalRun.dataset_id == ds.id)
        .order_by(MtEvalRun.created_at.desc())
        .first()
    )
    if not ev:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No evaluation run yet for this dataset.")
    return {"dataset": _ds_out(ds), "evaluation": _eval_out(ev)}


@router.get("/alerts/{alert_id}/case-summary", summary="Generate auto-assembled investigator case summary (admin only)")
def get_case_summary(alert_id: str, _admin: AdminUser, db: DbSession) -> dict:
    al = db.query(MtAlert).filter(MtAlert.id == alert_id).first()
    if not al:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found.")
    ds = db.query(MtDataset).filter(MtDataset.id == al.dataset_id).first()
    acc = (
        db.query(MtAccount)
        .filter(MtAccount.dataset_id == al.dataset_id, MtAccount.account_key == al.account_key)
        .first()
    )
    sigs = al.signals or {}
    summary_en = (
        f"Case Summary — Synthetic Dataset: {ds.name if ds else al.dataset_id}\n"
        f"Account: {al.account_key} (Region: {acc.region if acc else 'N/A'})\n"
        f"Assessment: Risk Score {al.risk_score}/100 ({al.severity.upper()}) | Detector: {al.detector_used} | Status: {al.review_status}\n"
        f"Notice: {DISCLAIMER_EN}\n\n"
        f"Key Signals:\n"
        f"- Unique incoming senders: {sigs.get('in_degree_unique', 0)} | Unique outgoing receivers: {sigs.get('out_degree_unique', 0)}\n"
        f"- Rapid pass-through pairs (<=120m): {sigs.get('rapid_passthrough_count', 0)} | Pass-through ratio: {sigs.get('passthrough_ratio', 0):.0%}\n"
        f"- Cycle detected: {'Yes' if sigs.get('in_cycle') else 'No'} | Shared devices: {', '.join(sigs.get('shared_device_keys', [])) or 'None'}\n"
        f"- Supporting transfers: {len(al.supporting_tx_keys or [])}\n\n"
        f"Plain-language Reasons:\n" + "\n".join(f"- {r}" for r in al.reasons_en)
    )
    summary_hi = (
        f"केस सारांश — सिंथेटिक डेटासेट: {ds.name if ds else al.dataset_id}\n"
        f"खाता: {al.account_key} (क्षेत्र: {acc.region if acc else 'N/A'})\n"
        f"मूल्यांकन: जोखिम स्कोर {al.risk_score}/100 ({al.severity.upper()}) | स्थिति: {al.review_status}\n"
        f"सूचना: {DISCLAIMER_HI}\n\n"
        f"मुख्य कारण:\n" + "\n".join(f"- {r}" for r in al.reasons_hi)
    )
    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "is_synthetic": True,
        "account_key": al.account_key,
        "risk_score": al.risk_score,
        "summary_en": summary_en,
        "summary_hi": summary_hi,
    }


@router.get("/datasets/{dataset_id}/export/graphml", summary="Export suspicious connected network as GraphML XML (admin only)")
def export_graphml(
    dataset_id: str,
    _admin: AdminUser,
    db: DbSession,
    flagged_only: bool = Query(default=True),
) -> Response:
    ds = db.query(MtDataset).filter(MtDataset.id == dataset_id).first()
    if not ds:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dataset not found.")
    xml_data = export_dataset_graphml(db, ds.id, flagged_only=flagged_only)
    return Response(
        content=xml_data,
        media_type="application/graphml+xml",
        headers={"Content-Disposition": f'attachment; filename="muletrace-{ds.id[:8]}.graphml"'},
    )
