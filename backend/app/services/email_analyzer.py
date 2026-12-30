from __future__ import annotations

import re
from dataclasses import dataclass, field
from email.utils import parseaddr
from typing import Optional

RISKY_ATTACHMENT_EXTS = {
    ".apk", ".exe", ".msi", ".bat", ".cmd", ".ps1", ".scr", ".vbs", ".js",
    ".jse", ".hta", ".iso", ".img", ".jar", ".lnk", ".xlsm", ".docm", ".html",
    ".htm", ".zip", ".rar", ".7z",
}

_DOUBLE_EXT_RE = re.compile(r"\.(pdf|docx?|xlsx?|png|jpe?g|txt)\.(exe|apk|bat|cmd|scr|js|vbs|html?|zip)$", re.I)


@dataclass
class EmailHeaderSignals:
    sender_display: str
    sender_email: str
    sender_domain: str
    reply_to_email: Optional[str] = None
    reply_to_domain: Optional[str] = None
    reply_to_mismatch: bool = False
    spf: str = "unknown"    # pass | fail | softfail | neutral | none | unknown
    dkim: str = "unknown"   # pass | fail | none | unknown
    dmarc: str = "unknown"  # pass | fail | none | unknown
    attachment_names: list[str] = field(default_factory=list)
    risky_attachments: list[str] = field(default_factory=list)
    email_score: int = 0
    reasons_en: list[str] = field(default_factory=list)
    reasons_hi: list[str] = field(default_factory=list)

    def to_dict(self) -> dict:
        return {
            "sender_email": self.sender_email,
            "sender_domain": self.sender_domain,
            "reply_to_email": self.reply_to_email,
            "reply_to_domain": self.reply_to_domain,
            "reply_to_mismatch": self.reply_to_mismatch,
            "spf": self.spf,
            "dkim": self.dkim,
            "dmarc": self.dmarc,
            "attachment_names": self.attachment_names,
            "risky_attachments": self.risky_attachments,
            "email_score": self.email_score,
        }


def _extract_domain(addr: str) -> str:
    if "@" not in addr:
        return ""
    return addr.rsplit("@", 1)[1].strip().lower().rstrip(">")


def _parse_auth_result(auth_header: str, key: str) -> str:
    if not auth_header:
        return "unknown"
    match = re.search(rf"(?i)\b{key}\s*=\s*(pass|fail|softfail|hardfail|temperror|permerror|neutral|none|bestguesspass)\b", auth_header)
    if not match:
        return "unknown"
    val = match.group(1).lower()
    if val in {"hardfail"}:
        return "fail"
    return val


def _is_risky_attachment(filename: str) -> bool:
    name = filename.strip().lower()
    if not name:
        return False
    if _DOUBLE_EXT_RE.search(name):
        return True
    for ext in RISKY_ATTACHMENT_EXTS:
        if name.endswith(ext):
            return True
    return False


def analyze_email_signals(
    from_header: str,
    reply_to_header: Optional[str] = None,
    auth_results_header: Optional[str] = None,
    attachment_names: Optional[list[str]] = None,
) -> EmailHeaderSignals:
    """Analyze email headers & attachment filenames WITHOUT ever opening attachments."""
    display, sender_email = parseaddr(from_header or "")
    sender_email = sender_email.strip().lower()
    sender_domain = _extract_domain(sender_email)

    reply_to_email: Optional[str] = None
    reply_to_domain: Optional[str] = None
    mismatch = False
    if reply_to_header and reply_to_header.strip():
        _, parsed_rt = parseaddr(reply_to_header)
        reply_to_email = parsed_rt.strip().lower() or None
        reply_to_domain = _extract_domain(reply_to_email or "") or None
        if sender_domain and reply_to_domain and reply_to_domain != sender_domain:
            mismatch = True

    spf = _parse_auth_result(auth_results_header or "", "spf")
    dkim = _parse_auth_result(auth_results_header or "", "dkim")
    dmarc = _parse_auth_result(auth_results_header or "", "dmarc")

    names = [n.strip()[:120] for n in (attachment_names or []) if n and n.strip()][:15]
    risky = [n for n in names if _is_risky_attachment(n)]

    score = 0
    reasons_en: list[str] = []
    reasons_hi: list[str] = []

    if mismatch:
        score += 30
        reasons_en.append(
            f"Reply-To domain ({reply_to_domain}) does not match sender domain ({sender_domain})."
        )
        reasons_hi.append(
            f"Reply-To डोमेन ({reply_to_domain}) प्रेषक के डोमेन ({sender_domain}) से मेल नहीं खाता।"
        )

    if spf in {"fail", "softfail"}:
        score += 22 if spf == "fail" else 12
        reasons_en.append(f"SPF email authentication check failed ({spf}).")
        reasons_hi.append(f"SPF ईमेल प्रमाणीकरण विफल रहा ({spf})।")

    if dkim == "fail":
        score += 22
        reasons_en.append("DKIM cryptographic signature check failed.")
        reasons_hi.append("DKIM डिजिटल हस्ताक्षर जाँच विफल रही।")

    if dmarc == "fail":
        score += 25
        reasons_en.append("DMARC sender policy check failed — possible spoofing.")
        reasons_hi.append("DMARC जाँच विफल रही — यह नकली प्रेषक हो सकता है।")

    if risky:
        score += min(40, 25 + 8 * (len(risky) - 1))
        reasons_en.append(
            f"Contains potentially dangerous attachment filename(s) (NOT opened): {', '.join(risky[:3])}."
        )
        reasons_hi.append(
            f"संदिग्ध अटैचमेंट फ़ाइल नाम मिला (खोला नहीं गया): {', '.join(risky[:3])}।"
        )

    # Display name spoofing: e.g. "SBI Bank Alert <random@gmail.com>"
    lower_disp = (display or "").lower()
    if any(b in lower_disp for b in ("sbi", "hdfc", "icici", "axis", "rbi", "npci", "paytm", "income tax", "uidai")):
        if sender_domain in {"gmail.com", "yahoo.com", "outlook.com", "hotmail.com"}:
            score += 28
            reasons_en.append(
                f"Display name mentions a bank/official body but email uses a free webmail address ({sender_domain})."
            )
            reasons_hi.append(
                f"नाम में बैंक/सरकारी संस्था है, पर ईमेल मुफ़्त वेबमेल पते ({sender_domain}) से आया है।"
            )

    return EmailHeaderSignals(
        sender_display=display,
        sender_email=sender_email,
        sender_domain=sender_domain,
        reply_to_email=reply_to_email,
        reply_to_domain=reply_to_domain,
        reply_to_mismatch=mismatch,
        spf=spf,
        dkim=dkim,
        dmarc=dmarc,
        attachment_names=names,
        risky_attachments=risky,
        email_score=min(100, score),
        reasons_en=reasons_en,
        reasons_hi=reasons_hi,
    )
