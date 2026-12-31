from __future__ import annotations

import email
import io
import json
import re
from email import policy
from email.message import EmailMessage
from pathlib import Path
from typing import Any, Optional

from PIL import Image

from app.services.email_analyzer import analyze_email_signals

DATA_DIR = Path(__file__).resolve().parents[2] / "data" / "fz1"
SHORTENER_MAP_PATH = DATA_DIR / "shortener_fixtures.json"

DEFAULT_SHORTENER_FIXTURES: dict[str, str] = {
    "https://bit.ly/fz1-kyc-trap": "http://sbi-kyc-update.xyz/login?verify=pan",
    "https://tinyurl.com/fz1-sso-fake": "http://microsoft-sso-login.cfd/reauth?src=qr",
    "https://rb.gy/fz1-hi-kyc": "http://sbi-alert-verify.buzz/kyc-login?lang=hi",
    "https://cutt.ly/fz1-mr-bill": "http://electricity-bill-urgent.sbs/pay-now?lang=mr",
    "https://bit.ly/fz1-safe-rbi": "https://www.rbi.org.in/commonman/English/Scripts/RBIKehtaHai.aspx",
}

_URL_RE = re.compile(r"https?://[^\s<>'\"()\[\]]+", re.I)

SANDBOX_FIXTURE_HTML: dict[str, str] = {
    "en_quish_sbi": """<!doctype html><html><head><meta charset="utf-8"><style>
body{font-family:sans-serif;background:#f8fafc;color:#0f172a;padding:24px}
.box{max-width:420px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:20px}
.warn{background:#fef2f2;color:#991b1b;padding:8px 12px;border-radius:8px;font-size:12px;margin-bottom:14px}
.btn{display:block;width:100%;padding:10px;background:#1d4ed8;color:#fff;text-align:center;border-radius:8px;margin-top:12px}
input{width:100%;padding:8px;margin-top:6px;border:1px solid #cbd5e1;border-radius:6px;box-sizing:border-box}
</style></head><body><div class="box">
<div class="warn">INERT SANDBOX FIXTURE — scripts & forms disabled. Not a real bank page.</div>
<h2>Verify Account KYC (Simulated Lure)</h2>
<p>Dear Customer, enter credentials below to avoid account suspension.</p>
<label>Customer ID</label><input disabled placeholder="disabled in sandbox" />
<label>OTP</label><input disabled placeholder="disabled in sandbox" />
<div class="btn">Submit (Disabled)</div>
</div></body></html>""",
    "hi_quish_kyc": """<!doctype html><html><head><meta charset="utf-8"><style>
body{font-family:sans-serif;background:#fff7ed;color:#1c1917;padding:24px}
.box{max-width:420px;margin:0 auto;background:#fff;border:1px solid #fed7aa;border-radius:12px;padding:20px}
.warn{background:#fef2f2;color:#991b1b;padding:8px 12px;border-radius:8px;font-size:12px;margin-bottom:14px}
input{width:100%;padding:8px;margin-top:6px;border:1px solid #cbd5e1;border-radius:6px;box-sizing:border-box}
</style></head><body><div class="box">
<div class="warn">सुरक्षित सैंडबॉक्स नमूना — स्क्रिप्ट और फ़ॉर्म निष्क्रिय हैं।</div>
<h2>बैंक KYC सत्यापन (सिंथेटिक उदाहरण)</h2>
<p>खाता बंद होने से बचाने के लिए नीचे OTP दर्ज करें।</p>
<input disabled placeholder="सैंडबॉक्स में निष्क्रिय" />
</div></body></html>""",
    "mr_quish_bill": """<!doctype html><html><head><meta charset="utf-8"><style>
body{font-family:sans-serif;background:#fdf2f8;color:#1c1020;padding:24px}
.box{max-width:420px;margin:0 auto;background:#fff;border:1px solid #fbcfe8;border-radius:12px;padding:20px}
.warn{background:#fef2f2;color:#991b1b;padding:8px 12px;border-radius:8px;font-size:12px;margin-bottom:14px}
input{width:100%;padding:8px;margin-top:6px;border:1px solid #cbd5e1;border-radius:6px;box-sizing:border-box}
</style></head><body><div class="box">
<div class="warn">सुरक्षित सँडबॉक्स नमुना — स्क्रिप्ट व फॉर्म बंद आहेत.</div>
<h2>वीज बिल तातडीने भरा (सिंथेटिक उदाहरण)</h2>
<p>आज रात्री वीज खंडित होऊ नये म्हणून त्वरित पडताळणी करा.</p>
<input disabled placeholder="सँडबॉक्समध्ये बंद" />
</div></body></html>""",
}


def load_shortener_fixtures() -> dict[str, str]:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not SHORTENER_MAP_PATH.exists():
        SHORTENER_MAP_PATH.write_text(json.dumps(DEFAULT_SHORTENER_FIXTURES, indent=2), encoding="utf-8")
        return dict(DEFAULT_SHORTENER_FIXTURES)
    return json.loads(SHORTENER_MAP_PATH.read_text(encoding="utf-8"))


def resolve_short_link_local(url: str) -> tuple[str, bool]:
    """Resolve short links STRICTLY via local fixture map — NEVER visits live URLs."""
    mapping = load_shortener_fixtures()
    cleaned = url.strip()
    if cleaned in mapping:
        return mapping[cleaned], True
    return cleaned, False


def decode_qr_from_bytes(image_bytes: bytes) -> list[str]:
    """Decode QR code payloads on the server using zxing-cpp without opening any destination."""
    if not image_bytes:
        return []
    try:
        import zxingcpp

        img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        results = zxingcpp.read_barcodes(img)
        return [r.text.strip() for r in results if getattr(r, "text", "").strip()]
    except Exception:
        return []


def _make_qr_png(payload: str) -> bytes:
    import qrcode

    img = qrcode.make(payload)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def extract_eml_signals(raw_eml_bytes: bytes) -> dict[str, Any]:
    """
    Parse an uploaded .eml file using stdlib email:
    - headers (From, Reply-To, Authentication-Results, Subject)
    - plain-text & HTML URLs
    - inline MIME images (cid:) and image attachments
    - server-side QR decoding on every extracted image
    - local-fixture short-link resolution (NEVER fetches live URLs)
    """
    msg = email.message_from_bytes(raw_eml_bytes, policy=policy.default)
    subject = str(msg.get("Subject", "") or "")
    from_hdr = str(msg.get("From", "") or "")
    reply_to = str(msg.get("Reply-To", "") or "") or None
    auth_res = str(msg.get("Authentication-Results", "") or "") or None

    body_texts: list[str] = []
    attachment_names: list[str] = []
    inline_images = 0
    attached_images = 0
    decoded_qr_urls: list[str] = []

    for part in msg.walk():
        ctype = part.get_content_type()
        disp = (part.get_content_disposition() or "").lower()
        fname = part.get_filename()
        if fname:
            attachment_names.append(fname)

        if ctype in {"text/plain", "text/html"} and disp != "attachment":
            try:
                content = part.get_content()
                if isinstance(content, str):
                    body_texts.append(content)
            except Exception:
                pass
        elif ctype.startswith("image/"):
            is_inline = bool(part.get("Content-ID")) or disp == "inline"
            if is_inline:
                inline_images += 1
            else:
                attached_images += 1
            try:
                img_bytes = part.get_payload(decode=True) or b""
                decoded_qr_urls.extend(decode_qr_from_bytes(img_bytes))
            except Exception:
                pass

    combined_text = "\n".join(body_texts)
    plain_urls = sorted(set(u.rstrip(".,;)") for u in _URL_RE.findall(combined_text)))
    qr_urls = sorted(set(decoded_qr_urls))

    resolved: list[dict[str, Any]] = []
    for u in sorted(set(plain_urls + qr_urls)):
        dest, matched_fixture = resolve_short_link_local(u)
        resolved.append(
            {
                "original": u,
                "resolved": dest,
                "from_qr": u in qr_urls,
                "resolved_via_local_fixture": matched_fixture,
            }
        )

    header_sig = analyze_email_signals(
        from_header=from_hdr,
        reply_to_header=reply_to,
        auth_results_header=auth_res,
        attachment_names=attachment_names,
    )
    return {
        "subject": subject,
        "from_header": from_hdr,
        "body_text": re.sub(r"<[^>]+>", " ", combined_text)[:1600],
        "extracted_urls": plain_urls,
        "decoded_qr_urls": qr_urls,
        "resolved_destinations": resolved,
        "inline_image_count": inline_images,
        "attachment_image_count": attached_images,
        "email_header_signals": header_sig.to_dict(),
        "header_reasons_en": header_sig.reasons_en,
        "header_reasons_hi": header_sig.reasons_hi,
    }


def extract_plain_message_signals(text: str, qr_image_bytes: Optional[bytes] = None) -> dict[str, Any]:
    plain_urls = sorted(set(u.rstrip(".,;)") for u in _URL_RE.findall(text or "")))
    qr_urls = sorted(set(decode_qr_from_bytes(qr_image_bytes))) if qr_image_bytes else []
    resolved = []
    for u in sorted(set(plain_urls + qr_urls)):
        dest, matched_fixture = resolve_short_link_local(u)
        resolved.append(
            {
                "original": u,
                "resolved": dest,
                "from_qr": u in qr_urls,
                "resolved_via_local_fixture": matched_fixture,
            }
        )
    return {
        "subject": "Pasted message",
        "from_header": "",
        "body_text": (text or "")[:1600],
        "extracted_urls": plain_urls,
        "decoded_qr_urls": qr_urls,
        "resolved_destinations": resolved,
        "inline_image_count": 0,
        "attachment_image_count": 1 if qr_image_bytes else 0,
        "email_header_signals": {},
        "header_reasons_en": [],
        "header_reasons_hi": [],
    }


def build_inert_eml_fixtures() -> list[dict[str, Any]]:
    """Return prepared inert .eml quishing & benign fixtures (English, Hindi, Marathi)."""
    specs = [
        {
            "id": "en_quish_sbi",
            "title": "English — Fake Bank KYC Quishing Email (inline QR)",
            "user_key": "usr_aarav",
            "language": "en",
            "sender": "SBI Alert <alerts@sbi-security-desk.xyz>",
            "reply_to": "helpdesk@verify-mail.top",
            "auth": "spf=fail; dkim=fail; dmarc=fail",
            "subject": "URGENT: Verify your KYC using the attached QR code",
            "body": "Dear Customer, your account will be suspended tonight. Scan the embedded QR code immediately to verify OTP.",
            "qr_url": "https://bit.ly/fz1-kyc-trap",
            "sandbox_id": "en_quish_sbi",
            "label_is_phishing": True,
        },
        {
            "id": "hi_quish_kyc",
            "title": "Hindi — नकली KYC अपडेट (QR ईमेल)",
            "user_key": "usr_priya",
            "language": "hi",
            "sender": "Bank Notice <notice@bank-kyc-update.buzz>",
            "reply_to": "refund@support-alert.top",
            "auth": "spf=fail; dkim=none; dmarc=fail",
            "subject": "तुरंत सूचना: खाता बंद होने से बचाएं",
            "body": "आपका बैंक खाता आज बंद हो जाएगा। कृपया नीचे दिए गए QR कोड को स्कैन करके केवाईसी और ओटीपी सत्यापित करें।",
            "qr_url": "https://rb.gy/fz1-hi-kyc",
            "sandbox_id": "hi_quish_kyc",
            "label_is_phishing": True,
        },
        {
            "id": "mr_quish_bill",
            "title": "Marathi — वीज बिल तातडीची सूचना (QR ईमेल)",
            "user_key": "usr_rohan",
            "language": "mr",
            "sender": "Bill Desk <billing@electricity-bill-urgent.sbs>",
            "reply_to": "desk@pay-notice.xyz",
            "auth": "spf=softfail; dkim=fail; dmarc=none",
            "subject": "तातडीने: आज रात्री वीज खंडित होईल",
            "body": "तुमचे वीज बिल प्रलंबित आहे. खाते ब्लॉक होऊ नये म्हणून तातडीने QR स्कॅन करा आणि पडताळणी पूर्ण करा.",
            "qr_url": "https://cutt.ly/fz1-mr-bill",
            "sandbox_id": "mr_quish_bill",
            "label_is_phishing": True,
        },
        {
            "id": "en_benign_rbi",
            "title": "English — Legitimate RBI Awareness Newsletter",
            "user_key": "usr_meera",
            "language": "en",
            "sender": "RBI Awareness <info@rbi.org.in>",
            "reply_to": "info@rbi.org.in",
            "auth": "spf=pass; dkim=pass; dmarc=pass",
            "subject": "Monthly consumer safety bulletin",
            "body": "Read our latest digital payment awareness bulletin at https://www.rbi.org.in/commonman/English/Scripts/RBIKehtaHai.aspx",
            "qr_url": "https://bit.ly/fz1-safe-rbi",
            "sandbox_id": None,
            "label_is_phishing": False,
        },
    ]

    out: list[dict[str, Any]] = []
    for sp in specs:
        msg = EmailMessage()
        msg["Subject"] = sp["subject"]
        msg["From"] = sp["sender"]
        msg["Reply-To"] = sp["reply_to"]
        msg["Authentication-Results"] = sp["auth"]
        msg.set_content(sp["body"])
        if sp["qr_url"]:
            png = _make_qr_png(sp["qr_url"])
            msg.add_attachment(png, maintype="image", subtype="png", filename=f"{sp['id']}_qr.png", cid=f"<{sp['id']}>")
        out.append({**sp, "eml_bytes": msg.as_bytes()})
    return out
