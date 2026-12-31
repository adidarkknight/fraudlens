from __future__ import annotations

import enum
import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

# Native JSONB on PostgreSQL, standard JSON on SQLite for local dev/tests.
JSONType = JSON().with_variant(JSONB(), "postgresql")


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _uuid_str() -> str:
    return str(uuid.uuid4())


class UserRole(str, enum.Enum):
    USER = "user"
    ANALYST = "analyst"
    ADMIN = "admin"


class ConsentScope(str, enum.Enum):
    SMS_UNKNOWN_CHECK = "sms_unknown_check"
    CALL_SCREENING = "call_screening"
    GMAIL_SCAN = "gmail_scan"
    SOS_LOCATION = "sos_location"
    ANALYST_SHARE = "analyst_share"


class ConsentState(str, enum.Enum):
    ASK = "ask"
    ALWAYS = "always"
    DENIED = "denied"
    REVOKED = "revoked"


class ScanSource(str, enum.Enum):
    MANUAL_TEXT = "manual_text"
    MANUAL_LINK = "manual_link"
    ANDROID_SMS = "android_sms"
    GMAIL = "gmail"


class RiskLevel(str, enum.Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


class AlertSeverity(str, enum.Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


class AlertStatus(str, enum.Enum):
    NEW = "new"
    REVIEWING = "reviewing"
    CONFIRMED = "confirmed"
    FALSE_POSITIVE = "false_positive"


# 1. Users
class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    firebase_uid: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    email_masked: Mapped[Optional[str]] = mapped_column(String(255))
    email_encrypted: Mapped[Optional[str]] = mapped_column(Text)
    phone_masked: Mapped[Optional[str]] = mapped_column(String(64))
    phone_encrypted: Mapped[Optional[str]] = mapped_column(Text)
    role: Mapped[UserRole] = mapped_column(Enum(UserRole, name="user_role"), default=UserRole.USER, nullable=False)
    lang: Mapped[str] = mapped_column(String(5), default="en", nullable=False)
    theme: Mapped[str] = mapped_column(String(10), default="system", nullable=False)
    display_name: Mapped[Optional[str]] = mapped_column(String(120))
    city: Mapped[Optional[str]] = mapped_column(String(100))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)
    deleted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))

    consents: Mapped[list[Consent]] = relationship(back_populates="user", cascade="all, delete-orphan")
    trusted_contacts: Mapped[list[TrustedContact]] = relationship(back_populates="user", cascade="all, delete-orphan")
    scans: Mapped[list[Scan]] = relationship(back_populates="user", cascade="all, delete-orphan")


# 2. Consents
class Consent(Base):
    __tablename__ = "consents"
    __table_args__ = (UniqueConstraint("user_id", "scope", name="uq_consent_user_scope"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    scope: Mapped[ConsentScope] = mapped_column(Enum(ConsentScope, name="consent_scope"), nullable=False)
    state: Mapped[ConsentState] = mapped_column(Enum(ConsentState, name="consent_state"), default=ConsentState.DENIED, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    user: Mapped[User] = relationship(back_populates="consents")


# 3. Trusted Contacts
class TrustedContact(Base):
    __tablename__ = "trusted_contacts"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    phone_masked: Mapped[str] = mapped_column(String(64), nullable=False)
    phone_encrypted: Mapped[str] = mapped_column(Text, nullable=False)
    channel: Mapped[str] = mapped_column(String(20), default="sms", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    user: Mapped[User] = relationship(back_populates="trusted_contacts")


# 4. Scans (masked content only — never full email bodies or saved-contact SMS)
class Scan(Base):
    __tablename__ = "scans"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    source: Mapped[ScanSource] = mapped_column(Enum(ScanSource, name="scan_source"), nullable=False)
    lang: Mapped[str] = mapped_column(String(5), default="en", nullable=False)
    masked_content: Mapped[str] = mapped_column(Text, nullable=False)
    content_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    extracted_entities: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False, index=True)
    expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), index=True)

    user: Mapped[User] = relationship(back_populates="scans")
    risk_result: Mapped[Optional[RiskResult]] = relationship(back_populates="scan", uselist=False, cascade="all, delete-orphan")


# 5. Risk Results
class RiskResult(Base):
    __tablename__ = "risk_results"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    scan_id: Mapped[str] = mapped_column(String(36), ForeignKey("scans.id", ondelete="CASCADE"), unique=True, nullable=False)
    total_score: Mapped[int] = mapped_column(Integer, nullable=False)
    level: Mapped[RiskLevel] = mapped_column(Enum(RiskLevel, name="risk_level"), nullable=False, index=True)
    scam_type: Mapped[str] = mapped_column(String(80), nullable=False, default="unknown")
    reasons: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    action_en: Mapped[str] = mapped_column(Text, nullable=False)
    action_hi: Mapped[str] = mapped_column(Text, nullable=False)
    ai_used: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    ai_fallback_reason: Mapped[Optional[str]] = mapped_column(String(255))
    rules_score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    link_score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    community_score: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    ai_score: Mapped[Optional[int]] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    scan: Mapped[Scan] = relationship(back_populates="risk_result")


# 6. Links
class LinkRecord(Base):
    __tablename__ = "links"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    url_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    canonical_domain: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    domain_age_days: Mapped[Optional[int]] = mapped_column(Integer)
    lookalike_target: Mapped[Optional[str]] = mapped_column(String(255))
    is_shortener: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    redirect_chain: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    reputation_source: Mapped[Optional[str]] = mapped_column(String(40))
    reputation_verdict: Mapped[str] = mapped_column(String(40), default="unchecked", nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    last_checked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


# 7. Phone Numbers (reported scam regions only — never live location)
class PhoneNumberRecord(Base):
    __tablename__ = "phone_numbers"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    number_e164: Mapped[str] = mapped_column(String(20), unique=True, nullable=False, index=True)
    prefix: Mapped[str] = mapped_column(String(10), nullable=False, index=True)
    region_reported: Mapped[Optional[str]] = mapped_column(String(120))
    risk_level: Mapped[RiskLevel] = mapped_column(Enum(RiskLevel, name="phone_risk_level"), default=RiskLevel.LOW, nullable=False, index=True)
    report_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    tags: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)


# 8. Call Events
class CallEvent(Base):
    __tablename__ = "call_events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    number_e164: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    risk_level: Mapped[RiskLevel] = mapped_column(Enum(RiskLevel, name="call_risk_level"), default=RiskLevel.LOW, nullable=False)
    user_action: Mapped[str] = mapped_column(String(32), default="notified", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


# 9. Community Reports
class CommunityReport(Base):
    __tablename__ = "community_reports"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    user_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"), index=True)
    target_type: Mapped[str] = mapped_column(String(20), nullable=False, index=True)  # number | domain | upi | message
    target_value: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(80), nullable=False)
    description_masked: Mapped[Optional[str]] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(24), default="pending", nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


# 10. Incident Reports (downloadable PDF — never claimed submitted to govt)
class IncidentReport(Base):
    __tablename__ = "incident_reports"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    incident_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    amount_inr: Mapped[Optional[float]] = mapped_column(Numeric(12, 2))
    txn_id_encrypted: Mapped[Optional[str]] = mapped_column(Text)
    suspect_numbers: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    suspect_links: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    notes_masked: Mapped[Optional[str]] = mapped_column(Text)
    evidence_refs: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="draft", nullable=False)
    ack_number: Mapped[Optional[str]] = mapped_column(String(64))
    pdf_generated_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


# 11. Alerts (analyst dashboard)
class Alert(Base):
    __tablename__ = "alerts"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    scan_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("scans.id", ondelete="SET NULL"), index=True)
    severity: Mapped[AlertSeverity] = mapped_column(Enum(AlertSeverity, name="alert_severity"), nullable=False, index=True)
    status: Mapped[AlertStatus] = mapped_column(Enum(AlertStatus, name="alert_status"), default=AlertStatus.NEW, nullable=False, index=True)
    assigned_to: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"))
    scam_type: Mapped[str] = mapped_column(String(80), default="unknown", nullable=False)
    masked_summary: Mapped[str] = mapped_column(Text, nullable=False)
    reasons: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False, index=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)


# 12. Credit Ledger (once per unique link, zero cash value)
class CreditLedgerEntry(Base):
    __tablename__ = "credit_ledger"
    __table_args__ = (
        UniqueConstraint("user_id", "unique_link_hash", name="uq_credit_user_link"),
        Index("ix_credit_user_created", "user_id", "created_at"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    unique_link_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    points: Mapped[int] = mapped_column(Integer, nullable=False)
    reason: Mapped[str] = mapped_column(String(120), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


# 13. News (real RSS/licensed feeds only — never invented)
class NewsItem(Base):
    __tablename__ = "news"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    source_name: Mapped[str] = mapped_column(String(120), nullable=False)
    source_url: Mapped[str] = mapped_column(String(500), unique=True, nullable=False)
    published_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    summary_en: Mapped[str] = mapped_column(Text, nullable=False)
    summary_hi: Mapped[Optional[str]] = mapped_column(Text)
    fetched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


# 14. Audit Logs
class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    actor_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"), index=True)
    actor_role: Mapped[str] = mapped_column(String(20), nullable=False)
    action: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    target_type: Mapped[str] = mapped_column(String(40), nullable=False)
    target_id: Mapped[Optional[str]] = mapped_column(String(64))
    details: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False, index=True)


# Supporting: Gmail Connections (encrypted tokens, gmail.readonly only)
class GmailConnection(Base):
    __tablename__ = "gmail_connections"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    email_masked: Mapped[Optional[str]] = mapped_column(String(255))
    access_token_encrypted: Mapped[Optional[str]] = mapped_column(Text)
    refresh_token_encrypted: Mapped[Optional[str]] = mapped_column(Text)
    scopes: Mapped[str] = mapped_column(String(255), default="https://www.googleapis.com/auth/gmail.readonly", nullable=False)
    scan_mode: Mapped[str] = mapped_column(String(20), default="selected", nullable=False)  # selected | periodic
    status: Mapped[str] = mapped_column(String(32), default="disconnected", nullable=False)  # connected | reconnect_required | disconnected
    share_link_count_consent: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    last_sync_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)


# Supporting: Quick Questions Answers
class LinkQuestionAnswer(Base):
    __tablename__ = "link_question_answers"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    scan_id: Mapped[str] = mapped_column(String(36), ForeignKey("scans.id", ondelete="CASCADE"), nullable=False, index=True)
    link_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    answers: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
    caution_level: Mapped[RiskLevel] = mapped_column(Enum(RiskLevel, name="caution_level"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


# Supporting: FCM Device Tokens
class FcmToken(Base):
    __tablename__ = "fcm_tokens"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    token_encrypted: Mapped[str] = mapped_column(Text, nullable=False)
    platform: Mapped[str] = mapped_column(String(20), default="android", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


# Supporting: Family Protect Links (consent-based high-risk alerts between family members)
class FamilyLink(Base):
    __tablename__ = "family_links"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    inviter_user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    inviter_label: Mapped[str] = mapped_column(String(120), default="Family member", nullable=False)
    invitee_user_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"), index=True)
    invitee_email_masked: Mapped[str] = mapped_column(String(255), nullable=False)
    invitee_email_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    invite_code: Mapped[str] = mapped_column(String(16), unique=True, nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(24), default="pending", nullable=False)  # pending | accepted | removed
    consent_share_high_risk: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    accepted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))


# Supporting: Family Protect Alerts (consented masked high-risk notifications only)
class FamilyAlert(Base):
    __tablename__ = "family_alerts"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    family_link_id: Mapped[str] = mapped_column(String(36), ForeignKey("family_links.id", ondelete="CASCADE"), nullable=False, index=True)
    recipient_user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    member_label: Mapped[str] = mapped_column(String(120), nullable=False)
    scan_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("scans.id", ondelete="SET NULL"))
    scam_type: Mapped[str] = mapped_column(String(80), nullable=False)
    risk_score: Mapped[int] = mapped_column(Integer, nullable=False)
    masked_summary: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False, index=True)


# Supporting: Separate Demo Alerts table (strictly isolated from real Alert analytics)
class DemoAlert(Base):
    __tablename__ = "demo_alerts"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    user_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"), index=True)
    feature_key: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    severity: Mapped[str] = mapped_column(String(16), default="high", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False, index=True)


# Supporting: Encrypted Voice Messages for Ask FraudLens (strictly owner-scoped)
class VoiceMessage(Base):
    __tablename__ = "voice_messages"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    lang: Mapped[str] = mapped_column(String(5), default="en", nullable=False)
    user_audio_mime: Mapped[str] = mapped_column(String(64), default="audio/webm", nullable=False)
    user_audio_encrypted: Mapped[str] = mapped_column(Text, nullable=False)
    transcript_masked: Mapped[str] = mapped_column(Text, nullable=False)
    reply_text: Mapped[str] = mapped_column(Text, nullable=False)
    reply_audio_mime: Mapped[Optional[str]] = mapped_column(String(64))
    reply_audio_encrypted: Mapped[Optional[str]] = mapped_column(Text)
    ai_used: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False, index=True)


# Supporting: Gmail Seen Messages (prevents scanning the same email twice; stores hash only)
class GmailSeenMessage(Base):
    __tablename__ = "gmail_seen_messages"
    __table_args__ = (UniqueConstraint("user_id", "message_id_hash", name="uq_gmail_seen_user_msg"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    message_id_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


# Supporting: Gmail Fraud Alerts (stores alert metadata only — never whole email bodies)
class GmailFraudAlert(Base):
    __tablename__ = "gmail_fraud_alerts"
    __table_args__ = (UniqueConstraint("user_id", "gmail_message_id_hash", name="uq_gmail_alert_user_msg"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    gmail_message_id_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    sender_display: Mapped[str] = mapped_column(String(200), default="", nullable=False)
    sender_email: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    subject: Mapped[str] = mapped_column(String(300), default="", nullable=False)
    to_recipients: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    cc_recipients: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    received_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    risk_score: Mapped[int] = mapped_column(Integer, nullable=False)
    risk_level: Mapped[str] = mapped_column(String(16), nullable=False, index=True)  # low | medium | high
    scam_type: Mapped[str] = mapped_column(String(80), default="email_phishing", nullable=False)
    suspicious_items: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    reasons_en: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    reasons_hi: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    what_could_happen_en: Mapped[str] = mapped_column(Text, default="", nullable=False)
    what_could_happen_hi: Mapped[str] = mapped_column(Text, default="", nullable=False)
    recommended_actions_en: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    recommended_actions_hi: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    unreadable_parts: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    link_hashes: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
    user_feedback: Mapped[Optional[str]] = mapped_column(String(20))  # correct | false_alarm
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False, index=True)
