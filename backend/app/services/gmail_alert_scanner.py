from __future__ import annotations

import base64
import io
import ipaddress
import re
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from email.utils import getaddresses, parseaddr, parsedate_to_datetime
from html.parser import HTMLParser
from typing import Optional
from urllib.parse import urlparse

import qrcode
import zxingcpp
from PIL import Image

from app.core.crypto import sha256_hex
from app.services.email_analyzer import analyze_email_signals
from app.services.extractor import extract_entities
from app.services.link_inspector import (
    KNOWN_BRANDS,
    SHORTENER_DOMAINS,
    SUSPICIOUS_TLDS,
    SUSPICIOUS_URL_KEYWORDS,
    _normalize_domain,
    detect_lookalike,
)

# Spec §6 exact thresholds for Gmail Fraud Alerts
def score_to_gmail_alert_level(score: int) -> str:
    if score >= 70:
        return "high"
    if score >= 40:
        return "medium"
    return "low"


# English, Hindi, and Marathi urgency / threat cues
URGENCY_PATTERNS: list[tuple[str, str]] = [
    ("urgent", "en"), ("immediately", "en"), ("within 24 hours", "en"),
    ("within 2 hours", "en"), ("last warning", "en"), ("final notice", "en"),
    ("suspended", "en"), ("will be blocked", "en"), ("account blocked", "en"),
    ("deactivated", "en"), ("disconnect", "en"), ("disconnected tonight", "en"),
    ("legal action", "en"), ("arrest", "en"), ("freeze", "en"),
    # Hindi (Devanagari + transliterated)
    ("तुरंत", "hi"), ("अभी", "hi"), ("अंतिम चेतावनी", "hi"), ("ब्लॉक", "hi"),
    ("बंद हो जाएगा", "hi"), ("बंद कर दिया", "hi"), ("निलंबित", "hi"),
    ("कार्रवाई", "hi"), ("बिजली काट", "hi"), ("24 घंटे", "hi"),
    ("आखिरी मौका", "hi"), ("खाता बंद", "hi"),
    # Marathi (Devanagari)
    ("तातडीने", "mr"), ("त्वरित", "mr"), ("शेवटची सूचना", "mr"),
    ("बंद होईल", "mr"), ("खंडित होईल", "mr"), ("वीज कनेक्शन", "mr"),
    ("खाते बंद", "mr"), ("अंतिम नोटीस", "mr"), ("दंड", "mr"),
    ("२४ तासात", "mr"), ("आज रात्री", "mr"),
]

# English, Hindi, and Marathi sensitive request cues (OTP / password / KYC / payment)
CREDENTIAL_PATTERNS: list[tuple[str, str]] = [
    ("otp", "en"), ("password", "en"), ("pin", "en"), ("cvv", "en"),
    ("kyc", "en"), ("verify your account", "en"), ("update pan", "en"),
    ("login now", "en"), ("pay fee", "en"), ("customs fee", "en"),
    ("pay now", "en"), ("upi", "en"), ("bank details", "en"),
    ("reset password", "en"), ("confirm payment", "en"), ("scan qr", "en"),
    # Hindi
    ("ओटीपी", "hi"), ("पासवर्ड", "hi"), ("पिन", "hi"), ("केवाईसी", "hi"),
    ("सत्यापित", "hi"), ("अपडेट करें", "hi"), ("भुगतान करें", "hi"),
    ("पैन कार्ड", "hi"), ("बैंक विवरण", "hi"), ("क्यूआर", "hi"),
    ("रुपये भेजें", "hi"),
    # Marathi
    ("ओटीपी", "mr"), ("पासवर्ड", "mr"), ("केवायसी", "mr"), ("पडताळणी", "mr"),
    ("बिल भरा", "mr"), ("भरणा करा", "mr"), ("पैसे भरा", "mr"),
    ("अद्ययावत करा", "mr"), ("लॉगिन करा", "mr"), ("स्कॅन करा", "mr"),
]

# Extra brand spoofing check (sender display name vs sender domain)
EXTRA_BRAND_KEYWORDS = {
    "sbi", "hdfc", "icici", "axis", "kotak", "pnb", "bob", "rbi", "npci",
    "paytm", "phonepe", "gpay", "google pay", "amazon", "flipkart", "fedex",
    "dhl", "india post", "indiapost", "mahavitran", "msedcl", "bescom",
    "income tax", "uidai", "aadhaar", "epfo", "irctc", "electricity",
}

_URL_IN_TEXT_RE = re.compile(r"https?://[^\s<>'\"\)\]]+", re.I)
_DOMAIN_LIKE_RE = re.compile(r"\b(?:[a-z0-9-]+\.)+[a-z]{2,}\b", re.I)
_UPI_URI_RE = re.compile(r"upi://pay\?[^\s<>'\"]+", re.I)


class _HtmlLinkParser(HTMLParser):
    """Extract <a href> links alongside their visible text and strip HTML tags safely."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.links: list[tuple[str, str]] = []  # (href, visible_text)
        self.text_parts: list[str] = []
        self._in_a = False
        self._in_ignored = False
        self._current_href = ""
        self._current_text: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, Optional[str]]]) -> None:
        t = tag.lower()
        if t in {"script", "style"}:
            self._in_ignored = True
            return
        if t == "a":
            href = ""
            for k, v in attrs:
                if k.lower() == "href" and v:
                    href = v.strip()
                    break
            if href:
                self._in_a = True
                self._current_href = href
                self._current_text = []

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t in {"script", "style"}:
            self._in_ignored = False
            return
        if t == "a" and self._in_a:
            visible = " ".join("".join(self._current_text).split())[:200]
            self.links.append((self._current_href, visible))
            self._in_a = False
            self._current_href = ""
            self._current_text = []

    def handle_data(self, data: str) -> None:
        if self._in_ignored:
            return
        self.text_parts.append(data)
        if self._in_a:
            self._current_text.append(data)


def parse_html_content(html_text: str) -> tuple[str, list[tuple[str, str]]]:
    """Return (visible_plain_text, [(href, visible_text), ...]) without executing anything."""
    if not html_text:
        return "", []
    parser = _HtmlLinkParser()
    try:
        parser.feed(html_text)
    except Exception:
        return "", []
    plain = " ".join(" ".join(parser.text_parts).split())[:20000]
    return plain, parser.links[:40]


def decode_qr_from_image_bytes(raw_bytes: bytes, label: str = "image") -> tuple[list[str], Optional[str]]:
    """Decode QR payloads strictly in memory via Pillow + zxing-cpp. Never opens destinations."""
    try:
        img = Image.open(io.BytesIO(raw_bytes))
        img.load()
        if img.mode not in ("RGB", "L"):
            img = img.convert("RGB")
        results = zxingcpp.read_barcodes(img)
        payloads: list[str] = []
        for r in results:
            fmt = str(getattr(r, "format", "")).lower()
            text = (getattr(r, "text", "") or "").strip()
            if not text:
                continue
            if "qr" in fmt or not fmt or "aztec" in fmt or "datamatrix" in fmt:
                payloads.append(text[:500])
        return list(dict.fromkeys(payloads)), None
    except Exception:
        return [], f"Could not check: {label} (unreadable image or unsupported format)"


def _parse_recipient_list(header_value: str) -> list[str]:
    if not header_value:
        return []
    out: list[str] = []
    for name, addr in getaddresses([header_value]):
        addr = addr.strip()
        if not addr:
            continue
        out.append(f"{name.strip()} <{addr}>" if name.strip() else addr)
    return out[:20]


def _parse_received_at(date_header: str, internal_date_ms: Optional[str | int]) -> Optional[datetime]:
    if internal_date_ms:
        try:
            return datetime.fromtimestamp(int(internal_date_ms) / 1000.0, tz=timezone.utc)
        except Exception:
            pass
    if date_header:
        try:
            dt = parsedate_to_datetime(date_header)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return dt.astimezone(timezone.utc)
        except Exception:
            pass
    return None


def _registrable_domain(host: str) -> str:
    d = _normalize_domain(host)
    parts = d.split(".")
    if len(parts) < 2:
        return d
    if len(parts) >= 3 and parts[-2] in {"co", "gov", "org", "net", "ac", "nic"} and len(parts[-1]) == 2:
        return ".".join(parts[-3:])
    return ".".join(parts[-2:])


def _inspect_url_offline(url: str) -> tuple[int, list[str], list[str], bool]:
    """Pure offline URL heuristic inspection — ZERO network, DNS, or HTTP calls."""
    score = 0
    en: list[str] = []
    hi: list[str] = []
    suspicious = False

    cleaned = url.strip()
    if cleaned.lower().startswith("upi://pay"):
        score += 30
        suspicious = True
        en.append("Contains a direct UPI payment link asking you to pay.")
        hi.append("इसमें सीधा UPI भुगतान लिंक है जो पैसे भेजने को कह रहा है।")
        return score, en, hi, suspicious

    parsed = urlparse(cleaned if "://" in cleaned else f"http://{cleaned}")
    host = _normalize_domain(parsed.hostname or "")
    if not host:
        return 0, [], [], False

    if parsed.scheme.lower() == "http":
        score += 8
        en.append(f"Link uses unencrypted HTTP ({host}).")
        hi.append(f"लिंक सुरक्षित HTTPS के बजाय HTTP का उपयोग करता है ({host})।")

    # Raw IP address
    try:
        ipaddress.ip_address(host)
        score += 35
        suspicious = True
        en.append("Link uses a raw IP address instead of a real company website name.")
        hi.append("लिंक में असली वेबसाइट नाम के बजाय सीधे IP पता दिया है।")
    except ValueError:
        pass

    # Punycode
    if "xn--" in host:
        score += 30
        suspicious = True
        en.append("Domain uses hidden punycode characters that imitate trusted brands.")
        hi.append("डोमेन में छिपे हुए अक्षर (punycode) हैं जो असली वेबसाइट की नकल कर सकते हैं।")

    # Shortener
    if host in SHORTENER_DOMAINS:
        score += 25
        suspicious = True
        en.append(f"Uses a shortened link ({host}) that hides where it actually goes.")
        hi.append(f"इसमें छोटा लिंक ({host}) है जो असली वेबसाइट को छिपाता है।")

    # Suspicious TLD
    tld = host.rsplit(".", 1)[-1] if "." in host else ""
    if tld in SUSPICIOUS_TLDS:
        score += 18
        suspicious = True
        en.append(f"Uses a high-risk domain ending (.{tld}) often seen in phishing emails.")
        hi.append(f"इसमें जोखिम भरा डोमेन अंत (.{tld}) इस्तेमाल हुआ है।")

    # Lookalike / brand impersonation
    lookalike = detect_lookalike(host)
    if lookalike:
        score += 38
        suspicious = True
        en.append(f"Domain '{host}' looks like '{lookalike}' but is not an official website.")
        hi.append(f"डोमेन '{host}' असली '{lookalike}' जैसा दिखता है, पर आधिकारिक नहीं है।")

    # Reserved .example test domains containing phishing words (used cleanly in demo mode)
    lower_url = cleaned.lower()
    found_kw = sorted({kw for kw in SUSPICIOUS_URL_KEYWORDS if kw in lower_url})
    if found_kw:
        score += min(22, 8 * len(found_kw))
        suspicious = True
        en.append(f"Link address contains risky wording: {', '.join(found_kw[:4])}.")
        hi.append(f"लिंक के पते में संदिग्ध शब्द हैं: {', '.join(found_kw[:4])}।")

    return min(100, score), en, hi, suspicious


def _check_shown_vs_real_link(href: str, visible_text: str) -> Optional[tuple[str, str]]:
    """Flag <a href='evil.example'>sbi.co.in</a> where displayed text hides a different domain."""
    if not href or not visible_text:
        return None
    if not href.lower().startswith(("http://", "https://")):
        return None
    real_host = _normalize_domain(urlparse(href).hostname or "")
    if not real_host:
        return None
    real_reg = _registrable_domain(real_host)

    for m in _DOMAIN_LIKE_RE.findall(visible_text):
        shown_host = _normalize_domain(m)
        # Skip obvious sentence punctuation or non-domain strings like "Rs.500"
        if not any(ch.isalpha() for ch in shown_host.rsplit(".", 1)[-1]):
            continue
        if shown_host.startswith(("rs.", "mr.", "dr.", "no.", "st.")):
            continue
        shown_reg = _registrable_domain(shown_host)
        if shown_reg and shown_reg != real_reg:
            return (
                f"The link shows '{shown_host}', but actually points to '{real_host}'.",
                f"लिंक पर '{shown_host}' लिखा है, पर असल में यह '{real_host}' पर जाता है।",
            )
    return None


def _check_sender_display_vs_domain(sender_display: str, sender_email: str) -> Optional[tuple[str, str]]:
    if not sender_display or not sender_email or "@" not in sender_email:
        return None
    domain = _normalize_domain(sender_email.rsplit("@", 1)[1])
    low_disp = sender_display.lower()

    for brand in EXTRA_BRAND_KEYWORDS:
        if brand in low_disp:
            officials = KNOWN_BRANDS.get(brand.replace(" ", ""), set())
            if officials and any(domain == off or domain.endswith("." + off) for off in officials):
                return None
            if brand.replace(" ", "") not in domain.replace("-", ""):
                return (
                    f"Sender name says '{sender_display.strip()}', but the email comes from '{domain}'.",
                    f"भेजने वाले का नाम '{sender_display.strip()}' है, पर ईमेल '{domain}' से आया है।",
                )
    return None


def _normalize_url_for_hash(url: str) -> str:
    parsed = urlparse(url.strip())
    host = _normalize_domain(parsed.hostname or "")
    path = (parsed.path or "").rstrip("/")
    return f"{host}{path}".lower()


@dataclass
class GmailAlertScanResult:
    sender_display: str
    sender_email: str
    subject: str
    to_recipients: list[str]
    cc_recipients: list[str]
    received_at: Optional[datetime]
    risk_score: int
    risk_level: str  # low | medium | high
    scam_type: str
    suspicious_items: list[dict] = field(default_factory=list)
    reasons_en: list[str] = field(default_factory=list)
    reasons_hi: list[str] = field(default_factory=list)
    what_could_happen_en: str = ""
    what_could_happen_hi: str = ""
    recommended_actions_en: list[str] = field(default_factory=list)
    recommended_actions_hi: list[str] = field(default_factory=list)
    unreadable_parts: list[str] = field(default_factory=list)
    link_hashes: list[str] = field(default_factory=list)


def _impact_and_actions(level: str, scam_type: str, has_qr: bool) -> tuple[str, str, list[str], list[str]]:
    if level == "high":
        if has_qr or scam_type == "quishing":
            what_en = "Scanning this QR code could open a fake payment screen or phishing page that steals your money, UPI PIN, or banking login."
            what_hi = "यह QR कोड स्कैन करने पर नकली भुगतान पेज या फ़िशिंग साइट खुल सकती है जिससे पैसे, UPI PIN या बैंक लॉगिन चोरी हो सकते हैं।"
        else:
            what_en = "Clicking the link or replying could hand over your password, OTP, card details, or money directly to scammers."
            what_hi = "लिंक पर क्लिक करने या जवाब देने से आपका पासवर्ड, OTP, कार्ड विवरण या पैसे ठगों के हाथ जा सकते हैं।"
        act_en = [
            "Do not click any link or scan any QR code inside this email.",
            "Report it as phishing in Gmail and verify directly in your official bank or service app.",
            "Delete this email. If you already clicked or lost money, call 1930 or visit cybercrime.gov.in.",
        ]
        act_hi = [
            "इस ईमेल के किसी भी लिंक पर क्लिक न करें और QR कोड स्कैन न करें।",
            "इसे Gmail में फ़िशिंग के रूप में रिपोर्ट करें और सीधे आधिकारिक ऐप से जाँचें।",
            "ईमेल हटा दें। अगर पैसे कट गए हों तो तुरंत 1930 पर कॉल करें या cybercrime.gov.in पर शिकायत करें।",
        ]
        return what_en, what_hi, act_en, act_hi

    if level == "medium":
        return (
            "This email has warning signs that could lead to a fake login page, unwanted payment, or spam follow-ups.",
            "इस ईमेल में ऐसे संकेत हैं जो नकली लॉगिन पेज, अनचाहे भुगतान या ठगी के आगे के संदेशों की ओर ले जा सकते हैं।",
            [
                "Do not click links or scan QR codes until you confirm the sender separately.",
                "Check the request directly through the official website or helpline, not the contact details in this email.",
                "Delete it if you were not expecting it, or report it if it looks fake.",
            ],
            [
                "अलग से पुष्टि होने तक कोई लिंक न खोलें और QR कोड स्कैन न करें।",
                "ईमेल में दिए नंबर/लिंक के बजाय आधिकारिक वेबसाइट या हेल्पलाइन से जाँचें।",
                "अगर यह अपेक्षित नहीं है तो इसे हटा दें या संदिग्ध होने पर रिपोर्ट करें।",
            ],
        )

    return (
        "No strong fraud signs were found, though no automated check can guarantee an email is safe.",
        "कोई बड़ा ठगी संकेत नहीं मिला, लेकिन कोई भी स्वचालित जाँच ईमेल के पूरी तरह सुरक्षित होने की गारंटी नहीं देती।",
        [
            "Stay cautious with unexpected links, attachments, or OTP requests.",
            "Never share your password, PIN, or OTP over email.",
        ],
        [
            "अनजान लिंक, अटैचमेंट या OTP अनुरोध से हमेशा सावधान रहें।",
            "ईमेल पर कभी पासवर्ड, PIN या OTP साझा न करें।",
        ],
    )


def analyze_email_for_alert(
    *,
    from_header: str,
    reply_to_header: str = "",
    to_header: str = "",
    cc_header: str = "",
    auth_results_header: str = "",
    subject: str = "",
    body_text: str = "",
    body_html: str = "",
    date_header: str = "",
    internal_date_ms: Optional[str | int] = None,
    attachment_names: Optional[list[str]] = None,
    images: Optional[list[dict]] = None,
    unreadable_parts: Optional[list[str]] = None,
) -> GmailAlertScanResult:
    """Strictly offline email & QR fraud analyzer (zero network calls, zero AI calls)."""
    display_name, sender_email = parseaddr(from_header or "")
    sender_email = sender_email.strip().lower()
    to_list = _parse_recipient_list(to_header)
    cc_list = _parse_recipient_list(cc_header)
    received_at = _parse_received_at(date_header, internal_date_ms)

    header_signals = analyze_email_signals(
        from_header=from_header,
        reply_to_header=reply_to_header,
        auth_results_header=auth_results_header,
        attachment_names=attachment_names,
    )

    html_plain, html_links = parse_html_content(body_html)
    combined_body = "\n".join(p for p in [body_text, html_plain] if p).strip()
    full_text = f"{subject}\n{combined_body}"
    low_text = full_text.lower()

    score = header_signals.email_score
    reasons_en = list(header_signals.reasons_en)
    reasons_hi = list(header_signals.reasons_hi)
    unreadable = list(unreadable_parts or [])
    suspicious_items: list[dict] = []
    seen_item_vals: set[str] = set()
    link_hashes: set[str] = set()
    scam_type = "email_phishing"
    has_qr_link = False

    def _add_item(kind: str, val: str, shown_text: str = "") -> None:
        key = f"{kind}:{val}"
        if not val or key in seen_item_vals:
            return
        seen_item_vals.add(key)
        entry: dict = {"kind": kind, "value": val[:400]}
        if shown_text:
            entry["shown_text"] = shown_text[:160]
        suspicious_items.append(entry)
        if kind in {"link", "qr"} and (val.lower().startswith(("http://", "https://", "upi://"))):
            norm = _normalize_url_for_hash(val)
            if norm:
                link_hashes.add(sha256_hex(norm))

    # 1. Sender display name mismatch
    disp_mismatch = _check_sender_display_vs_domain(display_name, sender_email)
    if disp_mismatch:
        score += 24
        if disp_mismatch[0] not in reasons_en:
            reasons_en.append(disp_mismatch[0])
            reasons_hi.append(disp_mismatch[1])

    # 2. HTML <a href> links + visible-vs-real mismatch
    all_urls: list[tuple[str, str]] = []  # (url, shown_text)
    for href, visible in html_links:
        if href.lower().startswith(("http://", "https://", "upi://")):
            all_urls.append((href, visible))
            mismatch = _check_shown_vs_real_link(href, visible)
            if mismatch:
                score += 35
                reasons_en.append(mismatch[0])
                reasons_hi.append(mismatch[1])
                _add_item("link", href, visible)

    # 3. Plain-text URLs and UPI URIs
    entities = extract_entities(full_text)
    for u in entities.urls:
        all_urls.append((u, ""))
    for u in _URL_IN_TEXT_RE.findall(full_text):
        all_urls.append((u.rstrip(".,;:!"), ""))
    for u in _UPI_URI_RE.findall(full_text):
        all_urls.append((u, ""))

    dedup_urls: dict[str, str] = {}
    for url, shown in all_urls:
        if url not in dedup_urls or (shown and not dedup_urls[url]):
            dedup_urls[url] = shown

    for url, shown in list(dedup_urls.items())[:12]:
        u_score, u_en, u_hi, u_susp = _inspect_url_offline(url)
        if u_susp or u_score >= 18:
            score += min(45, u_score)
            reasons_en.extend(u_en)
            reasons_hi.extend(u_hi)
            _add_item("link", url, shown)

    # 4. QR code decoding inside inline images and image attachments (in memory only!)
    for img_entry in (images or []):
        raw = img_entry.get("data") or b""
        label = str(img_entry.get("label") or "image")
        payloads, err = decode_qr_from_image_bytes(raw, label=label)
        if err:
            unreadable.append(err)
            continue
        for payload in payloads:
            has_qr_link = True
            scam_type = "quishing"
            score += 32
            reasons_en.append(f"Contains a link or payment code hidden inside a QR image ({label}).")
            reasons_hi.append(f"एक QR छवि ({label}) के अंदर लिंक या भुगतान कोड छिपा है।")
            p_score, p_en, p_hi, _ = _inspect_url_offline(payload)
            score += min(45, p_score)
            reasons_en.extend(p_en)
            reasons_hi.extend(p_hi)
            _add_item("qr", payload, label)

    # 5. Risky attachment filenames (never opened)
    for risky in header_signals.risky_attachments:
        _add_item("attachment", risky)

    # 6. Urgency / threat language (English, Hindi, Marathi)
    urg_hits = [p for p, _ in URGENCY_PATTERNS if p in low_text]
    if urg_hits:
        score += min(28, 14 + 6 * (len(urg_hits) - 1))
        langs_hit = sorted({lg for p, lg in URGENCY_PATTERNS if p in urg_hits})
        lang_labels = ", ".join({"en": "English", "hi": "Hindi", "mr": "Marathi"}[l] for l in langs_hit)
        reasons_en.append(f"Uses urgent or threatening wording ({lang_labels}): {', '.join(urg_hits[:3])}.")
        reasons_hi.append(f"जल्दबाज़ी या डराने वाली भाषा का उपयोग ({lang_labels}): {', '.join(urg_hits[:3])}।")

    # 7. Credential / OTP / KYC / payment requests (English, Hindi, Marathi)
    cred_hits = [p for p, _ in CREDENTIAL_PATTERNS if p in low_text]
    if cred_hits:
        score += min(32, 16 + 6 * (len(cred_hits) - 1))
        langs_hit = sorted({lg for p, lg in CREDENTIAL_PATTERNS if p in cred_hits})
        lang_labels = ", ".join({"en": "English", "hi": "Hindi", "mr": "Marathi"}[l] for l in langs_hit)
        reasons_en.append(f"Asks for OTP, password, KYC, or payment ({lang_labels}): {', '.join(cred_hits[:3])}.")
        reasons_hi.append(f"OTP, पासवर्ड, KYC या भुगतान माँगा गया है ({lang_labels}): {', '.join(cred_hits[:3])}।")
        if scam_type == "email_phishing":
            scam_type = "credential_or_kyc_phishing"

    total_score = min(100, max(0, score))
    level = score_to_gmail_alert_level(total_score)
    if level == "low" and not reasons_en:
        scam_type = "low_signal"
        reasons_en.append("No suspicious link, QR code, or threatening wording found.")
        reasons_hi.append("कोई संदिग्ध लिंक, QR कोड या डराने वाली भाषा नहीं मिली।")
    if unreadable:
        reasons_en.append("Some parts could not be read automatically — review carefully before trusting.")
        reasons_hi.append("कुछ हिस्से अपने-आप नहीं पढ़े जा सके — भरोसा करने से पहले सावधानी से जाँचें।")

    reasons_en = list(dict.fromkeys(reasons_en))[:10]
    reasons_hi = list(dict.fromkeys(reasons_hi))[:10]
    what_en, what_hi, act_en, act_hi = _impact_and_actions(level, scam_type, has_qr_link)

    return GmailAlertScanResult(
        sender_display=display_name.strip()[:200],
        sender_email=sender_email[:255],
        subject=(subject or "(No subject)").strip()[:300],
        to_recipients=to_list,
        cc_recipients=cc_list,
        received_at=received_at,
        risk_score=total_score,
        risk_level=level,
        scam_type=scam_type,
        suspicious_items=suspicious_items[:12],
        reasons_en=reasons_en,
        reasons_hi=reasons_hi,
        what_could_happen_en=what_en,
        what_could_happen_hi=what_hi,
        recommended_actions_en=act_en,
        recommended_actions_hi=act_hi,
        unreadable_parts=unreadable[:8],
        link_hashes=sorted(link_hashes),
    )


def _generate_demo_qr_png(payload: str) -> bytes:
    """Create a real in-memory QR PNG for the demo quishing sample (decoded by zxingcpp)."""
    qr = qrcode.QRCode(version=2, box_size=6, border=2)
    qr.add_data(payload)
    qr.make(fit=True)
    img = qr.make_image(fill_color="black", back_color="white")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def build_demo_gmail_alerts() -> list[dict]:
    """Run the REAL offline scanner + QR decoder on clearly labelled .example demo emails."""
    now = datetime.now(timezone.utc)
    qr_target = "http://bit.ly/parcel-customs-demo.example"
    qr_png_bytes = _generate_demo_qr_png(qr_target)
    qr_thumb_b64 = base64.b64encode(qr_png_bytes).decode("ascii")

    samples = [
        {
            "id": "demo-safe-1",
            "from": "Project Team <team@college-club.example>",
            "to": "student@demo-user.example",
            "cc": "mentor@college-club.example",
            "auth_results": "spf=pass dkim=pass dmarc=pass",
            "subject": "Friday study group notes",
            "body_text": "Hi all, here are the notes from Friday's study session. We'll meet again next Tuesday at 4 PM in Room 204. No links or action needed.",
            "body_html": "",
            "images": [],
            "minutes_ago": 15,
            "label": "Safe email",
        },
        {
            "id": "demo-link-2",
            "from": "SBI Security Alert <alerts@notify-check.example>",
            "reply_to": "helpdesk@verify-collect.example",
            "to": "customer@demo-user.example",
            "cc": "support-copy@notify-check.example",
            "auth_results": "spf=fail dkim=fail dmarc=fail",
            "subject": "Urgent: Your account will be blocked within 24 hours",
            "body_text": "Final notice: update your KYC immediately or your bank account will be suspended. Verify OTP and password now.",
            "body_html": '<p>Final notice: <a href="http://sbi-kyc-verify.example/login">https://onlinesbi.sbi/kyc</a> to avoid block.</p>',
            "images": [],
            "minutes_ago": 42,
            "label": "Text-link phishing",
        },
        {
            "id": "demo-qr-3",
            "from": "India Post Parcel Desk <dispatch@parcel-fee.example>",
            "to": "receiver@demo-user.example",
            "cc": "",
            "auth_results": "spf=softfail dkim=none dmarc=none",
            "subject": "Action required: Scan QR to pay ₹49 customs fee",
            "body_text": "Your parcel is on hold. Scan the attached QR code immediately to pay fee and release delivery.",
            "body_html": "",
            "images": [{"label": "customs-qr.png", "data": qr_png_bytes}],
            "qr_preview_data_url": f"data:image/png;base64,{qr_thumb_b64}",
            "minutes_ago": 85,
            "label": "QR phishing (quishing)",
        },
        {
            "id": "demo-hindi-4",
            "from": "HDFC KYC Team <care@bank-alert.example>",
            "to": "user@demo-user.example",
            "cc": "",
            "auth_results": "spf=fail dkim=none dmarc=fail",
            "subject": "अंतिम चेतावनी: आपका खाता आज बंद हो जाएगा",
            "body_text": "तुरंत केवाईसी अपडेट करें और अपना ओटीपी व पासवर्ड सत्यापित करें। 24 घंटे में बैंक विवरण अपडेट न करने पर खाता ब्लॉक कर दिया जाएगा: http://hdfc-kyc-demo.example/update",
            "body_html": "",
            "images": [],
            "minutes_ago": 130,
            "label": "Hindi phishing",
        },
        {
            "id": "demo-marathi-5",
            "from": "Mahavitran Bill Alert <bills@power-notice.example>",
            "to": "resident@demo-user.example",
            "cc": "",
            "auth_results": "spf=fail dkim=none dmarc=none",
            "subject": "शेवटची सूचना: आज रात्री वीज कनेक्शन खंडित होईल",
            "body_text": "तातडीने बिल भरा अन्यथा २४ तासात वीज कनेक्शन बंद होईल. पैसे भरा व पडताळणी पूर्ण करा: http://bill-pay-notice.example/pay",
            "body_html": "",
            "images": [],
            "minutes_ago": 195,
            "label": "Marathi phishing",
        },
    ]

    results: list[dict] = []
    for s in samples:
        received = now - timedelta(minutes=s["minutes_ago"])
        res = analyze_email_for_alert(
            from_header=s["from"],
            reply_to_header=s.get("reply_to", ""),
            to_header=s["to"],
            cc_header=s.get("cc", ""),
            auth_results_header=s.get("auth_results", ""),
            subject=s["subject"],
            body_text=s["body_text"],
            body_html=s.get("body_html", ""),
            internal_date_ms=int(received.timestamp() * 1000),
            images=s["images"],
        )
        results.append(
            {
                "id": s["id"],
                "demo_label": s["label"],
                "is_demo": True,
                "sender_display": res.sender_display,
                "sender_email": res.sender_email,
                "subject": res.subject,
                "to_recipients": res.to_recipients,
                "cc_recipients": res.cc_recipients,
                "received_at": res.received_at.isoformat() if res.received_at else None,
                "risk_score": res.risk_score,
                "risk_level": res.risk_level,
                "scam_type": res.scam_type,
                "suspicious_items": res.suspicious_items,
                "reasons_en": res.reasons_en,
                "reasons_hi": res.reasons_hi,
                "what_could_happen_en": res.what_could_happen_en,
                "what_could_happen_hi": res.what_could_happen_hi,
                "recommended_actions_en": res.recommended_actions_en,
                "recommended_actions_hi": res.recommended_actions_hi,
                "unreadable_parts": res.unreadable_parts,
                "other_consenting_users_count": 0,
                "is_read": False,
                "user_feedback": None,
                "qr_preview_data_url": s.get("qr_preview_data_url"),
            }
        )
    return results
