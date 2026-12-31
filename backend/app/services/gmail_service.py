from __future__ import annotations

import base64
import hashlib
import hmac
import logging
import time
from typing import Optional
from urllib.parse import urlencode

import httpx

from app.core.config import get_settings

logger = logging.getLogger(__name__)

# STRICTLY read-only Gmail scope only (no modify/send/delete).
GMAIL_READONLY_SCOPE = "https://www.googleapis.com/auth/gmail.readonly"
GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_REVOKE_URL = "https://oauth2.googleapis.com/revoke"
GMAIL_API_BASE = "https://gmail.googleapis.com/gmail/v1/users/me"


class GmailReconnectRequired(Exception):
    """Raised when Google returns invalid_grant (e.g., 7-day Testing-mode refresh token expiry)."""


def _state_secret() -> bytes:
    settings = get_settings()
    basis = (settings.field_encryption_key or settings.dev_auth_secret or "fraudlens-oauth-state").encode("utf-8")
    return hashlib.sha256(basis).digest()


def create_signed_oauth_state(user_id: str) -> str:
    ts = str(int(time.time()))
    payload = f"{user_id}.{ts}"
    sig = hmac.new(_state_secret(), payload.encode("utf-8"), hashlib.sha256).hexdigest()[:24]
    return f"{payload}.{sig}"


def verify_signed_oauth_state(state: str, max_age_seconds: int = 900) -> Optional[str]:
    parts = state.split(".")
    if len(parts) != 3:
        return None
    user_id, ts_str, sig = parts
    try:
        ts = int(ts_str)
    except ValueError:
        return None
    if abs(time.time() - ts) > max_age_seconds:
        return None
    payload = f"{user_id}.{ts_str}"
    expected = hmac.new(_state_secret(), payload.encode("utf-8"), hashlib.sha256).hexdigest()[:24]
    if not hmac.compare_digest(sig, expected):
        return None
    return user_id


def build_google_oauth_url(state: str) -> str:
    settings = get_settings()
    params = {
        "client_id": settings.google_oauth_client_id.strip(),
        "redirect_uri": settings.google_oauth_redirect_uri.strip(),
        "response_type": "code",
        "scope": f"{GMAIL_READONLY_SCOPE} email",
        "access_type": "offline",
        "prompt": "consent",
        "include_granted_scopes": "false",
        "state": state,
    }
    return f"{GOOGLE_AUTH_URL}?{urlencode(params)}"


async def exchange_code_for_tokens(code: str) -> dict:
    settings = get_settings()
    async with httpx.AsyncClient(timeout=httpx.Timeout(10.0)) as client:
        resp = await client.post(
            GOOGLE_TOKEN_URL,
            data={
                "code": code,
                "client_id": settings.google_oauth_client_id.strip(),
                "client_secret": settings.google_oauth_client_secret.strip(),
                "redirect_uri": settings.google_oauth_redirect_uri.strip(),
                "grant_type": "authorization_code",
            },
        )
        data = resp.json()
        if resp.status_code != 200:
            raise RuntimeError(data.get("error_description") or data.get("error") or "OAuth token exchange failed.")
        return data


async def refresh_access_token(refresh_token: str) -> dict:
    settings = get_settings()
    async with httpx.AsyncClient(timeout=httpx.Timeout(10.0)) as client:
        resp = await client.post(
            GOOGLE_TOKEN_URL,
            data={
                "refresh_token": refresh_token,
                "client_id": settings.google_oauth_client_id.strip(),
                "client_secret": settings.google_oauth_client_secret.strip(),
                "grant_type": "refresh_token",
            },
        )
        data = resp.json()
        if resp.status_code != 200:
            if data.get("error") == "invalid_grant":
                raise GmailReconnectRequired("Gmail refresh token expired or was revoked. Please reconnect Gmail.")
            raise RuntimeError(data.get("error_description") or data.get("error") or "Failed to refresh token.")
        return data


async def revoke_google_token(token: str) -> bool:
    """Revoke OAuth token with Google on Disconnect."""
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(8.0)) as client:
            resp = await client.post(GOOGLE_REVOKE_URL, params={"token": token})
            return resp.status_code in {200, 400}
    except Exception as exc:
        logger.warning("Google token revocation request failed: %s", exc)
        return False


async def fetch_gmail_profile_email(access_token: str) -> Optional[str]:
    async with httpx.AsyncClient(timeout=httpx.Timeout(8.0)) as client:
        resp = await client.get(
            f"{GMAIL_API_BASE}/profile",
            headers={"Authorization": f"Bearer {access_token}"},
        )
        if resp.status_code == 401:
            raise GmailReconnectRequired("Access token rejected by Gmail.")
        if resp.status_code == 200:
            return resp.json().get("emailAddress")
    return None


async def list_recent_message_headers(access_token: str, max_results: int = 10) -> list[dict]:
    """List recent Gmail message metadata (From, Subject, Date) without reading full bodies."""
    headers = {"Authorization": f"Bearer {access_token}"}
    async with httpx.AsyncClient(timeout=httpx.Timeout(12.0)) as client:
        list_resp = await client.get(
            f"{GMAIL_API_BASE}/messages",
            params={"maxResults": max_results, "q": "in:inbox"},
            headers=headers,
        )
        if list_resp.status_code == 401:
            raise GmailReconnectRequired("Gmail session expired.")
        list_resp.raise_for_status()
        items = list_resp.json().get("messages", [])

        out: list[dict] = []
        for item in items:
            msg_id = item.get("id")
            if not msg_id:
                continue
            meta = await client.get(
                f"{GMAIL_API_BASE}/messages/{msg_id}",
                params=[
                    ("format", "metadata"),
                    ("metadataHeaders", "From"),
                    ("metadataHeaders", "Subject"),
                    ("metadataHeaders", "Date"),
                ],
                headers=headers,
            )
            if meta.status_code != 200:
                continue
            mdata = meta.json()
            hdrs = {h["name"].lower(): h["value"] for h in mdata.get("payload", {}).get("headers", [])}
            out.append(
                {
                    "id": msg_id,
                    "from": hdrs.get("from", ""),
                    "subject": hdrs.get("subject", "(No subject)"),
                    "date": hdrs.get("date", ""),
                    "snippet": mdata.get("snippet", "")[:180],
                }
            )
        return out


def _extract_body_and_attachments(payload: dict) -> tuple[str, list[str]]:
    """Extract plain text excerpt + attachment filenames ONLY (never download attachment bytes)."""
    texts: list[str] = []
    attachments: list[str] = []

    def _walk(part: dict) -> None:
        filename = (part.get("filename") or "").strip()
        if filename:
            attachments.append(filename)
            # Do NOT download or open attachments!
            return

        mime = (part.get("mimeType") or "").lower()
        body = part.get("body", {})
        data = body.get("data")
        if data and mime == "text/plain":
            try:
                padded = data + "=" * (-len(data) % 4)
                decoded = base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8", errors="ignore")
                texts.append(decoded)
            except Exception:
                pass
        for sub in part.get("parts", []) or []:
            _walk(sub)

    _walk(payload)
    return "\n".join(texts)[:5000], attachments


async def fetch_message_for_inspection(access_token: str, message_id: str) -> dict:
    """Fetch headers + plain-text snippet + attachment filenames for analysis only (not stored raw)."""
    headers = {"Authorization": f"Bearer {access_token}"}
    async with httpx.AsyncClient(timeout=httpx.Timeout(12.0)) as client:
        resp = await client.get(
            f"{GMAIL_API_BASE}/messages/{message_id}",
            params={"format": "full"},
            headers=headers,
        )
        if resp.status_code == 401:
            raise GmailReconnectRequired("Gmail session expired.")
        resp.raise_for_status()
        data = resp.json()

    payload = data.get("payload", {})
    hdrs = {h["name"].lower(): h["value"] for h in payload.get("headers", [])}
    body_text, attachments = _extract_body_and_attachments(payload)
    if not body_text:
        body_text = data.get("snippet", "")

    return {
        "id": message_id,
        "from": hdrs.get("from", ""),
        "reply_to": hdrs.get("reply-to", ""),
        "auth_results": hdrs.get("authentication-results", ""),
        "subject": hdrs.get("subject", ""),
        "date": hdrs.get("date", ""),
        "body_text": body_text,
        "attachment_names": attachments,
    }


IMAGE_EXTENSIONS = (".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp")
MAX_IMAGE_BYTES = 3 * 1024 * 1024  # 3 MB safety cap per image
MAX_IMAGES_PER_EMAIL = 6


async def list_inbox_message_ids(access_token: str, max_results: int = 20) -> list[str]:
    """List latest inbox Gmail message IDs (q=in:inbox)."""
    headers = {"Authorization": f"Bearer {access_token}"}
    async with httpx.AsyncClient(timeout=httpx.Timeout(12.0)) as client:
        resp = await client.get(
            f"{GMAIL_API_BASE}/messages",
            params={"maxResults": max(1, min(50, max_results)), "q": "in:inbox"},
            headers=headers,
        )
        if resp.status_code == 401:
            raise GmailReconnectRequired("Gmail session expired.")
        resp.raise_for_status()
        items = resp.json().get("messages", [])
        return [item["id"] for item in items if item.get("id")]


def _decode_b64url(data: str) -> bytes:
    padded = data + "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(padded.encode("ascii"))


async def fetch_message_with_images_for_alert_scan(access_token: str, message_id: str) -> dict:
    """Fetch headers, text/plain, text/html, and IN-MEMORY image bytes only for offline alert scanning.

    Never writes attachments to disk, never fetches non-image attachments, never visits URLs.
    """
    headers = {"Authorization": f"Bearer {access_token}"}
    async with httpx.AsyncClient(timeout=httpx.Timeout(15.0)) as client:
        resp = await client.get(
            f"{GMAIL_API_BASE}/messages/{message_id}",
            params={"format": "full"},
            headers=headers,
        )
        if resp.status_code == 401:
            raise GmailReconnectRequired("Gmail session expired.")
        resp.raise_for_status()
        data = resp.json()

        payload = data.get("payload", {})
        hdrs = {h["name"].lower(): h["value"] for h in payload.get("headers", [])}

        plain_parts: list[str] = []
        html_parts: list[str] = []
        attachment_names: list[str] = []
        images: list[dict] = []  # {label: str, data: bytes}
        unreadable: list[str] = []

        pending_attachment_images: list[tuple[str, str]] = []

        def _walk(part: dict) -> None:
            mime = (part.get("mimeType") or "").lower()
            filename = (part.get("filename") or "").strip()
            body = part.get("body", {}) or {}
            inline_data = body.get("data")
            attachment_id = body.get("attachmentId")
            part_size = int(body.get("size") or 0)

            is_image = mime.startswith("image/") or filename.lower().endswith(IMAGE_EXTENSIONS)
            if filename:
                attachment_names.append(filename[:120])

            if is_image:
                label = filename or f"inline-image ({mime or 'image'})"
                if len(images) + len(pending_attachment_images) >= MAX_IMAGES_PER_EMAIL:
                    unreadable.append(f"Could not check: {label} (too many images in email)")
                elif part_size > MAX_IMAGE_BYTES:
                    unreadable.append(f"Could not check: {label} (image larger than 3 MB)")
                elif inline_data:
                    try:
                        images.append({"label": label, "data": _decode_b64url(inline_data)})
                    except Exception:
                        unreadable.append(f"Could not check: {label} (unreadable image data)")
                elif attachment_id:
                    pending_attachment_images.append((label, attachment_id))
                return

            if inline_data and mime == "text/plain":
                try:
                    plain_parts.append(_decode_b64url(inline_data).decode("utf-8", errors="ignore"))
                except Exception:
                    unreadable.append("Could not check: plain-text part")
            elif inline_data and mime == "text/html":
                try:
                    html_parts.append(_decode_b64url(inline_data).decode("utf-8", errors="ignore"))
                except Exception:
                    unreadable.append("Could not check: HTML body part")

            for sub in part.get("parts", []) or []:
                _walk(sub)

        _walk(payload)

        # Fetch only image attachments in memory for QR decoding
        for label, att_id in pending_attachment_images:
            try:
                att_resp = await client.get(
                    f"{GMAIL_API_BASE}/messages/{message_id}/attachments/{att_id}",
                    headers=headers,
                )
                if att_resp.status_code != 200:
                    unreadable.append(f"Could not check: {label} (fetch failed)")
                    continue
                raw = att_resp.json().get("data")
                if not raw:
                    unreadable.append(f"Could not check: {label} (empty image)")
                    continue
                decoded = _decode_b64url(raw)
                if len(decoded) > MAX_IMAGE_BYTES:
                    unreadable.append(f"Could not check: {label} (image larger than 3 MB)")
                    continue
                images.append({"label": label, "data": decoded})
            except Exception:
                unreadable.append(f"Could not check: {label} (download error)")

    plain_text = "\n".join(plain_parts)[:20000]
    html_text = "\n".join(html_parts)[:60000]
    if not plain_text and not html_text:
        plain_text = data.get("snippet", "")[:2000]

    return {
        "id": message_id,
        "from": hdrs.get("from", ""),
        "reply_to": hdrs.get("reply-to", ""),
        "to": hdrs.get("to", ""),
        "cc": hdrs.get("cc", ""),
        "auth_results": hdrs.get("authentication-results", ""),
        "subject": hdrs.get("subject", "(No subject)"),
        "date": hdrs.get("date", ""),
        "internal_date_ms": data.get("internalDate"),
        "body_text": plain_text,
        "body_html": html_text,
        "attachment_names": attachment_names,
        "images": images,
        "unreadable_parts": unreadable,
    }
