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

# Real public cybersecurity / cyber-fraud RSS feeds (never invent news!)
RSS_FEEDS: list[tuple[str, str]] = [
    ("The Hacker News", "https://thehackernews.com/feeds/posts/default?alt=rss"),
    ("BleepingComputer", "https://www.bleepingcomputer.com/feed/"),
    ("Krebs on Security", "https://krebsonsecurity.com/feed/"),
]

_HTML_TAG_RE = re.compile(r"<[^>]+>")
_SPACE_RE = re.compile(r"\s+")


def _clean_summary(raw: str, max_len: int = 210) -> str:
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


def _is_fraud_relevant(title: str, summary: str) -> bool:
    blob = f"{title} {summary}".lower()
    keywords = (
        "scam", "fraud", "phish", "malware", "bank", "upi", "otp", "sms", "smish",
        "vishing", "ransom", "fake", "spoof", "theft", "breach", "credential",
        "android", "trojan", "cyber", "hack", "attack", "india", "alert", "advisory",
        "security", "gmail", "email", "vulnerability", "apk",
    )
    return any(k in blob for k in keywords)


def parse_rss_xml(source_name: str, xml_bytes: bytes, limit: int = 6) -> list[dict]:
    """Parse real RSS 2.0 XML into sanitized headline entries."""
    items: list[dict] = []
    root = ET.fromstring(xml_bytes)
    for item in root.findall(".//item"):
        title = (item.findtext("title") or "").strip()
        link = (item.findtext("link") or "").strip()
        desc = item.findtext("description") or ""
        pub = item.findtext("pubDate") or item.findtext("{http://purl.org/dc/elements/1.1/}date")
        if not title or not link.startswith(("https://", "http://")):
            continue
        summary = _clean_summary(desc)
        if not _is_fraud_relevant(title, summary):
            continue
        items.append(
            {
                "title": _clean_summary(title, 260),
                "source_name": source_name,
                "source_url": link[:490],
                "published_at": _parse_date(pub),
                "summary_en": summary or "Read the full advisory at the linked source.",
            }
        )
        if len(items) >= limit:
            break
    return items


async def refresh_news_from_rss(db: Session, max_per_feed: int = 5) -> dict:
    """Fetch real headlines from RSS feeds and persist new unique articles."""
    added = 0
    errors: list[str] = []
    fetched_sources: list[str] = []

    async with httpx.AsyncClient(
        timeout=httpx.Timeout(10.0, connect=6.0),
        follow_redirects=True,
        headers={"User-Agent": "FraudLens-NewsPortal/0.5"},
    ) as client:
        for source_name, feed_url in RSS_FEEDS:
            try:
                resp = await client.get(feed_url)
                if resp.status_code != 200:
                    errors.append(f"{source_name}: HTTP {resp.status_code}")
                    continue
                entries = parse_rss_xml(source_name, resp.content, limit=max_per_feed)
                fetched_sources.append(source_name)
                for entry in entries:
                    exists = (
                        db.query(NewsItem)
                        .filter(NewsItem.source_url == entry["source_url"])
                        .first()
                    )
                    if exists:
                        continue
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

    if added > 0:
        db.commit()

    return {
        "added": added,
        "sources_checked": fetched_sources,
        "errors": errors,
    }
