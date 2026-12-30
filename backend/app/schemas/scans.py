from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

from app.models.entities import RiskLevel


class MessageScanIn(BaseModel):
    text: str = Field(..., min_length=3, max_length=6000)
    lang: Literal["en", "hi"] = "en"
    source: Literal["manual_text", "android_sms"] = "manual_text"
    allow_network_link_check: bool = True


class LinkScanIn(BaseModel):
    url: str = Field(..., min_length=4, max_length=2000)
    lang: Literal["en", "hi"] = "en"
    allow_network_link_check: bool = True


class LinkCheckOut(BaseModel):
    url: str
    url_hash: str
    canonical_domain: str
    scheme_is_http: bool
    is_shortener: bool
    is_ip_literal: bool
    is_punycode: bool
    suspicious_tld: bool
    lookalike_target: Optional[str] = None
    suspicious_keywords: list[str]
    domain_age_days: Optional[int] = None
    redirect_chain: list[str]
    reputation_source: str
    reputation_verdict: str
    ssrf_blocked: bool
    ssrf_reason: Optional[str] = None
    link_score: int


class ScanResultOut(BaseModel):
    scan_id: Optional[str] = None
    persisted: bool = False
    masked_text: str
    masked_counts: dict[str, int]
    extracted_entities: dict
    links: list[LinkCheckOut]
    total_score: int = Field(..., ge=0, le=100)
    level: RiskLevel
    scam_type: str
    reasons_en: list[str]
    reasons_hi: list[str]
    action_en: str
    action_hi: str
    ai_used: bool
    ai_fallback_reason: Optional[str] = None
    rules_score: int
    link_score: int
    community_score: int
    ai_score: Optional[int] = None
    created_at: datetime


class ScanHistoryItem(BaseModel):
    id: str
    source: str
    masked_content: str
    total_score: int
    level: RiskLevel
    scam_type: str
    ai_used: bool
    created_at: datetime
    expires_at: Optional[datetime] = None


class QuickQuestionsIn(BaseModel):
    link_url: Optional[str] = Field(default=None, max_length=2000)
    scan_id: Optional[str] = None
    base_risk_score: int = Field(default=0, ge=0, le=100)
    promised_reward_job_refund: bool
    asked_pay_or_otp: bool
    rushed_or_threatened: bool
    lang: Literal["en", "hi"] = "en"


class QuickQuestionsOut(BaseModel):
    caution_level: RiskLevel
    combined_score: int
    title_en: str
    title_hi: str
    message_en: str
    message_hi: str
    points_awarded: int
    credit_note: str
    requires_sign_in_to_save: bool


class CreditEntryOut(BaseModel):
    id: str
    points: int
    reason: str
    unique_link_hash: str
    created_at: datetime


class CreditSummaryOut(BaseModel):
    total_points: int
    earned_today: int
    daily_limit: int
    no_cash_value_notice: str
    history: list[CreditEntryOut]


class AssistantAskIn(BaseModel):
    question: str = Field(..., min_length=2, max_length=1200)
    lang: Literal["en", "hi"] = "en"
    context_summary: Optional[str] = Field(default=None, max_length=1000)


class AssistantAskOut(BaseModel):
    reply: str
    lang: Literal["en", "hi"]
    ai_used: bool
    ai_fallback_reason: Optional[str] = None
    safety_note: str
