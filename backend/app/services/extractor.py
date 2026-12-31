from __future__ import annotations

import re
from dataclasses import dataclass, field


# HTTP(S) URLs and bare known shorteners/domains
_URL_RE = re.compile(
    r"(?i)\b((?:https?://)?(?:www\.)?(?:[a-z0-9-]+\.)+(?:[a-z]{2,15})(?::\d{2,5})?(?:/[^\s<>\"')\]]*)?)"
)

# Indian mobile numbers (+91 / 0 / bare 10-digit starting 6-9) and toll-free/helpline style
_PHONE_RE = re.compile(r"(?<!\d)(?:\+?91[\s-]?|0)?([6-9]\d{4}[\s-]?\d{5})(?!\d)")

# UPI IDs: handle@psp (exclude common email domains)
_UPI_RE = re.compile(r"\b([a-zA-Z0-9._-]{2,64})@([a-zA-Z][a-zA-Z0-9]{1,30})\b")
_EMAIL_DOMAINS_IGNORE = {
    "gmail", "yahoo", "outlook", "hotmail", "icloud", "proton", "live", "rediffmail", "aol",
    "gov", "nic", "org", "edu", "example",
}

# INR amounts
_AMOUNT_RE = re.compile(
    r"(?i)(?:₹|rs\.?|inr|रुपये|रुपए)\s*([\d,]+(?:\.\d{1,2})?(?:\s*(?:k|lakh|lac|cr|crore|लाख|करोड़))?)"
)

_URGENCY_CUES = [
    # English
    "urgent", "immediately", "act now", "right now", "within 24 hours", "today only",
    "last warning", "final notice", "account blocked", "account suspended", "will be blocked",
    "will be suspended", "deactivated", "frozen", "electricity will be cut", "power disconnected",
    "arrest", "police", "digital arrest", "customs", "seized", "legal action", "court notice",
    "kyc expired", "kyc pending", "update kyc", "pan update", "sim blocked", "sim deactivated",
    # Hinglish & Hindi
    "turant", "abhi", "band ho jayega", "block ho jayega", "bijli kat", "giraftar",
    "तुरंत", "अभी", "बंद हो जाएगा", "ब्लॉक हो जाएगा", "बिजली कट", "अंतिम चेतावनी",
    "केवाईसी", "गिरफ्तार", "कानूनी कार्रवाई", "24 घंटे", "आज ही",
    # Marathi
    "तातडीने", "त्वरित", "शेवटची सूचना", "अंतिम नोटीस", "बंद होईल", "खंडित होईल",
    "वीज कनेक्शन", "खाते बंद", "दंड", "२४ तासात", "आज रात्री", "कारवाई होईल",
    "केवायसी", "अटक", "पोलिस", "बँक खाते बंद",
]

_REWARD_CUES = [
    "lottery", "jackpot", "winner", "won", "congratulations", "cashback", "refund",
    "reward", "bonus", "prize", "free gift", "part time job", "work from home",
    "daily income", "guaranteed return", "double your money", "scholarship", "investment tip",
    "loan approved", "instant loan", "zero interest",
    "इनाम", "लॉटरी", "जीत", "कैशबैक", "रिफंड", "बोनस", "मुफ्त", "नौकरी", "घर बैठे",
    "गारंटीड रिटर्न", "लोन मंजूर",
    # Marathi
    "बक्षीस", "विजेता", "जिंकले", "परतावा", "कॅशबॅक", "मोफत", "नोकरी",
    "घरबसल्या", "रोजची कमाई", "कर्ज मंजूर", "झटपट कर्ज", "शिष्यवृत्ती",
]

_CREDENTIAL_CUES = [
    "share otp", "send otp", "tell otp", "enter otp", "verify otp",
    "upi pin", "enter pin", "approve request", "collect request", "scan qr to receive",
    "click here", "download apk", "install app", "anydesk", "teamviewer", "rustdesk",
    "screen share", "cvv", "atm pin", "netbanking password", "credit card limit",
    "ओटीपी बताएं", "ओटीपी भेजें", "पिन डालें", "क्यूआर स्कैन", "लिंक पर क्लिक", "एपीके",
    # Marathi
    "ओटीपी सांगा", "ओटीपी पाठवा", "ओटीपी टाका", "पिन टाका", "क्यूआर स्कॅन",
    "लिंकवर क्लिक", "पडताळणी करा", "बिल भरा", "पैसे भरा", "अद्ययावत करा",
    "लॉगिन करा", "पासवर्ड", "स्कॅन करा", "भरणा करा",
]

_IMPERSONATION_CUES = [
    "sbi", "hdfc", "icici", "axis", "kotak", "pnb", "canara", "bob", "rbi", "npci",
    "paytm", "phonepe", "gpay", "google pay", "bhim", "uidai", "aadhaar", "income tax",
    "india post", "epfo", "irctc", "fedex", "dhl", "mumbai police", "cbi", "ed ",
    "customs officer", "trai", "jio", "airtel", "vi ",
    "महावितरण", "एमएसईडीसीएल", "महाराष्ट्र पोलीस", "साइबर", "भारतीय स्टेट बँक",
]

_NON_URL_SUFFIXES = {"in", "com", "org", "net", "gov", "nic", "edu", "co", "xyz", "top", "click", "info", "biz", "vip", "loan", "online", "site", "shop", "live", "app", "link", "ly", "me", "io", "cc", "tk", "ml", "ga", "cf", "support", "club", "buzz"}


@dataclass
class ExtractedEntities:
    urls: list[str] = field(default_factory=list)
    phone_numbers: list[str] = field(default_factory=list)
    upi_ids: list[str] = field(default_factory=list)
    amounts: list[str] = field(default_factory=list)
    urgency_phrases: list[str] = field(default_factory=list)
    reward_phrases: list[str] = field(default_factory=list)
    credential_phrases: list[str] = field(default_factory=list)
    impersonation_terms: list[str] = field(default_factory=list)

    def to_dict(self) -> dict:
        return {
            "urls": self.urls,
            "phone_numbers": self.phone_numbers,
            "upi_ids": self.upi_ids,
            "amounts": self.amounts,
            "urgency_phrases": self.urgency_phrases,
            "reward_phrases": self.reward_phrases,
            "credential_phrases": self.credential_phrases,
            "impersonation_terms": self.impersonation_terms,
        }


def _dedupe(items: list[str]) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for item in items:
        key = item.lower()
        if key not in seen:
            seen.add(key)
            out.append(item)
    return out


def extract_entities(text: str) -> ExtractedEntities:
    """Extract URLs, phone numbers, UPI IDs, INR amounts, and EN/HI scam cues."""
    lower = text.lower()

    urls: list[str] = []
    for match in _URL_RE.finditer(text):
        raw = match.group(1).rstrip(".,;:!?\"')")
        # Exclude plain email addresses like name@gmail.com
        start = match.start(1)
        if start > 0 and text[start - 1] == "@":
            continue
        # Ensure TLD looks plausible when scheme is absent
        if not raw.lower().startswith(("http://", "https://")):
            host_part = raw.split("/", 1)[0]
            tld = host_part.rsplit(".", 1)[-1].lower()
            if tld not in _NON_URL_SUFFIXES:
                continue
            # Skip short decimal-like matches like Rs.1000
            if host_part.lower().startswith(("rs.", "mr.", "dr.", "no.", "vs.")):
                continue
            # Ignore pure file extensions in sentences like "app.apk" unless it has a path
            if tld in {"apk", "pdf", "jpg", "png"}:
                continue
            raw = f"https://{raw}"
        urls.append(raw)

    phones = []
    for m in _PHONE_RE.finditer(text):
        digits = re.sub(r"\D", "", m.group(1))
        if len(digits) == 10:
            phones.append(f"+91{digits}")

    upi_ids = []
    for m in _UPI_RE.finditer(text):
        psp = m.group(2).lower()
        # Skip email addresses (they usually have a dot after the domain part in text)
        end = m.end(2)
        if end < len(text) and text[end] == ".":
            continue
        if psp in _EMAIL_DOMAINS_IGNORE:
            continue
        upi_ids.append(f"{m.group(1)}@{m.group(2)}")

    amounts = [m.group(0).strip() for m in _AMOUNT_RE.finditer(text)]
    urgency = [cue for cue in _URGENCY_CUES if cue in lower]
    rewards = [cue for cue in _REWARD_CUES if cue in lower]
    credentials = [cue for cue in _CREDENTIAL_CUES if cue in lower]
    impersonation = [cue.strip() for cue in _IMPERSONATION_CUES if cue in lower]

    return ExtractedEntities(
        urls=_dedupe(urls)[:10],
        phone_numbers=_dedupe(phones)[:10],
        upi_ids=_dedupe(upi_ids)[:10],
        amounts=_dedupe(amounts)[:10],
        urgency_phrases=_dedupe(urgency)[:12],
        reward_phrases=_dedupe(rewards)[:12],
        credential_phrases=_dedupe(credentials)[:12],
        impersonation_terms=_dedupe(impersonation)[:12],
    )
