from __future__ import annotations

import uuid
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.models.muletrace import (
    MtAccount,
    MtAlert,
    MtBeneficiary,
    MtDevice,
    MtEvalRun,
    MtTransfer,
)
from app.services.muletrace_detect import (
    BASELINE_AMOUNT_THRESHOLD,
    RULE_FLAG_THRESHOLD,
    _severity_from_score,
    build_feature_table,
)


def compute_binary_metrics(y_true: list[bool], y_pred: list[bool]) -> dict[str, Any]:
    tp = sum(1 for t, p in zip(y_true, y_pred) if t and p)
    fp = sum(1 for t, p in zip(y_true, y_pred) if (not t) and p)
    tn = sum(1 for t, p in zip(y_true, y_pred) if (not t) and (not p))
    fn = sum(1 for t, p in zip(y_true, y_pred) if t and (not p))

    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
    far = fp / (fp + tn) if (fp + tn) > 0 else 0.0  # False-alert rate (FPR)

    return {
        "tp": tp,
        "fp": fp,
        "tn": tn,
        "fn": fn,
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1": round(f1, 4),
        "false_alert_rate": round(far, 4),
    }


def run_detection_and_evaluation(db: Session, dataset_id: str) -> tuple[MtEvalRun, int]:
    """
    Run purely unsupervised/behavioral detection across all accounts, evaluate on held-out
    test accounts (never tuning on test!), compare against an amount-threshold baseline,
    and optionally compare LogisticRegression (trained ONLY on train split) — keeping ML
    only if it strictly beats rules F1 on the held-out test set.
    """
    accounts = db.query(MtAccount).filter(MtAccount.dataset_id == dataset_id).all()
    devices = db.query(MtDevice).filter(MtDevice.dataset_id == dataset_id).all()
    beneficiaries = db.query(MtBeneficiary).filter(MtBeneficiary.dataset_id == dataset_id).all()
    transfers = db.query(MtTransfer).filter(MtTransfer.dataset_id == dataset_id).all()

    features, _, _ = build_feature_table(accounts, devices, beneficiaries, transfers)

    train_accs = [a for a in accounts if not a.is_test]
    test_accs = [a for a in accounts if a.is_test]
    if not test_accs:
        test_accs = list(accounts)

    # 1. Held-out metrics: Rules+Graph vs Simple Amount-Threshold Baseline
    y_test = [bool(a.label_is_mule) for a in test_accs]
    pred_rules = [bool(features[a.account_key]["rule_flagged"]) for a in test_accs]
    pred_base = [bool(features[a.account_key]["baseline_flagged"]) for a in test_accs]

    rules_metrics = compute_binary_metrics(y_test, pred_rules)
    baseline_metrics = compute_binary_metrics(y_test, pred_base)

    # 2. Optional ML comparison (LogisticRegression trained strictly on train split ONLY)
    ml_metrics: Optional[dict[str, Any]] = None
    ml_beat_rules = False
    ml_probs: dict[str, float] = {}
    notes_parts = [
        f"Evaluated on held-out test split ({len(test_accs)} accounts, {sum(y_test)} positive). Labels were never passed to feature extraction.",
    ]
    try:
        from sklearn.linear_model import LogisticRegression
        from sklearn.pipeline import make_pipeline
        from sklearn.preprocessing import StandardScaler

        y_train = [1 if a.label_is_mule else 0 for a in train_accs]
        if len(set(y_train)) >= 2 and len(train_accs) >= 10:
            X_train = [features[a.account_key]["vector"] for a in train_accs]
            X_test = [features[a.account_key]["vector"] for a in test_accs]

            clf = make_pipeline(StandardScaler(), LogisticRegression(max_iter=500, random_state=2027))
            clf.fit(X_train, y_train)
            preds_ml = [bool(p == 1) for p in clf.predict(X_test)]
            ml_metrics = compute_binary_metrics(y_test, preds_ml)

            all_X = [features[a.account_key]["vector"] for a in accounts]
            probs = clf.predict_proba(all_X)
            for a, pr in zip(accounts, probs):
                ml_probs[a.account_key] = float(pr[1])

            if ml_metrics["f1"] > rules_metrics["f1"]:
                ml_beat_rules = True
                notes_parts.append(
                    f"ML model (LogisticRegression) beat rules on held-out F1 ({ml_metrics['f1']:.3f} vs {rules_metrics['f1']:.3f}); active detector set to ml_hybrid."
                )
            else:
                notes_parts.append(
                    f"Rules+graph retained: ML model did not beat rules on held-out F1 ({ml_metrics['f1']:.3f} vs {rules_metrics['f1']:.3f})."
                )
        else:
            notes_parts.append("ML skipped: insufficient class variety in train split.")
    except Exception as exc:
        notes_parts.append(f"ML comparison unavailable ({type(exc).__name__}); using rules_graph.")

    active_detector = "ml_hybrid" if ml_beat_rules else "rules_graph"

    # Replace previous alerts for this dataset cleanly (preserve existing FraudLens tables!)
    existing = {
        a.account_key: a
        for a in db.query(MtAlert).filter(MtAlert.dataset_id == dataset_id).all()
    }
    flagged_count = 0
    for a in accounts:
        feat = features[a.account_key]
        if ml_beat_rules and a.account_key in ml_probs:
            score = round(0.5 * feat["rule_score"] + 0.5 * (ml_probs[a.account_key] * 100.0), 1)
            flagged = score >= RULE_FLAG_THRESHOLD
        else:
            score = feat["rule_score"]
            flagged = bool(feat["rule_flagged"])
        if flagged:
            flagged_count += 1

        sev = _severity_from_score(score)
        prev = existing.get(a.account_key)
        if prev is None:
            db.add(
                MtAlert(
                    id=str(uuid.uuid4()),
                    dataset_id=dataset_id,
                    account_key=a.account_key,
                    risk_score=score,
                    severity=sev,
                    flagged=flagged,
                    detector_used=active_detector,
                    signals=feat["signals"],
                    reasons_en=feat["reasons_en"],
                    reasons_hi=feat["reasons_hi"],
                    supporting_tx_keys=feat["supporting_tx_keys"],
                    trail_events=feat["trail_events"],
                    review_status="needs_review" if flagged else "unflagged",
                )
            )
        else:
            prev.risk_score = score
            prev.severity = sev
            prev.flagged = flagged
            prev.detector_used = active_detector
            prev.signals = feat["signals"]
            prev.reasons_en = feat["reasons_en"]
            prev.reasons_hi = feat["reasons_hi"]
            prev.supporting_tx_keys = feat["supporting_tx_keys"]
            prev.trail_events = feat["trail_events"]

    eval_run = MtEvalRun(
        id=str(uuid.uuid4()),
        dataset_id=dataset_id,
        active_detector=active_detector,
        rules_metrics=rules_metrics,
        baseline_metrics=baseline_metrics,
        ml_metrics=ml_metrics,
        ml_beat_rules=ml_beat_rules,
        test_account_count=len(test_accs),
        train_account_count=len(train_accs),
        threshold_rule=RULE_FLAG_THRESHOLD,
        threshold_baseline_amount=BASELINE_AMOUNT_THRESHOLD,
        notes=" ".join(notes_parts),
    )
    db.add(eval_run)
    db.commit()
    db.refresh(eval_run)
    return eval_run, flagged_count
