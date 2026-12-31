from __future__ import annotations

import json
import math
import re
from pathlib import Path
from typing import Any, Optional
from urllib.parse import urlparse

import joblib
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score, precision_score, recall_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

DATA_DIR = Path(__file__).resolve().parents[2] / "data" / "fz1"
MODEL_PATH = DATA_DIR / "phishing_clf.joblib"
META_PATH = DATA_DIR / "model_meta.json"
SPLIT_PATH = DATA_DIR / "dataset_split.json"

SHORTENERS = {
    "bit.ly", "tinyurl.com", "t.co", "rb.gy", "is.gd", "cutt.ly", "shorturl.at",
    "tiny.cc", "t.ly", "s.id", "v.gd", "goo.gl", "qrfy.example", "qr.example.invalid",
}
SUSPICIOUS_TLDS = {
    "xyz", "top", "click", "loan", "vip", "buzz", "shop", "work", "support",
    "monster", "rest", "tk", "ml", "ga", "cf", "gq", "cfd", "sbs", "icu", "invalid",
}
URGENCY_TERMS = {
    # English + Hindi + Marathi phishing cues (computed strictly on text, never visiting page)
    "urgent", "verify", "kyc", "suspend", "blocked", "expire", "otp", "pin",
    "refund", "lottery", "reward", "claim", "password", "login", "secure",
    "immediately", "action required", "account locked", "electricity", "challan",
    # Hindi
    "तुरंत", "बंद", "सत्यापित", "केवाईसी", "ओटीपी", "रिफंड", "इनाम", "लॉटरी", "खाता",
    # Marathi
    "तातडीने", "पडताळणी", "ब्लॉक", "खाते", "बक्षीस", "ओटीपी", "अद्ययावत",
}
BRAND_SPOOF_TERMS = {
    "sbi", "hdfc", "icici", "axis", "kotak", "pnb", "rbi", "npci", "uidai",
    "paytm", "phonepe", "irctc", "incometax", "epfo", "amazon", "microsoft", "google",
}
OFFICIAL_DOMAINS = {
    "onlinesbi.sbi", "sbi.co.in", "hdfcbank.com", "icicibank.com", "axisbank.com",
    "kotak.com", "pnbindia.in", "rbi.org.in", "npci.org.in", "uidai.gov.in",
    "paytm.com", "phonepe.com", "irctc.co.in", "incometax.gov.in", "epfindia.gov.in",
    "cybercrime.gov.in", "sancharsaathi.gov.in", "github.com", "google.com", "microsoft.com",
    "wikipedia.org", "bbc.com", "thehindu.com",
}

FEATURE_NAMES = [
    "url_length",
    "has_ip_literal",
    "has_at_symbol",
    "has_double_slash_redirect",
    "has_hyphen_in_domain",
    "subdomain_depth",
    "is_https",
    "is_shortener",
    "suspicious_tld",
    "digit_ratio",
    "domain_entropy",
    "brand_lookalike_mismatch",
    "path_keyword_hits",
    "text_urgency_hits",
]


def _shannon_entropy(s: str) -> float:
    if not s:
        return 0.0
    counts: dict[str, int] = {}
    for ch in s:
        counts[ch] = counts.get(ch, 0) + 1
    n = len(s)
    return -sum((c / n) * math.log2(c / n) for c in counts.values())


def extract_static_features(url: str, message_text: str = "") -> dict[str, float]:
    """
    Extract ONLY lexical URL and message-text features computable WITHOUT visiting any live page.
    Mirrors the static lexical subset of UCI Phishing Websites (no WHOIS/HTML/iframe live fetches).
    """
    raw_url = (url or "").strip()
    parsed = urlparse(raw_url if "://" in raw_url else f"http://{raw_url}") if raw_url else None
    host = (parsed.hostname or "").lower() if parsed else ""
    path_q = f"{parsed.path or ''} {parsed.query or ''}".lower() if parsed else ""

    has_ip = 1.0 if re.match(r"^\d{1,3}(\.\d{1,3}){3}$", host) else 0.0
    parts = [p for p in host.split(".") if p]
    tld = parts[-1] if parts else ""
    subdomain_depth = float(max(0, len(parts) - 2))
    is_https = 1.0 if (parsed and parsed.scheme.lower() == "https") else 0.0
    is_short = 1.0 if host in SHORTENERS else 0.0
    is_sus_tld = 1.0 if tld in SUSPICIOUS_TLDS else 0.0
    has_hyphen = 1.0 if "-" in host else 0.0
    has_at = 1.0 if "@" in raw_url else 0.0
    dbl_slash = 1.0 if raw_url.find("//", 8) != -1 else 0.0
    digits = sum(1 for c in raw_url if c.isdigit())
    digit_ratio = digits / max(1, len(raw_url))

    is_official = any(host == d or host.endswith(f".{d}") for d in OFFICIAL_DOMAINS)
    brand_hit = any(b in host for b in BRAND_SPOOF_TERMS)
    brand_mismatch = 1.0 if (brand_hit and not is_official and host) else 0.0

    kw_list = ("login", "verify", "kyc", "secure", "update", "account", "signin", "otp", "refund", "claim", "auth")
    path_kw = float(sum(1 for k in kw_list if k in path_q or k in host))

    text_l = (message_text or "").lower()
    text_hits = float(sum(1 for t in URGENCY_TERMS if t in text_l))

    return {
        "url_length": float(len(raw_url)),
        "has_ip_literal": has_ip,
        "has_at_symbol": has_at,
        "has_double_slash_redirect": dbl_slash,
        "has_hyphen_in_domain": has_hyphen,
        "subdomain_depth": subdomain_depth,
        "is_https": is_https,
        "is_shortener": is_short,
        "suspicious_tld": is_sus_tld,
        "digit_ratio": round(digit_ratio, 4),
        "domain_entropy": round(_shannon_entropy(host), 4),
        "brand_lookalike_mismatch": brand_mismatch,
        "path_keyword_hits": path_kw,
        "text_urgency_hits": text_hits,
    }


def _explain_features(feat: dict[str, float]) -> tuple[list[str], list[str]]:
    en: list[str] = []
    hi: list[str] = []
    if feat["brand_lookalike_mismatch"] > 0:
        en.append("URL mentions a trusted bank/portal name on an unofficial domain (lookalike spoof).")
        hi.append("URL किसी बैंक या सरकारी पोर्टल का नाम गैर-आधिकारिक डोमेन पर उपयोग करता है।")
    if feat["has_ip_literal"] > 0:
        en.append("URL uses a raw numeric IP address instead of a domain name.")
        hi.append("URL डोमेन नाम के बजाय सीधे IP पते का उपयोग करता है।")
    if feat["suspicious_tld"] > 0:
        en.append("URL uses a high-risk/inert domain ending often seen in phishing fixtures.")
        hi.append("URL संदिग्ध या फ़िशिंग में अक्सर दिखने वाले डोमेन एक्सटेंशन का उपयोग करता है।")
    if feat["is_shortener"] > 0:
        en.append("URL uses a link shortener that hides the true destination.")
        hi.append("URL शॉर्टनर लिंक है जो असली गंतव्य को छिपाता है।")
    if feat["has_at_symbol"] > 0 or feat["has_double_slash_redirect"] > 0:
        en.append("URL contains deceptive '@' or embedded '//' redirect characters.")
        hi.append("URL में भ्रामक '@' या '//' रीडायरेक्ट चिह्न हैं।")
    if feat["path_keyword_hits"] >= 1:
        en.append(f"URL path/domain contains {int(feat['path_keyword_hits'])} credential/urgency keyword(s).")
        hi.append(f"URL में {int(feat['path_keyword_hits'])} लॉगिन या तात्कालिकता संकेत शब्द हैं।")
    if feat["text_urgency_hits"] >= 1:
        en.append(f"Message text contains {int(feat['text_urgency_hits'])} phishing/urgency cue(s) (EN/HI/MR).")
        hi.append(f"संदेश में {int(feat['text_urgency_hits'])} दबाव/फ़िशिंग संकेत शब्द पाए गए (EN/HI/MR)।")
    if feat["is_https"] == 0 and feat["url_length"] > 0:
        en.append("URL uses unencrypted HTTP rather than HTTPS.")
        hi.append("URL असुरक्षित HTTP का उपयोग करता है, HTTPS का नहीं।")
    if not en:
        en.append("No strong lexical phishing markers detected in URL or message text.")
        hi.append("URL या संदेश में कोई प्रमुख फ़िशिंग संकेत नहीं मिला।")
    return en[:5], hi[:5]


def default_training_corpus() -> list[dict[str, Any]]:
    """
    Static, inert phishing & benign training corpus covering English, Hindi & Marathi lures.
    Uses ONLY non-live `.example` / `.invalid` / official benign domain patterns.
    Serves as the reproducible local training split until an organizer/UCI CSV is placed.
    """
    phish = [
        ("http://sbi-kyc-update.xyz/login?verify=pan", "URGENT: Your SBI KYC is suspended today. Scan QR to verify OTP immediately."),
        ("http://hdfcbank-secure-verify.top/auth/login", "Account blocked! Complete KYC verification within 2 hours or lose access."),
        ("http://198.51.100.42/epfo-claim/login", "Claim pending PF refund immediately by scanning the attached QR code."),
        ("http://paytm-cashback-reward.click/claim?otp=1", "Congratulations! You won Rs 15,000 reward. Scan QR and enter PIN to claim."),
        ("http://incometax-refund-portal.ml/verify/account", "Income Tax refund pending. Login via QR link to verify bank account."),
        ("http://icici-alert-update.tk/signin", "Unusual login detected on your ICICI account. Confirm password immediately."),
        ("http://uidai-aadhaar-kyc.gq/update/secure", "Aadhaar suspension alert. Update KYC using QR code attached."),
        ("http://electricity-bill-urgent.sbs/pay-now", "Power supply will be disconnected tonight at 9 PM. Verify bill via QR."),
        ("http://axisbank.verify-alert.xyz/login@fake", "Axis security alert! Urgent action required to avoid blocked card."),
        ("http://microsoft-sso-login.cfd/reauth?next=//evil.example", "Session expired. Scan QR code on mobile to re-authenticate password."),
        ("https://bit.ly/fz1-kyc-trap", "तुरंत सूचना: आपका बैंक खाता आज बंद हो जाएगा। केवाईसी सत्यापित करने के लिए QR स्कैन करें और ओटीपी दर्ज करें।"),
        ("http://rbi-refund-claim.icu/verify", "बधाई हो! आपका रिफंड स्वीकृत है। इनाम पाने के लिए तुरंत लॉगिन करें।"),
        ("http://sbi-alert-verify.buzz/kyc-login", "तातडीने सूचना: तुमचे खाते आज ब्लॉक होईल. केवायसी पडताळणीसाठी QR स्कॅन करा आणि ओटीपी भरा."),
        ("http://phonepe-reward-claim.rest/claim", "तुम्हाला ₹5000 बक्षीस मिळाले आहे. खाते अद्ययावत करण्यासाठी QR लिंक उघडा."),
        ("http://irctc-refund-fast.work/claim/ticket", "Ticket refund stuck. Verify UPI PIN via QR code to receive money."),
        ("http://kotak-netbanking-check.top/secure", "Action required: Kotak netbanking password expires in 1 hour."),
        ("http://challan-traffic-pay.xyz/fine/login", "Pending traffic challan notice. Pay urgently using QR code to avoid arrest."),
        ("http://pnb-kyc-check.support/update", "PNB customer urgent alert: KYC expired, account locked."),
        ("http://npci-upi-shield.click/verify", "NPCI warning: verify UPI ID via attached QR or lose access."),
        ("http://customs-parcel-hold.loan/pay", "Your parcel is held by customs. Scan QR to pay clearance fee immediately."),
        ("http://amazon-job-offer.vip/claim", "Part-time job offer Rs 5000 daily. Scan QR to verify registration."),
        ("https://tinyurl.com/fz1-sso-fake", "IT Helpdesk: Mandatory MFA reset. Scan attached QR code now."),
        ("http://google-workspace-check.monster/signin", "Unusual sign-in attempt. Confirm your password right away."),
        ("http://epfo-kyc-reset.xyz/login", "EPFO passbook blocked. Update KYC urgently using QR link."),
    ]
    benign = [
        ("https://www.rbi.org.in/commonman/English/Scripts/RBIKehtaHai.aspx", "Monthly consumer awareness bulletin from Reserve Bank of India."),
        ("https://www.npci.org.in/what-we-do/upi/product-overview", "Quarterly product newsletter covering UPI features."),
        ("https://onlinesbi.sbi/documents/interest-rates.pdf", "Updated fixed deposit interest rate schedule effective next month."),
        ("https://www.hdfcbank.com/personal/ways-to-bank", "Information about branch timings and digital banking channels."),
        ("https://www.icicibank.com/blogs/safe-banking", "Tips for staying safe online and protecting your credentials."),
        ("https://github.com/adidarkknight/fraudlens", "Pull request review reminder for repository documentation update."),
        ("https://www.incometax.gov.in/iec/foportal/", "Reminder: income tax filing calendar for the current assessment year."),
        ("https://cybercrime.gov.in", "Official public cyber awareness digest for citizens."),
        ("https://sancharsaathi.gov.in/", "Check telecom security advisories from Department of Telecommunications."),
        ("https://www.thehindu.com/sci-tech/technology/", "Weekly technology news briefing from our editorial team."),
        ("https://www.bbc.com/news/technology", "Daily headline summary for subscribers."),
        ("https://en.wikipedia.org/wiki/Phishing", "Study group reading notes for Friday cybersecurity seminar."),
        ("https://www.irctc.co.in/nget/train-search", "Your confirmed train booking summary for next Tuesday."),
        ("https://www.epfindia.gov.in/site_en/index.php", "Scheduled maintenance notice for the member portal on Sunday."),
        ("https://www.uidai.gov.in/en/", "Official Aadhaar FAQ update regarding document formats."),
        ("https://paytm.com/blog/safety", "Monthly merchant guide for accepting QR payments safely."),
        ("https://www.phonepe.com/trust-and-safety/", "Best practices on never sharing PINs to receive payments."),
        ("https://www.axisbank.com/docs/holiday-list", "Regional bank holiday list for Q1 2027."),
        ("https://www.kotak.com/en/personal-banking.html", "Welcome brochure for new savings account holders."),
        ("https://www.pnbindia.in/Home.aspx", "Branch relocation notice for South Delhi customers."),
        ("https://www.microsoft.com/en-in/security", "Enterprise security webinar invitation for next Thursday."),
        ("https://www.google.com/safetycenter/", "Annual digital safety guide for families."),
        ("https://github.com/topics/cybersecurity", "Open-source project digest sent every Monday."),
        ("https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx", "Press release regarding scheduled monetary policy briefing."),
    ]
    rows: list[dict[str, Any]] = []
    for u, t in phish:
        rows.append({"url": u, "text": t, "label": 1, "source": "fz1_static_fixture"})
    for u, t in benign:
        rows.append({"url": u, "text": t, "label": 0, "source": "fz1_static_fixture"})
    return rows


def train_and_save_model(
    extra_rows: Optional[list[dict[str, Any]]] = None,
    version_tag: str = "v1",
    seed: int = 2027,
) -> dict[str, Any]:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    rows = default_training_corpus() + (extra_rows or [])
    X = np.array([[extract_static_features(r["url"], r.get("text", ""))[k] for k in FEATURE_NAMES] for r in rows], dtype=float)
    y = np.array([int(r["label"]) for r in rows], dtype=int)

    idx = np.arange(len(rows))
    train_idx, test_idx = train_test_split(idx, test_size=0.30, random_state=seed, stratify=y)
    X_train, y_train = X[train_idx], y[train_idx]
    X_test, y_test = X[test_idx], y[test_idx]

    lr = make_pipeline(StandardScaler(), LogisticRegression(max_iter=500, random_state=seed))
    rf = RandomForestClassifier(n_estimators=120, max_depth=6, random_state=seed)
    lr.fit(X_train, y_train)
    rf.fit(X_train, y_train)

    lr_f1 = float(f1_score(y_test, lr.predict(X_test), zero_division=0))
    rf_f1 = float(f1_score(y_test, rf.predict(X_test), zero_division=0))
    best_name, best_model = ("random_forest", rf) if rf_f1 > lr_f1 else ("logistic_regression", lr)

    preds = best_model.predict(X_test)
    meta = {
        "model_version": version_tag,
        "algorithm": best_name,
        "feature_names": FEATURE_NAMES,
        "train_size": int(len(train_idx)),
        "test_size": int(len(test_idx)),
        "extra_feedback_rows": len(extra_rows or []),
        "dataset_note": (
            "Static lexical URL + message-text features only (no live page visits). "
            "Mirrors the non-network feature subset of UCI Phishing Websites / PhishTank heuristics. "
            "Ready to retrain on organizer or UCI static CSV."
        ),
        "held_out_precision": round(float(precision_score(y_test, preds, zero_division=0)), 4),
        "held_out_recall": round(float(recall_score(y_test, preds, zero_division=0)), 4),
        "held_out_f1": round(float(f1_score(y_test, preds, zero_division=0)), 4),
        "seed": seed,
    }
    joblib.dump(best_model, MODEL_PATH)
    META_PATH.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    SPLIT_PATH.write_text(
        json.dumps(
            {
                "seed": seed,
                "train": [rows[i] for i in train_idx],
                "test": [rows[i] for i in test_idx],
            },
            indent=2,
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )
    return meta


def ensure_model_loaded() -> tuple[Any, dict[str, Any]]:
    if not MODEL_PATH.exists() or not META_PATH.exists():
        meta = train_and_save_model()
        return joblib.load(MODEL_PATH), meta
    return joblib.load(MODEL_PATH), json.loads(META_PATH.read_text(encoding="utf-8"))


def score_with_ml(urls: list[str], message_text: str = "") -> dict[str, Any]:
    """Score URLs + message text using the saved static-feature ML model (never visits live links)."""
    model, meta = ensure_model_loaded()
    candidates = urls if urls else [""]
    best_prob = 0.0
    best_feat: dict[str, float] = extract_static_features("", message_text)
    best_url = ""

    for u in candidates:
        feat = extract_static_features(u, message_text)
        vec = np.array([[feat[k] for k in FEATURE_NAMES]], dtype=float)
        prob = float(model.predict_proba(vec)[0][1])
        if prob >= best_prob:
            best_prob = prob
            best_feat = feat
            best_url = u

    score = round(best_prob * 100.0, 1)
    sev = "high" if score >= 70.0 else ("medium" if score >= 40.0 else "low")
    reasons_en, reasons_hi = _explain_features(best_feat)
    return {
        "score": score,
        "severity": sev,
        "top_url": best_url,
        "features": best_feat,
        "reasons_en": reasons_en,
        "reasons_hi": reasons_hi,
        "model_version": meta.get("model_version", "v1"),
        "algorithm": meta.get("algorithm", "logistic_regression"),
    }
