from __future__ import annotations

import ipaddress
import logging
import socket
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Optional
from urllib.parse import urljoin, urlparse

import httpx

from app.core.config import get_settings
from app.core.crypto import sha256_hex

logger = logging.getLogger(__name__)

# Known URL shorteners commonly abused in SMS/WhatsApp phishing
SHORTENER_DOMAINS = {
    "bit.ly", "tinyurl.com", "t.co", "is.gd", "rb.gy", "cutt.ly", "shorturl.at",
    "goo.gl", "ow.ly", "buff.ly", "rebrand.ly", "tiny.cc", "t.ly", "s.id", "v.gd",
    "u.to", "clck.ru", "lnkd.in", "bitly.com",
}

# Risky/frequently-abused TLDs in Indian phishing lures
SUSPICIOUS_TLDS = {
    "xyz", "top", "click", "loan", "vip", "buzz", "shop", "work", "support",
    "monster", "rest", "tk", "ml", "ga", "cf", "gq", "cfd", "sbs", "icu",
}

# Major Indian banks, payment apps, and government portals for lookalike checks
KNOWN_BRANDS: dict[str, set[str]] = {
    "sbi": {"onlinesbi.sbi", "sbi.co.in", "statebankofindia.com"},
    "hdfc": {"hdfcbank.com", "hdfcbank.net"},
    "icici": {"icicibank.com"},
    "axis": {"axisbank.com"},
    "kotak": {"kotak.com", "kotakbank.com"},
    "pnb": {"pnbindia.in"},
    "paytm": {"paytm.com"},
    "phonepe": {"phonepe.com"},
    "npci": {"npci.org.in"},
    "bhim": {"bhimupi.org.in"},
    "uidai": {"uidai.gov.in", "myaadhaar.uidai.gov.in"},
    "incometax": {"incometax.gov.in", "incometaxindia.gov.in"},
    "indiapost": {"indiapost.gov.in"},
    "irctc": {"irctc.co.in"},
    "epfo": {"epfindia.gov.in"},
    "cybercrime": {"cybercrime.gov.in"},
    "rbi": {"rbi.org.in"},
}

SUSPICIOUS_URL_KEYWORDS = {
    "kyc", "verify", "update", "pan", "reward", "cashback", "refund", "blocked",
    "suspend", "lottery", "claim", "apk", "login", "secure", "account", "electricity",
    "bill", "challan", "parcel", "customs", "bonus", "otp",
}

_METADATA_IPS = {
    ipaddress.ip_address("169.254.169.254"),
    ipaddress.ip_address("100.100.100.200"),
}


@dataclass
class LinkInspectionResult:
    url: str
    url_hash: str
    canonical_domain: str
    scheme_is_http: bool = False
    is_shortener: bool = False
    is_ip_literal: bool = False
    is_punycode: bool = False
    suspicious_tld: bool = False
    lookalike_target: Optional[str] = None
    suspicious_keywords: list[str] = field(default_factory=list)
    domain_age_days: Optional[int] = None
    redirect_chain: list[str] = field(default_factory=list)
    reputation_source: str = "not_configured"
    reputation_verdict: str = "unchecked"
    ssrf_blocked: bool = False
    ssrf_reason: Optional[str] = None
    link_score: int = 0
    reasons_en: list[str] = field(default_factory=list)
    reasons_hi: list[str] = field(default_factory=list)

    def to_dict(self) -> dict:
        return {
            "url": self.url,
            "url_hash": self.url_hash,
            "canonical_domain": self.canonical_domain,
            "scheme_is_http": self.scheme_is_http,
            "is_shortener": self.is_shortener,
            "is_ip_literal": self.is_ip_literal,
            "is_punycode": self.is_punycode,
            "suspicious_tld": self.suspicious_tld,
            "lookalike_target": self.lookalike_target,
            "suspicious_keywords": self.suspicious_keywords,
            "domain_age_days": self.domain_age_days,
            "redirect_chain": self.redirect_chain,
            "reputation_source": self.reputation_source,
            "reputation_verdict": self.reputation_verdict,
            "ssrf_blocked": self.ssrf_blocked,
            "ssrf_reason": self.ssrf_reason,
            "link_score": self.link_score,
            "reasons_en": self.reasons_en,
            "reasons_hi": self.reasons_hi,
        }


def is_safe_public_ip(ip_str: str) -> bool:
    """Return True ONLY for globally routable public IPs."""
    try:
        ip = ipaddress.ip_address(ip_str)
    except ValueError:
        return False
    if ip in _METADATA_IPS:
        return False
    if (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
    ):
        return False
    return True


def validate_url_ssrf(url: str, resolve_dns: bool = True) -> tuple[bool, Optional[str]]:
    """Validate that a URL is safe to probe (no SSRF to internal/local hosts)."""
    parsed = urlparse(url)
    if parsed.scheme.lower() not in {"http", "https"}:
        return False, f"Blocked non-HTTP(S) scheme: {parsed.scheme or 'none'}"
    host = (parsed.hostname or "").strip().lower().rstrip(".")
    if not host:
        return False, "Missing hostname"
    if host in {"localhost", "localhost.localdomain"} or host.endswith(".local") or host.endswith(".internal"):
        return False, "Blocked internal/local hostname"

    # Literal IP check
    try:
        ipaddress.ip_address(host)
        if not is_safe_public_ip(host):
            return False, f"Blocked non-public IP address: {host}"
        return True, None
    except ValueError:
        pass

    if not resolve_dns:
        return True, None

    try:
        infos = socket.getaddrinfo(host, parsed.port or (443 if parsed.scheme == "https" else 80), proto=socket.IPPROTO_TCP)
    except socket.gaierror:
        # Unresolvable host is not an SSRF leak; we'll skip network probing cleanly.
        return False, "Hostname could not be resolved"

    for info in infos:
        addr = info[4][0]
        if not is_safe_public_ip(addr):
            return False, f"Hostname resolves to non-public IP: {addr}"
    return True, None


def _levenshtein(a: str, b: str) -> int:
    if len(a) < len(b):
        a, b = b, a
    if not b:
        return len(a)
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a):
        curr = [i + 1]
        for j, cb in enumerate(b):
            cost = 0 if ca == cb else 1
            curr.append(min(curr[j] + 1, prev[j + 1] + 1, prev[j] + cost))
        prev = curr
    return prev[-1]


def _normalize_domain(domain: str) -> str:
    d = domain.strip().lower().rstrip(".")
    if d.startswith("www."):
        d = d[4:]
    return d


def _is_official_brand_domain(domain: str, official_set: set[str]) -> bool:
    for off in official_set:
        if domain == off or domain.endswith("." + off):
            return True
    return False


def detect_lookalike(domain: str) -> Optional[str]:
    """Detect brand impersonation or typosquatting against Indian banks/UPI/gov."""
    d = _normalize_domain(domain)
    if not d:
        return None
    sld = d.split(".")[0]

    for brand, officials in KNOWN_BRANDS.items():
        if _is_official_brand_domain(d, officials):
            return None
        # Direct keyword spoofing like sbi-kyc-update.xyz or hdfc-verify.in
        if brand in d and len(brand) >= 3:
            # Avoid obvious unrelated words containing short tokens like "bob"/"vi" (not in dict)
            return brand
        # Typosquatting distance on SLD vs official domain SLD
        for off in officials:
            off_sld = off.split(".")[0]
            if len(off_sld) >= 5 and abs(len(sld) - len(off_sld)) <= 2:
                dist = _levenshtein(sld, off_sld)
                if 0 < dist <= 2:
                    return off
    return None


async def _follow_redirects_safely(url: str, max_hops: int = 5) -> tuple[list[str], Optional[str]]:
    """Follow HTTP redirects via HEAD only, validating SSRF on EVERY hop."""
    chain: list[str] = [url]
    current = url
    try:
        async with httpx.AsyncClient(
            timeout=httpx.Timeout(3.5, connect=2.5),
            follow_redirects=False,
            headers={"User-Agent": "FraudLens-SafeLinkInspector/0.2"},
        ) as client:
            for _ in range(max_hops):
                ok, reason = validate_url_ssrf(current, resolve_dns=True)
                if not ok:
                    return chain, reason
                resp = await client.head(current)
                if resp.status_code in {301, 302, 303, 307, 308}:
                    loc = resp.headers.get("location")
                    if not loc:
                        break
                    nxt = urljoin(current, loc)
                    chain.append(nxt)
                    current = nxt
                else:
                    break
    except Exception as exc:
        logger.debug("Redirect inspection skipped for %s: %s", url, exc)
    return chain, None


async def _fetch_domain_age_days(domain: str) -> Optional[int]:
    """Query RDAP registration date for domain age (graceful None on failure)."""
    parts = _normalize_domain(domain).split(".")
    if len(parts) < 2:
        return None
    registrable = ".".join(parts[-2:])
    if len(parts) >= 3 and parts[-2] in {"co", "gov", "org", "net", "ac", "nic"} and len(parts[-1]) == 2:
        registrable = ".".join(parts[-3:])
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(3.0, connect=2.0)) as client:
            resp = await client.get(f"https://rdap.org/domain/{registrable}")
            if resp.status_code != 200:
                return None
            data = resp.json()
            for ev in data.get("events", []):
                if ev.get("eventAction") == "registration" and ev.get("eventDate"):
                    dt_str = ev["eventDate"].replace("Z", "+00:00")
                    created = datetime.fromisoformat(dt_str)
                    if created.tzinfo is None:
                        created = created.replace(tzinfo=timezone.utc)
                    age = (datetime.now(timezone.utc) - created).days
                    return max(0, age)
    except Exception as exc:
        logger.debug("RDAP lookup skipped for %s: %s", domain, exc)
    return None


async def _check_reputation_api(url: str) -> tuple[str, str]:
    """Check Google Web Risk (primary, commercial-safe) or optional Safe Browsing (non-commercial)."""
    settings = get_settings()
    if settings.web_risk_configured:
        try:
            params = [
                ("key", settings.google_web_risk_api_key.strip()),
                ("uri", url),
                ("threatTypes", "MALWARE"),
                ("threatTypes", "SOCIAL_ENGINEERING"),
                ("threatTypes", "UNWANTED_SOFTWARE"),
            ]
            async with httpx.AsyncClient(timeout=httpx.Timeout(4.0)) as client:
                resp = await client.get("https://webrisk.googleapis.com/v1/uris:search", params=params)
                if resp.status_code == 200:
                    data = resp.json()
                    threat = data.get("threat")
                    if threat and threat.get("threatTypes"):
                        return "google_web_risk", "unsafe:" + ",".join(threat["threatTypes"])
                    return "google_web_risk", "no_threat_listed"
                logger.warning("Web Risk returned HTTP %s", resp.status_code)
                if not settings.safe_browsing_configured:
                    return "google_web_risk", "lookup_error"
        except Exception as exc:
            logger.warning("Web Risk lookup failed: %s", exc)
            if not settings.safe_browsing_configured:
                return "google_web_risk", "lookup_error"

    if settings.safe_browsing_configured:
        try:
            payload = {
                "client": {"clientId": "fraudlens-noncommercial", "clientVersion": "0.2.0"},
                "threatInfo": {
                    "threatTypes": ["MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE"],
                    "platformTypes": ["ANY_PLATFORM"],
                    "threatEntryTypes": ["URL"],
                    "threatEntries": [{"url": url}],
                },
            }
            async with httpx.AsyncClient(timeout=httpx.Timeout(4.0)) as client:
                resp = await client.post(
                    "https://safebrowsing.googleapis.com/v4/threatMatches:find",
                    params={"key": settings.google_safe_browsing_api_key.strip()},
                    json=payload,
                )
                if resp.status_code == 200:
                    data = resp.json()
                    matches = data.get("matches", [])
                    if matches:
                        types = sorted({m.get("threatType", "THREAT") for m in matches})
                        return "google_safe_browsing", "unsafe:" + ",".join(types)
                    return "google_safe_browsing", "no_threat_listed"
                return "google_safe_browsing", "lookup_error"
        except Exception as exc:
            logger.warning("Safe Browsing lookup failed: %s", exc)
            return "google_safe_browsing", "lookup_error"

    return "not_configured", "unchecked"


async def inspect_url(raw_url: str, allow_network: bool = True) -> LinkInspectionResult:
    """Safely inspect a suspicious URL without ever opening it on the user's device."""
    url = raw_url.strip()
    if not url.lower().startswith(("http://", "https://")):
        url = f"https://{url}"

    parsed = urlparse(url)
    domain = _normalize_domain(parsed.hostname or "")
    result = LinkInspectionResult(
        url=url,
        url_hash=sha256_hex(url.lower()),
        canonical_domain=domain,
        scheme_is_http=parsed.scheme.lower() == "http",
    )

    # SSRF validation first
    ok, ssrf_reason = validate_url_ssrf(url, resolve_dns=False)
    if not ok:
        result.ssrf_blocked = True
        result.ssrf_reason = ssrf_reason
        result.link_score = 45
        result.reasons_en.append(f"Suspicious or unsafe URL target ({ssrf_reason}).")
        result.reasons_hi.append("संदिग्ध या असुरक्षित URL पता।")
        return result

    score = 0

    if result.scheme_is_http:
        score += 10
        result.reasons_en.append("Uses unencrypted HTTP instead of HTTPS.")
        result.reasons_hi.append("HTTPS के बजाय असुरक्षित HTTP का उपयोग करता है।")

    try:
        ipaddress.ip_address(domain)
        result.is_ip_literal = True
        score += 35
        result.reasons_en.append("Uses a raw IP address instead of a normal domain name.")
        result.reasons_hi.append("सामान्य डोमेन नाम के बजाय सीधे IP पते का उपयोग करता है।")
    except ValueError:
        pass

    if "xn--" in domain:
        result.is_punycode = True
        score += 30
        result.reasons_en.append("Uses punycode/internationalized characters that can imitate trusted brands.")
        result.reasons_hi.append("इसमें पनीकोड अक्षर हैं जो विश्वसनीय वेबसाइट की नकल कर सकते हैं।")

    if domain in SHORTENER_DOMAINS:
        result.is_shortener = True
        score += 20
        result.reasons_en.append("Uses a URL shortener that hides the true destination.")
        result.reasons_hi.append("यह URL शॉर्टनर है जो असली वेबसाइट का पता छुपाता है।")

    tld = domain.rsplit(".", 1)[-1] if "." in domain else ""
    if tld in SUSPICIOUS_TLDS:
        result.suspicious_tld = True
        score += 20
        result.reasons_en.append(f"Uses a high-risk domain ending (.{tld}) often seen in scam links.")
        result.reasons_hi.append(f"उच्च जोखिम वाला डोमेन एक्सटेंशन (.{tld}) इस्तेमाल हुआ है।")

    lookalike = detect_lookalike(domain)
    if lookalike:
        result.lookalike_target = lookalike
        score += 40
        result.reasons_en.append(f"Domain resembles '{lookalike}' but is NOT an official domain.")
        result.reasons_hi.append(f"डोमेन '{lookalike}' जैसा दिखता है, लेकिन आधिकारिक नहीं है।")

    lower_url = url.lower()
    found_kw = sorted({kw for kw in SUSPICIOUS_URL_KEYWORDS if kw in lower_url})
    if found_kw:
        result.suspicious_keywords = found_kw[:6]
        kw_score = min(25, 8 * len(found_kw))
        score += kw_score
        result.reasons_en.append(f"Contains phishing-style keywords in the link: {', '.join(found_kw[:4])}.")
        result.reasons_hi.append(f"लिंक में संदिग्ध शब्द हैं: {', '.join(found_kw[:4])}।")

    if allow_network and not result.is_ip_literal:
        # 1. Safe redirect chain check
        chain, hop_block = await _follow_redirects_safely(url)
        result.redirect_chain = chain
        if hop_block:
            result.ssrf_blocked = True
            result.ssrf_reason = hop_block
        if len(chain) > 1:
            final_host = _normalize_domain(urlparse(chain[-1]).hostname or "")
            if final_host and final_host != domain:
                result.canonical_domain = final_host
                score += 15
                result.reasons_en.append(f"Redirects to a different domain: {final_host}.")
                result.reasons_hi.append(f"किसी अन्य डोमेन पर रीडायरेक्ट करता है: {final_host}।")
                final_lookalike = detect_lookalike(final_host)
                if final_lookalike and not result.lookalike_target:
                    result.lookalike_target = final_lookalike
                    score += 35
                    result.reasons_en.append(f"Redirect destination resembles '{final_lookalike}' but is NOT official.")
                    result.reasons_hi.append(f"रीडायरेक्ट डोमेन '{final_lookalike}' जैसा दिखता है, पर आधिकारिक नहीं है।")

        # 2. Domain age via RDAP
        age_days = await _fetch_domain_age_days(result.canonical_domain)
        result.domain_age_days = age_days
        if age_days is not None and age_days < 30:
            score += 30
            result.reasons_en.append(f"Domain is very new ({age_days} days old).")
            result.reasons_hi.append(f"यह डोमेन बहुत नया है (केवल {age_days} दिन पुराना)।")
        elif age_days is not None and age_days < 180:
            score += 15
            result.reasons_en.append(f"Domain was registered recently ({age_days} days old).")
            result.reasons_hi.append(f"यह डोमेन हाल ही में पंजीकृत हुआ है ({age_days} दिन पुराना)।")

        # 3. External reputation API (Web Risk / optional Safe Browsing)
        source, verdict = await _check_reputation_api(chain[-1] if chain else url)
        result.reputation_source = source
        result.reputation_verdict = verdict
        if verdict.startswith("unsafe:"):
            score += 75
            threat_list = verdict.split(":", 1)[1]
            result.reasons_en.append(f"Flagged as unsafe by {source} ({threat_list}).")
            result.reasons_hi.append(f"{source} द्वारा असुरक्षित चिह्नित ({threat_list})।")

    result.link_score = min(100, score)
    return result
