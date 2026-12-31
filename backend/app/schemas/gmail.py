from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

from app.models.entities import RiskLevel


class GmailStatusOut(BaseModel):
    oauth_configured: bool
    connection_status: Literal["disconnected", "connected", "reconnect_required"]
    email_masked: Optional[str] = None
    scan_mode: Literal["selected", "periodic"] = "selected"
    scope: str = "https://www.googleapis.com/auth/gmail.readonly"
    last_sync_at: Optional[datetime] = None
    testing_mode_note: str = (
        "OAuth app runs in Testing mode for listed test users only. "
        "Google expires Testing-mode refresh tokens after 7 days (reconnect prompt shown automatically)."
    )


class GmailConnectStartOut(BaseModel):
    auth_url: str
    scope: str


class GmailModeUpdateIn(BaseModel):
    scan_mode: Literal["selected", "periodic"]


class GmailMessageHeaderOut(BaseModel):
    id: str
    from_header: str
    subject: str
    date: str
    snippet: str


class GmailScanSelectedIn(BaseModel):
    message_ids: list[str] = Field(..., min_length=1, max_length=10)
    lang: Literal["en", "hi", "mr"] = "en"


class EmailPreviewInspectIn(BaseModel):
    from_header: str = Field(..., min_length=3, max_length=300)
    reply_to_header: Optional[str] = Field(default=None, max_length=300)
    auth_results_header: Optional[str] = Field(default=None, max_length=1000)
    subject: str = Field(default="", max_length=300)
    body_text: str = Field(..., min_length=3, max_length=6000)
    attachment_names: list[str] = Field(default_factory=list, max_length=15)
    lang: Literal["en", "hi", "mr"] = "en"
    allow_network_link_check: bool = True


class EmailVerdictOut(BaseModel):
    message_id: Optional[str] = None
    subject: str
    sender_domain: str
    reply_to_domain: Optional[str] = None
    reply_to_mismatch: bool
    spf: str
    dkim: str
    dmarc: str
    attachment_names: list[str]
    risky_attachments: list[str]
    total_score: int = Field(..., ge=0, le=100)
    level: RiskLevel
    scam_type: str
    reasons_en: list[str]
    reasons_hi: list[str]
    action_en: str
    action_hi: str
    ai_used: bool
    ai_fallback_reason: Optional[str] = None
    full_email_stored: bool = False
    attachments_opened: bool = False
    preview_only: bool = False
