from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

from app.models.entities import AlertSeverity, AlertStatus, RiskLevel


# ── Trusted Contacts & SOS ───────────────────────────────────────────────────
class TrustedContactIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    phone: str = Field(..., min_length=6, max_length=24)
    channel: Literal["sms", "whatsapp"] = "sms"


class TrustedContactOut(BaseModel):
    id: str
    name: str
    phone_masked: str
    channel: str
    created_at: datetime


class SosAlertIn(BaseModel):
    include_location: bool = False
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    note: Optional[str] = Field(default=None, max_length=300)


class SosAlertOut(BaseModel):
    recorded: bool
    helpline: str = "1930"
    contacts_notified_count: int
    delivery_status: str
    location_included: bool
    message: str


# ── Incident Reports (PDF Builder) ───────────────────────────────────────────
class IncidentReportIn(BaseModel):
    incident_time: datetime
    amount_inr: Optional[float] = Field(default=None, ge=0, le=1_000_000_000)
    txn_id: Optional[str] = Field(default=None, max_length=100)
    suspect_numbers: list[str] = Field(default_factory=list, max_length=10)
    suspect_links: list[str] = Field(default_factory=list, max_length=10)
    notes: Optional[str] = Field(default=None, max_length=2000)
    evidence_refs: list[str] = Field(default_factory=list, max_length=10)


class IncidentReportStatusIn(BaseModel):
    status: Literal["draft", "bank_called", "called_1930", "filed_portal", "closed"]
    ack_number: Optional[str] = Field(default=None, max_length=64)


class IncidentReportOut(BaseModel):
    id: str
    incident_time: datetime
    amount_inr: Optional[float] = None
    suspect_numbers: list[str]
    suspect_links: list[str]
    evidence_refs: list[str]
    status: str = "draft"
    ack_number: Optional[str] = None
    pdf_url: str
    official_portal: str = "https://cybercrime.gov.in"
    disclaimer: str = "Generated PDF is NOT submitted to the government automatically."
    created_at: datetime


# ── Analyst Alerts ───────────────────────────────────────────────────────────
class AlertOut(BaseModel):
    id: str
    scan_id: Optional[str] = None
    severity: AlertSeverity
    status: AlertStatus
    assigned_to: Optional[str] = None
    scam_type: str
    masked_summary: str
    reasons: dict
    is_demo: bool
    created_at: datetime
    updated_at: datetime


class AlertUpdateIn(BaseModel):
    status: Optional[AlertStatus] = None
    assigned_to: Optional[str] = Field(default=None, max_length=36)


class AlertStatsOut(BaseModel):
    total: int
    by_severity: dict[str, int]
    by_status: dict[str, int]
    by_scam_type: dict[str, int]
    demo_count: int


# ── Admin CRUD ───────────────────────────────────────────────────────────────
class AdminNumberIn(BaseModel):
    number: str = Field(..., min_length=4, max_length=24)
    risk_level: RiskLevel = RiskLevel.HIGH
    region_reported: Optional[str] = Field(default=None, max_length=120)
    tags: list[str] = Field(default_factory=list, max_length=10)


class AdminNumberOut(BaseModel):
    id: str
    number_e164: str
    risk_level: RiskLevel
    region_reported: Optional[str] = None
    report_count: int
    tags: list[str]
    is_demo: bool


# ── News Portal ──────────────────────────────────────────────────────────────
class NewsItemOut(BaseModel):
    id: str
    title: str
    source_name: str
    source_url: str
    published_at: datetime
    summary_en: str
    summary_hi: Optional[str] = None
