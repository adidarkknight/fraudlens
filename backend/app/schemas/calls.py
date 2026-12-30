from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

from app.models.entities import RiskLevel


class CallLookupOut(BaseModel):
    number_e164: str
    risk_level: RiskLevel
    risk_score: int = Field(..., ge=0, le=100)
    matched_prefix: Optional[str] = None
    region_reported: Optional[str] = None
    region_disclaimer: str = "Reported region from known scam reports only — never live caller location."
    report_count: int = 0
    tags: list[str] = Field(default_factory=list)
    reasons_en: list[str] = Field(default_factory=list)
    reasons_hi: list[str] = Field(default_factory=list)
    is_demo: bool = False
    found_in_db: bool = False


class OfflineCacheNumber(BaseModel):
    number_e164: str
    risk_level: RiskLevel
    region_reported: Optional[str] = None
    report_count: int
    tags: list[str]
    is_demo: bool


class OfflineCallCacheOut(BaseModel):
    generated_at: datetime
    flagged_prefixes: list[str]
    numbers: list[OfflineCacheNumber]
    demo_note: str


class CallEventIn(BaseModel):
    number: str = Field(..., min_length=4, max_length=24)
    risk_level: RiskLevel = RiskLevel.LOW
    user_action: Literal["notified", "blocked_next", "reported", "dismissed", "allowed"] = "notified"


class CallEventOut(BaseModel):
    id: str
    number_e164: str
    risk_level: RiskLevel
    user_action: str
    created_at: datetime


class CallReportIn(BaseModel):
    number: str = Field(..., min_length=4, max_length=24)
    category: str = Field(default="scam_call", min_length=2, max_length=60)
    region_reported: Optional[str] = Field(default=None, max_length=100)
    description: Optional[str] = Field(default=None, max_length=500)
