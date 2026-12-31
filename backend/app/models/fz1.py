from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import Boolean, DateTime, Float, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.entities import JSONType


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _uuid_str() -> str:
    return str(uuid.uuid4())


class Fz1IngestedEvent(Base):
    __tablename__ = "fz1_ingested_events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    user_key: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    source_type: Mapped[str] = mapped_column(String(24), nullable=False, default="eml")  # eml | message | fixture
    subject: Mapped[Optional[str]] = mapped_column(String(255))
    sender_masked: Mapped[Optional[str]] = mapped_column(String(200))
    language: Mapped[str] = mapped_column(String(10), nullable=False, default="en")  # en | hi | mr
    extracted_urls: Mapped[list] = mapped_column(JSONType, nullable=False, default=list)
    decoded_qr_urls: Mapped[list] = mapped_column(JSONType, nullable=False, default=list)
    resolved_destinations: Mapped[list] = mapped_column(JSONType, nullable=False, default=list)
    inline_image_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    attachment_image_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    email_header_signals: Mapped[dict] = mapped_column(JSONType, nullable=False, default=dict)
    ml_score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    ml_reasons_en: Mapped[list] = mapped_column(JSONType, nullable=False, default=list)
    ml_reasons_hi: Mapped[list] = mapped_column(JSONType, nullable=False, default=list)
    severity: Mapped[str] = mapped_column(String(16), nullable=False, default="low")
    text_snippet_masked: Mapped[str] = mapped_column(Text, nullable=False, default="")
    sandbox_fixture_id: Mapped[Optional[str]] = mapped_column(String(80))
    processing_ms: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    is_synthetic: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    label_is_phishing: Mapped[Optional[bool]] = mapped_column(Boolean)
    event_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


class Fz1LoginLog(Base):
    __tablename__ = "fz1_login_logs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    run_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    user_key: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    city: Mapped[str] = mapped_column(String(80), nullable=False)
    country: Mapped[str] = mapped_column(String(60), nullable=False, default="IN")
    lat: Mapped[float] = mapped_column(Float, nullable=False)
    lon: Mapped[float] = mapped_column(Float, nullable=False)
    ip_masked: Mapped[str] = mapped_column(String(64), nullable=False)
    device_label: Mapped[str] = mapped_column(String(100), nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="success")
    is_anomaly: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, index=True)
    anomaly_types: Mapped[list] = mapped_column(JSONType, nullable=False, default=list)
    anomaly_reasons_en: Mapped[list] = mapped_column(JSONType, nullable=False, default=list)
    anomaly_reasons_hi: Mapped[list] = mapped_column(JSONType, nullable=False, default=list)
    travel_speed_kmh: Mapped[Optional[float]] = mapped_column(Float)
    label_is_attack: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    event_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)


class Fz1Incident(Base):
    __tablename__ = "fz1_incidents"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    user_key: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    title_en: Mapped[str] = mapped_column(String(255), nullable=False)
    title_hi: Mapped[str] = mapped_column(String(255), nullable=False)
    severity: Mapped[str] = mapped_column(String(16), nullable=False, default="medium")
    risk_score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    raw_alert_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    email_event_id: Mapped[Optional[str]] = mapped_column(String(36))
    login_log_id: Mapped[Optional[str]] = mapped_column(String(36))
    qr_destinations: Mapped[list] = mapped_column(JSONType, nullable=False, default=list)
    timeline: Mapped[list] = mapped_column(JSONType, nullable=False, default=list)
    explanation_en: Mapped[str] = mapped_column(Text, nullable=False)
    explanation_hi: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="open")  # open | investigating | confirmed | false_positive
    analyst_notes: Mapped[Optional[str]] = mapped_column(Text)
    sandbox_fixture_id: Mapped[Optional[str]] = mapped_column(String(80))
    window_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    window_end: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)


class Fz1Feedback(Base):
    __tablename__ = "fz1_feedback"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    event_id: Mapped[Optional[str]] = mapped_column(String(36), index=True)
    incident_id: Mapped[Optional[str]] = mapped_column(String(36), index=True)
    url_sample: Mapped[str] = mapped_column(Text, nullable=False)
    text_sample: Mapped[str] = mapped_column(Text, nullable=False, default="")
    analyst_label: Mapped[int] = mapped_column(Integer, nullable=False)  # 1 phishing | 0 benign
    note: Mapped[Optional[str]] = mapped_column(Text)
    actor_id: Mapped[Optional[str]] = mapped_column(String(36))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


class Fz1EvalRun(Base):
    __tablename__ = "fz1_eval_runs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    dataset_name: Mapped[str] = mapped_column(String(160), nullable=False)
    sample_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    precision: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    recall: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    false_positive_rate: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    f1: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    correlation_accuracy: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    avg_latency_ms: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    confusion: Mapped[dict] = mapped_column(JSONType, nullable=False, default=dict)
    model_version: Mapped[str] = mapped_column(String(64), nullable=False, default="v1")
    notes: Mapped[Optional[str]] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
