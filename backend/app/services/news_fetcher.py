from __future__ import annotations

import html
import logging
import re
import uuid
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from typing import Optional

import httpx
from sqlalchemy.orm import Session

from app.models.entities import NewsItem

logger = logging.getLogger(__name__)

# Real Indian financial scam RSS feeds (verified HTTP 200).
# Google News India RSS provides attribution & original publisher links.
RSS_FEEDS: list[tuple[str, str]] = [
    (
        "Google News India",
        "https://news.google.com/rss/search?q=(%22UPI+scam%22+OR+%22KYC+scam%22+OR+%22digital+arrest%22+OR+%22cyber+fraud%22)+India&hl=en-IN&gl=IN&ceid=IN:en",
    ),
    (
        "Google News India",
        "https://news.google.com/rss/search?q=(%22investment+scam%22+OR+%22loan+app+scam%22+OR+%22job+scam%22+OR+%22banking+fraud%22)+India&hl=en-IN&gl=IN&ceid=IN:en",
    ),
    (
        "RBI Press Releases",
        "https://www.rbi.org.in/pressreleases_rss.xml",
    ),
    (
        "PIB India",
        "https://pib.gov.in/RssMain.aspx?ModId=6&Lang=2&Regid=3",
    ),
]

_OLD_GLOBAL_SOURCES = {"The Hacker News", "BleepingComputer", "Krebs on Security"}

_HTML_TAG_RE = re.compile(r"<[^>]+>")
_SPACE_RE = re.compile(r"\s+")

_SCAM_KEYWORDS = (
    "upi", "kyc", "digital arrest", "scam", "fraud", "phishing", "cybercrime",
    "cyber crime", "cyber fraud", "online fraud", "banking fraud", "bank fraud",
    "investment scam", "loan app", "job scam", "part-time job", "task scam",
    "otp", "1930", "i4c", "money mule", "sextortion", "impersonat", "fake app",
    "stock market scam", "trading scam", "apk", "vishing", "smishing", "mule account",
)

_INDIA_CONTEXT_KEYWORDS = (
    "india", "indian", "rbi", "sebi", "npci", "upi", "aadhaar", "pan", "mumbai",
    "delhi", "bengaluru", "bangalore", "hyderabad", "chennai", "pune", "kolkata",
    "noida", "gurugram", "jaipur", "ahmedabad", "kerala", "gujarat", "maharashtra",
    "cybercrime.gov.in", "1930", "rupee", "crore", "lakh", "pib", "police", "i4c",
)


def _clean_text(raw: str, max_len: int = 210) -> str:
    txt = html.unescape(_HTML_TAG_RE.sub(" ", raw or ""))
    txt = _SPACE_RE.sub(" ", txt).strip()
    if len(txt) <= max_len:
        return txt
    return txt[:max_len].rsplit(" ", 1)[0] + "…"


def _parse_date(date_str: Optional[str]) -> datetime:
    if not date_str:
        return datetime.now(timezone.utc)
    try:
        dt = parsedate_to_datetime(date_str)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except Exception:
        try:
            iso = date_str.replace("Z", "+00:00")
            dt = datetime.fromisoformat(iso)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return dt.astimezone(timezone.utc)
        except Exception:
            return datetime.now(timezone.utc)


def _normalize_title_key(title: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", title.lower()).strip()[:90]


def _extract_publisher_and_title(raw_title: str, default_source: str, item_el: ET.Element) -> tuple[str, str]:
    source_el = item_el.find("source")
    publisher = (source_el.text or "").strip() if source_el is not None else ""
    clean_title = _clean_text(raw_title, 260)

    # Google News RSS often formats title as "Headline - Publisher"
    if not publisher and " - " in clean_title and default_source == "Google News India":
        head, tail = clean_title.rsplit(" - ", 1)
        if 2 <= len(tail) <= 45:
            clean_title = head.strip()
            publisher = tail.strip()

    return (publisher or default_source), clean_title


def _is_indian_financial_scam(title: str, summary: str, source_name: str) -> bool:
    blob = f"{title} {summary}".lower()
    has_scam = any(k in blob for k in _SCAM_KEYWORDS)
    if not has_scam:
        return False
    if source_name in {"RBI Press Releases", "PIB India"}:
        return True
    return any(k in blob for k in _INDIA_CONTEXT_KEYWORDS)


def parse_rss_xml(source_name: str, xml_bytes: bytes, limit: int = 8) -> list[dict]:
    """Parse real RSS 2.0 XML into sanitized, deduplicated Indian financial scam advisories."""
    items: list[dict] = []
    seen_titles: set[str] = set()
    root = ET.fromstring(xml_bytes)

    for item in root.findall(".//item"):
        raw_title = (item.findtext("title") or "").strip()
        link = (item.findtext("link") or "").strip()
        desc = item.findtext("description") or ""
        pub = item.findtext("pubDate") or item.findtext("{http://purl.org/dc/elements/1.1/}date")
        if not raw_title or not link.startswith(("https://", "http://")):
            continue

        publisher, clean_title = _extract_publisher_and_title(raw_title, source_name, item)
        summary = _clean_text(desc, 220)
        # Google News RSS description often repeats only the title + publisher; keep UI clean.
        if summary.lower().startswith(clean_title[:35].lower()):
            summary = "Open the original report for full details."

        if not _is_indian_financial_scam(clean_title, summary, source_name):
            continue

        tkey = _normalize_title_key(clean_title)
        if not tkey or tkey in seen_titles:
            continue
        seen_titles.add(tkey)

        items.append(
            {
                "title": clean_title,
                "source_name": publisher[:110],
                "source_url": link[:490],
                "published_at": _parse_date(pub),
                "summary_en": summary or "Open the original report for full details.",
            }
        )
        if len(items) >= limit:
            break
    return items


async def refresh_news_from_rss(db: Session, max_per_feed: int = 8) -> dict:
    """Fetch real Indian financial scam news from RSS feeds and remove old global tech items."""
    removed_global = (
        db.query(NewsItem)
        .filter(NewsItem.source_name.in_(_OLD_GLOBAL_SOURCES))
        .delete(synchronize_session=False)
    )
    existing_urls = {row[0] for row in db.query(NewsItem.source_url).all()}
    existing_titles = {_normalize_title_key(row[0]) for row in db.query(NewsItem.title).all()}

    added = 0
    errors: list[str] = []
    fetched_sources: list[str] = []

    async with httpx.AsyncClient(
        timeout=httpx.Timeout(12.0, connect=6.0),
        follow_redirects=True,
        headers={"User-Agent": "FraudLens-IndiaNews/1.0"},
    ) as client:
        for source_name, feed_url in RSS_FEEDS:
            try:
                resp = await client.get(feed_url)
                if resp.status_code != 200:
                    errors.append(f"{source_name}: HTTP {resp.status_code}")
                    continue
                entries = parse_rss_xml(source_name, resp.content, limit=max_per_feed)
                if source_name not in fetched_sources:
                    fetched_sources.append(source_name)
                for entry in entries:
                    tkey = _normalize_title_key(entry["title"])
                    if entry["source_url"] in existing_urls or tkey in existing_titles:
                        continue
                    existing_urls.add(entry["source_url"])
                    existing_titles.add(tkey)
                    db.add(
                        NewsItem(
                            id=str(uuid.uuid4()),
                            title=entry["title"],
                            source_name=entry["source_name"],
                            source_url=entry["source_url"],
                            published_at=entry["published_at"],
                            summary_en=entry["summary_en"],
                            summary_hi=None,
                            fetched_at=datetime.now(timezone.utc),
                        )
                    )
                    added += 1
            except Exception as exc:
                logger.warning("RSS fetch failed for %s: %s", source_name, exc)
                errors.append(f"{source_name}: {type(exc).__name__}")

    db.commit()
    return {
        "added": added,
        "removed_old_global": int(removed_global),
        "sources_checked": fetched_sources,
        "errors": errors,
    }
