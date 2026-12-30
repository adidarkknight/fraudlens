from __future__ import annotations

import re
from dataclasses import dataclass, field


@dataclass
class MaskingResult:
    masked_text: str
    counts: dict[str, int] = field(default_factory=dict)

    @property
    def total_masked(self) -> int:
        return sum(self.counts.values())


# PAN: 5 letters, 4 digits, 1 letter (Indian Permanent Account Number)
_PAN_RE = re.compile(r"\b[A-Za-z]{5}\d{4}[A-Za-z]\b")

# OTP / verification code / PIN / CVV near a keyword (4-8 digits)
_OTP_RE = re.compile(
    r"(?i)\b(otp|one[\s-]?time[\s-]?password|verification\s*code|passcode|mpin|upi\s*pin|cvv|cvc|pin|ओटीपी|पिन)\b"
    r"([\s:=isहै\-]{0,12})(\d{3,8})\b"
)

# Card numbers: 13-19 digits with optional spaces/dashes
_CARD_RE = re.compile(r"(?<!\d)(?:\d[ -]?){13,19}(?!\d)")

# Aadhaar: 12 digits in 4-4-4 or continuous (Indian Aadhaar starts with 2-9)
_AADHAAR_RE = re.compile(r"(?<!\d)([2-9]\d{3}[\s-]?\d{4}[\s-]?\d{4})(?!\d)")

# Bank account numbers near explicit account keywords (9-18 digits)
_ACCOUNT_RE = re.compile(
    r"(?i)\b(a/c|acct|account(?:\s*(?:no|num|number))?|acc(?:\s*no)?|खाता(?:\s*(?:सं|संख्या|नंबर))?)\b"
    r"([\s.:#=\-xX*]{0,12})(\d{9,18})\b"
)


def _passes_luhn(digits: str) -> bool:
    if not digits.isdigit() or not (13 <= len(digits) <= 19):
        return False
    total = 0
    reverse_digits = digits[::-1]
    for i, ch in enumerate(reverse_digits):
        n = int(ch)
        if i % 2 == 1:
            n *= 2
            if n > 9:
                n -= 9
        total += n
    return total % 10 == 0


def mask_sensitive_data(text: str) -> MaskingResult:
    """Mask OTPs, PINs/CVVs, cards, bank account numbers, Aadhaar, and PAN.

    Must run BEFORE persisting scans or sending text to Gemini AI / analysts.
    """
    counts: dict[str, int] = {}
    out = text

    def _bump(key: str) -> None:
        counts[key] = counts.get(key, 0) + 1

    # 1. OTP / PIN / CVV
    def _mask_otp(match: re.Match[str]) -> str:
        _bump("otp_or_pin")
        return f"{match.group(1)}{match.group(2)}[REDACTED_OTP]"

    out = _OTP_RE.sub(_mask_otp, out)

    # 2. PAN
    def _mask_pan(_match: re.Match[str]) -> str:
        _bump("pan")
        return "[REDACTED_PAN]"

    out = _PAN_RE.sub(_mask_pan, out)

    # 3. Bank account numbers (with keyword)
    def _mask_account(match: re.Match[str]) -> str:
        digits = match.group(3)
        _bump("account_number")
        tail = digits[-4:] if len(digits) >= 4 else ""
        return f"{match.group(1)}{match.group(2)}[REDACTED_ACCT_{tail}]"

    out = _ACCOUNT_RE.sub(_mask_account, out)

    # 4. Card numbers (13-19 digits, Luhn-checked or clearly grouped 4-4-4-4)
    def _mask_card(match: re.Match[str]) -> str:
        raw = match.group(0)
        digits = re.sub(r"\D", "", raw)
        is_grouped_card = bool(re.fullmatch(r"\d{4}[ -]\d{4}[ -]\d{4}[ -]\d{3,4}", raw.strip()))
        if _passes_luhn(digits) or is_grouped_card:
            _bump("card_number")
            return f"[REDACTED_CARD_{digits[-4:]}]"
        return raw

    out = _CARD_RE.sub(_mask_card, out)

    # 5. Aadhaar (12 digits starting 2-9)
    def _mask_aadhaar(match: re.Match[str]) -> str:
        raw = match.group(1)
        digits = re.sub(r"\D", "", raw)
        # Avoid masking Indian phone numbers prefixed with 91 (12 digits starting 91[6-9])
        if digits.startswith("91") and len(digits) == 12 and digits[2] in "6789" and " " not in raw and "-" not in raw:
            return raw
        _bump("aadhaar")
        return f"[REDACTED_AADHAAR_{digits[-4:]}]"

    out = _AADHAAR_RE.sub(_mask_aadhaar, out)

    return MaskingResult(masked_text=out, counts=counts)
