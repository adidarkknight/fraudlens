from __future__ import annotations

import csv
import io
import json
import time
import uuid
from datetime import datetime, timezone
from typing import Annotated, Literal, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.crypto import mask_email
from app.core.database import get_db
from app.core.security import enforce_rate_limit, require_roles
from app.models.entities import AuditLog, User, UserRole
from app.models.fz1 import Fz1EvalRun, Fz1Feedback, Fz1Incident, Fz1IngestedEvent, Fz1LoginLog
from app.services.incident_correlator import correlate_cross_channel_incidents, evaluate_fz1
from app.services.log_anomaly import generate_synthetic_login_logs
from app.services.masking import mask_sensitive_data
from app.services.phishing_ml import ensure_model_loaded, score_with_ml, train_and_save_model
from app.services.quishing_service import (
    SANDBOX_FIXTURE_HTML,
    build_inert_eml_fixtures,
    extract_eml_signals,
    extract_plain_message_signals,
    load_shortener_fixtures,
)

router = APIRouter(prefix="/fz1", tags=["FZ-1 Quishing-to-Incident"], dependencies=[Depends(enforce_rate_limit)])

AdminUser = Annotated[User, Depends(require_roles(UserRole.ADMIN))]
DbSession = Annotated[Session, Depends(get_db)]


class IngestMessageIn(BaseModel):
    text: str = Field(..., min_length=4, max_length=6000)
    user_key: str = Field(default="usr_aarav", min_length=2, max_length=80)
    language: Literal["en", "hi", "mr"] = "en"


class IncidentUpdateIn(BaseModel):
    status: Literal["open", "investigating", "confirmed", "false_positive"]
    analyst_notes: str = Field(default="", max_length=1500)


class FeedbackIn(BaseModel):
    incident_id: Optional[str] = None
    event_id: Optional[str] = None
    url_sample: str = Field(default="", max_length=1000)
    text_sample: str = Field(default="", max_length=1500)
    analyst_label: Literal[0, 1]
    note: str = Field(default="", max_length=600)


def _event_out(e: Fz1IngestedEvent) -> dict:
    return {
        "id": e.id,
        "user_key": e.user_key,
        "source_type": e.source_type,
        "subject": e.subject,
        "sender_masked": e.sender_masked,
        "language": e.language,
        "extracted_urls": e.extracted_urls,
        "decoded_qr_urls": e.decoded_qr_urls,
        "resolved_destinations": e.resolved_destinations,
        "inline_image_count": e.inline_image_count,
        "attachment_image_count": e.attachment_image_count,
        "email_header_signals": e.email_header_signals,
        "ml_score": e.ml_score,
        "ml_reasons_en": e.ml_reasons_en,
        "ml_reasons_hi": e.ml_reasons_hi,
        "severity": e.severity,
        "text_snippet_masked": e.text_snippet_masked,
        "sandbox_fixture_id": e.sandbox_fixture_id,
        "processing_ms": e.processing_ms,
        "event_time": e.event_time.isoformat(),
    }


def _incident_out(i: Fz1Incident) -> dict:
    return {
        "id": i.id,
        "user_key": i.user_key,
        "title_en": i.title_en,
        "title_hi": i.title_hi,
        "severity": i.severity,
        "risk_score": i.risk_score,
        "raw_alert_count": i.raw_alert_count,
        "email_event_id": i.email_event_id,
        "login_log_id": i.login_log_id,
        "qr_destinations": i.qr_destinations,
        "timeline": i.timeline,
        "explanation_en": i.explanation_en,
        "explanation_hi": i.explanation_hi,
        "status": i.status,
        "analyst_notes": i.analyst_notes,
        "sandbox_fixture_id": i.sandbox_fixture_id,
        "window_start": i.window_start.isoformat(),
        "window_end": i.window_end.isoformat(),
    }


def _persist_ingested(
    db: Session,
    extracted: dict,
    user_key: str,
    source_type: str,
    language: str,
    sandbox_id: Optional[str] = None,
    label_is_phishing: Optional[bool] = None,
    event_time: Optional[datetime] = None,
) -> Fz1IngestedEvent:
    t0 = time.perf_counter()
    # Use resolved destination URLs for static ML scoring (NEVER fetches live URLs!)
    urls_for_ml = [r["resolved"] for r in extracted["resolved_destinations"]] or extracted["extracted_urls"]
    ml = score_with_ml(urls_for_ml, extracted["body_text"])

    header_pts = int(extracted.get("email_header_signals", {}).get("email_score", 0))
    combined = min(100.0, round(max(ml["score"], header_pts * 0.85) + (10.0 if extracted["decoded_qr_urls"] and ml["score"] >= 50 else 0.0), 1))
    sev = "high" if combined >= 70.0 else ("medium" if combined >= 40.0 else "low")

    reasons_en = list(dict.fromkeys((extracted.get("header_reasons_en") or []) + ml["reasons_en"]))[:6]
    reasons_hi = list(dict.fromkeys((extracted.get("header_reasons_hi") or []) + ml["reasons_hi"]))[:6]
    if extracted["decoded_qr_urls"]:
        reasons_en.insert(0, f"Decoded {len(extracted['decoded_qr_urls'])} QR destination(s) server-side without visiting live links.")
        reasons_hi.insert(0, f"लाइव लिंक खोले बिना सर्वर पर {len(extracted['decoded_qr_urls'])} QR गंतव्य डीकोड किए गए।")

    sender_raw = extracted.get("from_header") or ""
    sender_masked = mask_email(sender_raw) or sender_raw[:80] or None
    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)

    ent = Fz1IngestedEvent(
        id=str(uuid.uuid4()),
        user_key=user_key.strip()[:80],
        source_type=source_type,
        subject=(extracted.get("subject") or "")[:250],
        sender_masked=sender_masked,
        language=language,
        extracted_urls=extracted["extracted_urls"],
        decoded_qr_urls=extracted["decoded_qr_urls"],
        resolved_destinations=extracted["resolved_destinations"],
        inline_image_count=int(extracted["inline_image_count"]),
        attachment_image_count=int(extracted["attachment_image_count"]),
        email_header_signals=extracted["email_header_signals"],
        ml_score=combined,
        ml_reasons_en=reasons_en,
        ml_reasons_hi=reasons_hi,
        severity=sev,
        text_snippet_masked=mask_sensitive_data(extracted["body_text"][:500]).masked_text,
        sandbox_fixture_id=sandbox_id,
        processing_ms=elapsed_ms,
        is_synthetic=True,
        label_is_phishing=label_is_phishing,
        event_time=event_time or datetime.now(timezone.utc),
    )
    db.add(ent)
    db.commit()
    db.refresh(ent)
    return ent


@router.get("/model/info", summary="Get saved phishing ML classifier metadata & local shortener fixture map (admin only)")
def model_info(_admin: AdminUser) -> dict:
    _, meta = ensure_model_loaded()
    return {"model": meta, "shortener_fixtures": load_shortener_fixtures()}


@router.get("/fixtures", summary="List inert .eml quishing & benign fixtures (EN/HI/MR) (admin only)")
def list_fixtures(_admin: AdminUser) -> list[dict]:
    fixtures = build_inert_eml_fixtures()
    return [
        {k: v for k, v in f.items() if k != "eml_bytes"}
        for f in fixtures
    ]


@router.get("/fixtures/{fixture_id}/sandbox-html", summary="Serve inert local fixture HTML for sandboxed iframe preview (admin only)")
def get_sandbox_html(fixture_id: str, _admin: AdminUser) -> Response:
    html = SANDBOX_FIXTURE_HTML.get(fixture_id)
    if not html:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No local sandbox fixture for this ID.")
    return Response(
        content=html,
        media_type="text/html; charset=utf-8",
        headers={
            "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.post("/demo/run-fixtures", status_code=status.HTTP_201_CREATED, summary="Ingest all inert EN/HI/MR fixtures, generate synthetic logs & correlate 3->1 incidents (admin only)")
def run_all_fixtures(admin: AdminUser, db: DbSession, seed: int = Query(default=2027, ge=1, le=999999)) -> dict:
    now = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
    fixtures = build_inert_eml_fixtures()
    ingested = []
    for sp in fixtures:
        extracted = extract_eml_signals(sp["eml_bytes"])
        ent = _persist_ingested(
            db=db,
            extracted=extracted,
            user_key=sp["user_key"],
            source_type="fixture",
            language=sp["language"],
            sandbox_id=sp["sandbox_id"],
            label_is_phishing=sp["label_is_phishing"],
            event_time=now,
        )
        ingested.append(_event_out(ent))

    run_id, logs = generate_synthetic_login_logs(db, seed=seed, base_time=now)
    incidents = correlate_cross_channel_incidents(db, window_hours=24)
    ev = evaluate_fz1(db)

    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            actor_id=admin.id,
            actor_role=admin.role.value,
            action="fz1.demo_fixtures_run",
            target_type="fz1",
            target_id=run_id,
            details={"ingested": len(ingested), "logs": len(logs), "incidents_created": len(incidents)},
        )
    )
    db.commit()
    return {
        "ingested_events": ingested,
        "log_run_id": run_id,
        "logs_generated": len(logs),
        "incidents_created": len(incidents),
        "evaluation": {
            "precision": ev.precision,
            "recall": ev.recall,
            "false_positive_rate": ev.false_positive_rate,
            "f1": ev.f1,
            "correlation_accuracy": ev.correlation_accuracy,
            "avg_latency_ms": ev.avg_latency_ms,
        },
    }


@router.post("/ingest/eml", status_code=status.HTTP_201_CREATED, summary="Upload .eml email: extract text links, inline/attached images, decode QR server-side, score with static ML (admin only)")
async def ingest_eml(
    admin: AdminUser,
    db: DbSession,
    file: UploadFile = File(...),
    user_key: str = Form("usr_aarav"),
    language: Literal["en", "hi", "mr"] = Form("en"),
) -> dict:
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded .eml file is empty.")
    if len(raw) > 8 * 1024 * 1024:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="Email file exceeds 8 MB limit.")
    extracted = extract_eml_signals(raw)
    ent = _persist_ingested(db, extracted, user_key=user_key, source_type="eml", language=language)
    created_inc = correlate_cross_channel_incidents(db, window_hours=24)
    return {"event": _event_out(ent), "correlated_incidents_created": len(created_inc)}


@router.post("/ingest/message", status_code=status.HTTP_201_CREATED, summary="Ingest pasted message and optional QR image (admin only)")
async def ingest_message(
    _admin: AdminUser,
    db: DbSession,
    text: str = Form(...),
    user_key: str = Form("usr_aarav"),
    language: Literal["en", "hi", "mr"] = Form("en"),
    qr_image: Optional[UploadFile] = File(None),
) -> dict:
    if not text.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Message text cannot be empty.")
    img_bytes = await qr_image.read() if qr_image else None
    extracted = extract_plain_message_signals(text, qr_image_bytes=img_bytes)
    ent = _persist_ingested(db, extracted, user_key=user_key, source_type="message", language=language)
    created_inc = correlate_cross_channel_incidents(db, window_hours=24)
    return {"event": _event_out(ent), "correlated_incidents_created": len(created_inc)}


@router.get("/events", summary="List ingested email/message/QR events (admin only)")
def list_events(_admin: AdminUser, db: DbSession) -> list[dict]:
    rows = db.query(Fz1IngestedEvent).order_by(Fz1IngestedEvent.event_time.desc()).limit(60).all()
    return [_event_out(r) for r in rows]


@router.post("/logs/generate", status_code=status.HTTP_201_CREATED, summary="Generate seeded synthetic login logs and run anomaly detection (admin only)")
def generate_logs(_admin: AdminUser, db: DbSession, seed: int = Query(default=2027, ge=1, le=999999)) -> dict:
    run_id, logs = generate_synthetic_login_logs(db, seed=seed)
    anomalies = sum(1 for l in logs if l.is_anomaly)
    return {"run_id": run_id, "total_logs": len(logs), "anomalies_detected": anomalies}


@router.get("/logs", summary="List synthetic login logs and detected anomalies (admin only)")
def list_logs(_admin: AdminUser, db: DbSession, anomalies_only: bool = Query(default=False)) -> list[dict]:
    q = db.query(Fz1LoginLog)
    if anomalies_only:
        q = q.filter(Fz1LoginLog.is_anomaly.is_(True))
    rows = q.order_by(Fz1LoginLog.event_time.desc()).limit(100).all()
    return [
        {
            "id": l.id,
            "user_key": l.user_key,
            "city": l.city,
            "country": l.country,
            "ip_masked": l.ip_masked,
            "device_label": l.device_label,
            "is_anomaly": l.is_anomaly,
            "anomaly_types": l.anomaly_types,
            "anomaly_reasons_en": l.anomaly_reasons_en,
            "anomaly_reasons_hi": l.anomaly_reasons_hi,
            "travel_speed_kmh": l.travel_speed_kmh,
            "event_time": l.event_time.isoformat(),
        }
        for l in rows
    ]


@router.post("/correlate", summary="Correlate ingested email/QR signals with login anomalies (admin only)")
def run_correlate(_admin: AdminUser, db: DbSession, window_hours: int = Query(default=24, ge=1, le=168)) -> dict:
    created = correlate_cross_channel_incidents(db, window_hours=window_hours)
    return {"created_count": len(created), "incidents": [_incident_out(i) for i in created]}


@router.get("/incidents", summary="List unified correlated quishing incidents (admin only)")
def list_incidents(_admin: AdminUser, db: DbSession) -> list[dict]:
    rows = db.query(Fz1Incident).order_by(Fz1Incident.risk_score.desc(), Fz1Incident.created_at.desc()).limit(100).all()
    return [_incident_out(r) for r in rows]


@router.patch("/incidents/{incident_id}", summary="Update incident status & analyst notes (admin only)")
def update_incident(incident_id: str, payload: IncidentUpdateIn, admin: AdminUser, db: DbSession) -> dict:
    inc = db.query(Fz1Incident).filter(Fz1Incident.id == incident_id).first()
    if not inc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Incident not found.")
    inc.status = payload.status
    inc.analyst_notes = payload.analyst_notes.strip() or inc.analyst_notes
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            actor_id=admin.id,
            actor_role=admin.role.value,
            action="fz1.incident_updated",
            target_type="fz1_incident",
            target_id=inc.id,
            details={"status": payload.status},
        )
    )
    db.commit()
    db.refresh(inc)
    return _incident_out(inc)


@router.post("/evaluate", summary="Run held-out evaluation (or upload organizer CSV/JSON labelled test set) (admin only)")
async def run_evaluation(
    _admin: AdminUser,
    db: DbSession,
    test_file: Optional[UploadFile] = File(None),
) -> dict:
    org_rows = None
    ds_name = "Held-Out Static Split"
    if test_file is not None:
        raw = await test_file.read()
        if not raw:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded test set is empty.")
        text = raw.decode("utf-8-sig")
        fname = (test_file.filename or "test.csv").lower()
        try:
            if fname.endswith(".json"):
                parsed = json.loads(text)
                org_rows = parsed if isinstance(parsed, list) else parsed.get("rows", [])
            else:
                org_rows = [dict(r) for r in csv.DictReader(io.StringIO(text))]
        except Exception as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Invalid test file: {exc}") from exc
        if not org_rows or "url" not in org_rows[0] or "label" not in org_rows[0]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Organizer test set must include columns/keys: 'url', 'label' (0 or 1), and optional 'text'.",
            )
        ds_name = f"Organizer Test Set ({test_file.filename})"

    run = evaluate_fz1(db, organizer_rows=org_rows, dataset_name=ds_name)
    return {
        "id": run.id,
        "dataset_name": run.dataset_name,
        "sample_count": run.sample_count,
        "precision": run.precision,
        "recall": run.recall,
        "false_positive_rate": run.false_positive_rate,
        "f1": run.f1,
        "correlation_accuracy": run.correlation_accuracy,
        "avg_latency_ms": run.avg_latency_ms,
        "confusion": run.confusion,
        "model_version": run.model_version,
        "notes": run.notes,
        "created_at": run.created_at.isoformat(),
    }


@router.get("/evaluations", summary="List recent FZ-1 evaluation runs (admin only)")
def list_evaluations(_admin: AdminUser, db: DbSession) -> list[dict]:
    rows = db.query(Fz1EvalRun).order_by(Fz1EvalRun.created_at.desc()).limit(10).all()
    return [
        {
            "id": r.id,
            "dataset_name": r.dataset_name,
            "sample_count": r.sample_count,
            "precision": r.precision,
            "recall": r.recall,
            "false_positive_rate": r.false_positive_rate,
            "f1": r.f1,
            "correlation_accuracy": r.correlation_accuracy,
            "avg_latency_ms": r.avg_latency_ms,
            "confusion": r.confusion,
            "model_version": r.model_version,
            "notes": r.notes,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.post("/feedback", status_code=status.HTTP_201_CREATED, summary="Bonus: record analyst feedback label for retraining (admin only)")
def add_feedback(payload: FeedbackIn, admin: AdminUser, db: DbSession) -> dict:
    fb = Fz1Feedback(
        id=str(uuid.uuid4()),
        event_id=payload.event_id,
        incident_id=payload.incident_id,
        url_sample=payload.url_sample,
        text_sample=payload.text_sample,
        analyst_label=payload.analyst_label,
        note=payload.note.strip() or None,
        actor_id=admin.id,
    )
    db.add(fb)
    db.commit()
    db.refresh(fb)
    return {"id": fb.id, "analyst_label": fb.analyst_label, "total_feedback": db.query(Fz1Feedback).count()}


@router.post("/model/retrain", summary="Bonus: retrain static-feature phishing classifier incorporating analyst feedback (admin only)")
def retrain_model(admin: AdminUser, db: DbSession) -> dict:
    rows = db.query(Fz1Feedback).all()
    extra = [
        {"url": r.url_sample, "text": r.text_sample, "label": int(r.analyst_label), "source": "analyst_feedback"}
        for r in rows
    ]
    ver = f"v{1 + len(extra)}"
    meta = train_and_save_model(extra_rows=extra, version_tag=ver)
    db.add(
        AuditLog(
            id=str(uuid.uuid4()),
            actor_id=admin.id,
            actor_role=admin.role.value,
            action="fz1.model_retrained",
            target_type="fz1_model",
            target_id=ver,
            details={"feedback_rows": len(extra), "held_out_f1": meta["held_out_f1"]},
        )
    )
    db.commit()
    return meta
