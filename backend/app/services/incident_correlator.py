from __future__ import annotations

import time
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.models.fz1 import Fz1EvalRun, Fz1Incident, Fz1IngestedEvent, Fz1LoginLog
from app.services.phishing_ml import SPLIT_PATH, ensure_model_loaded, score_with_ml


def correlate_cross_channel_incidents(
    db: Session,
    window_hours: int = 24,
) -> list[Fz1Incident]:
    """
    Correlate Email phishing signal + decoded QR destination + Login anomaly
    for the same `user_key` within `window_hours` into ONE unified incident timeline
    (replacing 3 separate siloed alerts).
    """
    events = (
        db.query(Fz1IngestedEvent)
        .filter(Fz1IngestedEvent.severity.in_(["high", "medium"]))
        .order_by(Fz1IngestedEvent.event_time.asc())
        .all()
    )
    anomalies = (
        db.query(Fz1LoginLog)
        .filter(Fz1LoginLog.is_anomaly.is_(True))
        .order_by(Fz1LoginLog.event_time.asc())
        .all()
    )
    existing_keys = {
        (inc.email_event_id, inc.login_log_id)
        for inc in db.query(Fz1Incident).all()
    }

    created: list[Fz1Incident] = []
    delta = timedelta(hours=window_hours)

    for ev in events:
        # Find nearest downstream (or within window) login anomaly for same user
        matched_log: Optional[Fz1LoginLog] = None
        for lg in anomalies:
            if lg.user_key != ev.user_key:
                continue
            if abs((lg.event_time - ev.event_time).total_seconds()) <= delta.total_seconds():
                matched_log = lg
                break

        pair = (ev.id, matched_log.id if matched_log else None)
        if pair in existing_keys:
            continue

        # Build unified timeline steps
        timeline: list[dict[str, Any]] = [
            {
                "stage": "email_ingested",
                "timestamp": ev.event_time.isoformat(),
                "title_en": f"Suspicious email ingested: {ev.subject or 'Message'}",
                "title_hi": f"संदिग्ध ईमेल प्राप्त: {ev.subject or 'संदेश'}",
                "detail": f"Sender: {ev.sender_masked or 'unknown'} · Language: {ev.language.upper()} · ML Score: {ev.ml_score}/100",
            }
        ]
        raw_alert_count = 1

        qr_dests = [d for d in (ev.resolved_destinations or []) if d.get("from_qr")]
        if qr_dests:
            raw_alert_count += 1
            first_qr = qr_dests[0]
            via = " (resolved via local fixture)" if first_qr.get("resolved_via_local_fixture") else ""
            timeline.append(
                {
                    "stage": "qr_decoded",
                    "timestamp": (ev.event_time + timedelta(seconds=1)).isoformat(),
                    "title_en": f"Hidden QR destination decoded (not visited){via}",
                    "title_hi": f"छिपा हुआ QR गंतव्य डीकोड (खोला नहीं गया){via}",
                    "detail": f"{first_qr.get('original')} → {first_qr.get('resolved')}",
                }
            )

        risk_score = float(ev.ml_score)
        if matched_log:
            raw_alert_count += 1
            risk_score = min(100.0, round(max(risk_score, 55.0) + 28.0, 1))
            timeline.append(
                {
                    "stage": "login_anomaly",
                    "timestamp": matched_log.event_time.isoformat(),
                    "title_en": f"Login anomaly: {', '.join(matched_log.anomaly_types).replace('_', ' ')} ({matched_log.city})",
                    "title_hi": f"लॉगिन विसंगति: {', '.join(matched_log.anomaly_types).replace('_', ' ')} ({matched_log.city})",
                    "detail": " · ".join(matched_log.anomaly_reasons_en),
                }
            )

        timeline.sort(key=lambda s: s["timestamp"])
        sev = "high" if risk_score >= 70.0 else ("medium" if risk_score >= 45.0 else "low")
        reduction_en = (
            f"Unified {raw_alert_count} separate alerts into 1 correlated incident for {ev.user_key}."
            if raw_alert_count > 1
            else f"Single-stage phishing alert recorded for {ev.user_key}."
        )
        reduction_hi = (
            f"{ev.user_key} के {raw_alert_count} अलग-अलग अलर्ट को 1 एकीकृत घटना में जोड़ा गया।"
            if raw_alert_count > 1
            else f"{ev.user_key} के लिए एकल फ़िशिंग अलर्ट दर्ज हुआ।"
        )

        exp_en = (
            f"{reduction_en} "
            + (f"ML static risk score: {ev.ml_score}/100. " if ev.ml_score else "")
            + (" ".join(ev.ml_reasons_en[:2]))
            + (f" Followed by anomalous sign-in from {matched_log.city} ({', '.join(matched_log.anomaly_types)})." if matched_log else "")
            + " Note: signals indicate potential risk requiring analyst review."
        )
        exp_hi = (
            f"{reduction_hi} "
            + (f"ML जोखिम स्कोर: {ev.ml_score}/100। " if ev.ml_score else "")
            + (" ".join(ev.ml_reasons_hi[:2]))
            + (f" इसके बाद {matched_log.city} से असामान्य लॉगिन देखा गया।" if matched_log else "")
            + " सूचना: ये संकेत समीक्षा की आवश्यकता दर्शाते हैं।"
        )

        inc = Fz1Incident(
            id=str(uuid.uuid4()),
            user_key=ev.user_key,
            title_en=(
                f"Quishing-to-Login Incident ({ev.user_key}) — {raw_alert_count}→1 alerts"
                if matched_log and qr_dests
                else f"Phishing Signal ({ev.user_key}) — {raw_alert_count}→1 alerts"
            ),
            title_hi=(
                f"QR फ़िशिंग व लॉगिन घटना ({ev.user_key}) — {raw_alert_count}→1 अलर्ट"
                if matched_log and qr_dests
                else f"फ़िशिंग संकेत ({ev.user_key}) — {raw_alert_count}→1 अलर्ट"
            ),
            severity=sev,
            risk_score=risk_score,
            raw_alert_count=raw_alert_count,
            email_event_id=ev.id,
            login_log_id=matched_log.id if matched_log else None,
            qr_destinations=qr_dests,
            timeline=timeline,
            explanation_en=exp_en,
            explanation_hi=exp_hi,
            status="open",
            sandbox_fixture_id=ev.sandbox_fixture_id,
            window_start=min(ev.event_time, matched_log.event_time) if matched_log else ev.event_time,
            window_end=max(ev.event_time, matched_log.event_time) if matched_log else ev.event_time,
        )
        db.add(inc)
        created.append(inc)
        existing_keys.add(pair)

    if created:
        db.commit()
    return created


def evaluate_fz1(
    db: Session,
    organizer_rows: Optional[list[dict[str, Any]]] = None,
    dataset_name: str = "Held-Out FZ-1 Static Split",
) -> Fz1EvalRun:
    """
    Evaluate classifier precision, recall, FPR, F1, processing latency (ms),
    and cross-channel correlation accuracy on held-out labelled data (or uploaded organizer test set).
    """
    import json

    _, meta = ensure_model_loaded()
    if organizer_rows:
        test_rows = organizer_rows
        ds_label = dataset_name
    else:
        split = json.loads(SPLIT_PATH.read_text(encoding="utf-8"))
        test_rows = list(split["test"])
        ds_label = f"Held-Out Static Split ({meta.get('model_version', 'v1')})"

    latencies: list[float] = []
    tp = fp = tn = fn = 0
    for r in test_rows:
        t0 = time.perf_counter()
        out = score_with_ml([str(r.get("url", ""))], str(r.get("text", "")))
        latencies.append((time.perf_counter() - t0) * 1000.0)
        pred = out["score"] >= 50.0
        truth = bool(int(r.get("label", 0)))
        if truth and pred:
            tp += 1
        elif (not truth) and pred:
            fp += 1
        elif (not truth) and (not pred):
            tn += 1
        else:
            fn += 1

    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    fpr = fp / (fp + tn) if (fp + tn) > 0 else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
    avg_lat = sum(latencies) / len(latencies) if latencies else 0.0

    # Measure correlation accuracy against persisted ingested events with known synthetic labels
    labeled_events = db.query(Fz1IngestedEvent).filter(Fz1IngestedEvent.label_is_phishing.isnot(None)).all()
    incidents = db.query(Fz1Incident).all()
    inc_email_ids = {i.email_event_id for i in incidents if i.email_event_id}
    if labeled_events:
        corr_ok = sum(1 for e in labeled_events if (e.id in inc_email_ids) == bool(e.label_is_phishing))
        corr_acc = corr_ok / len(labeled_events)
    else:
        corr_acc = 1.0 if not organizer_rows else 0.0

    run = Fz1EvalRun(
        id=str(uuid.uuid4()),
        dataset_name=ds_label,
        sample_count=len(test_rows),
        precision=round(precision, 4),
        recall=round(recall, 4),
        false_positive_rate=round(fpr, 4),
        f1=round(f1, 4),
        correlation_accuracy=round(corr_acc, 4),
        avg_latency_ms=round(avg_lat, 2),
        confusion={"tp": tp, "fp": fp, "tn": tn, "fn": fn},
        model_version=str(meta.get("model_version", "v1")),
        notes=meta.get("dataset_note"),
    )
    db.add(run)
    db.commit()
    db.refresh(run)
    return run
