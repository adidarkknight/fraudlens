from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.entities import JSONType


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _uuid_str() -> str:
    return str(uuid.uuid4())


class MtDataset(Base):
    __tablename__ = "mt_datasets"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    source: Mapped[str] = mapped_column(String(40), nullable=False, default="synthetic_generated")
    is_synthetic: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    seed: Mapped[Optional[int]] = mapped_column(Integer)
    description: Mapped[Optional[str]] = mapped_column(Text)
    column_mapping: Mapped[Optional[dict]] = mapped_column(JSONType)
    account_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    transfer_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_by: Mapped[Optional[str]] = mapped_column(String(36))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


class MtAccount(Base):
    __tablename__ = "mt_accounts"
    __table_args__ = (UniqueConstraint("dataset_id", "account_key", name="uq_mt_account_dataset_key"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    dataset_id: Mapped[str] = mapped_column(String(36), ForeignKey("mt_datasets.id", ondelete="CASCADE"), nullable=False, index=True)
    account_key: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    account_type: Mapped[str] = mapped_column(String(40), nullable=False, default="retail")
    baseline_daily_tx: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)
    baseline_daily_amount: Mapped[float] = mapped_column(Float, nullable=False, default=1500.0)
    region: Mapped[Optional[str]] = mapped_column(String(80))
    # Held-out evaluation metadata ONLY — never fed into detection rules or ML features.
    label_is_mule: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    pattern_tag: Mapped[Optional[str]] = mapped_column(String(64))
    is_test: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, index=True)


class MtDevice(Base):
    __tablename__ = "mt_devices"
    __table_args__ = (UniqueConstraint("dataset_id", "device_key", "account_key", name="uq_mt_device_acct"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    dataset_id: Mapped[str] = mapped_column(String(36), ForeignKey("mt_datasets.id", ondelete="CASCADE"), nullable=False, index=True)
    device_key: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    account_key: Mapped[str] = mapped_column(String(80), nullable=False, index=True)


class MtBeneficiary(Base):
    __tablename__ = "mt_beneficiaries"
    __table_args__ = (UniqueConstraint("dataset_id", "beneficiary_key", "account_key", name="uq_mt_benef_acct"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    dataset_id: Mapped[str] = mapped_column(String(36), ForeignKey("mt_datasets.id", ondelete="CASCADE"), nullable=False, index=True)
    beneficiary_key: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    account_key: Mapped[str] = mapped_column(String(80), nullable=False, index=True)


class MtTransfer(Base):
    __tablename__ = "mt_transfers"
    __table_args__ = (UniqueConstraint("dataset_id", "tx_key", name="uq_mt_tx_dataset_key"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    dataset_id: Mapped[str] = mapped_column(String(36), ForeignKey("mt_datasets.id", ondelete="CASCADE"), nullable=False, index=True)
    tx_key: Mapped[str] = mapped_column(String(80), nullable=False)
    src_account: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    dst_account: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    amount_inr: Mapped[float] = mapped_column(Float, nullable=False)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    channel: Mapped[str] = mapped_column(String(32), nullable=False, default="UPI")
    device_key: Mapped[Optional[str]] = mapped_column(String(80))
    beneficiary_key: Mapped[Optional[str]] = mapped_column(String(80))
    is_baseline_period: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class MtAlert(Base):
    __tablename__ = "mt_alerts"
    __table_args__ = (UniqueConstraint("dataset_id", "account_key", name="uq_mt_alert_dataset_acct"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    dataset_id: Mapped[str] = mapped_column(String(36), ForeignKey("mt_datasets.id", ondelete="CASCADE"), nullable=False, index=True)
    account_key: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    risk_score: Mapped[float] = mapped_column(Float, nullable=False)
    severity: Mapped[str] = mapped_column(String(16), nullable=False)  # high | medium | low
    flagged: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, index=True)
    detector_used: Mapped[str] = mapped_column(String(32), nullable=False, default="rules_graph")
    signals: Mapped[dict] = mapped_column(JSONType, nullable=False, default=dict)
    reasons_en: Mapped[list] = mapped_column(JSONType, nullable=False, default=list)
    reasons_hi: Mapped[list] = mapped_column(JSONType, nullable=False, default=list)
    supporting_tx_keys: Mapped[list] = mapped_column(JSONType, nullable=False, default=list)
    trail_events: Mapped[list] = mapped_column(JSONType, nullable=False, default=list)
    review_status: Mapped[str] = mapped_column(String(24), nullable=False, default="needs_review")
    analyst_notes: Mapped[Optional[str]] = mapped_column(Text)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)


class MtReviewNote(Base):
    __tablename__ = "mt_review_notes"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    alert_id: Mapped[str] = mapped_column(String(36), ForeignKey("mt_alerts.id", ondelete="CASCADE"), nullable=False, index=True)
    actor_id: Mapped[Optional[str]] = mapped_column(String(36))
    actor_role: Mapped[str] = mapped_column(String(32), nullable=False, default="admin")
    status_set: Mapped[str] = mapped_column(String(24), nullable=False)
    note: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)


class MtEvalRun(Base):
    __tablename__ = "mt_eval_runs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid_str)
    dataset_id: Mapped[str] = mapped_column(String(36), ForeignKey("mt_datasets.id", ondelete="CASCADE"), nullable=False, index=True)
    active_detector: Mapped[str] = mapped_column(String(32), nullable=False, default="rules_graph")
    rules_metrics: Mapped[dict] = mapped_column(JSONType, nullable=False, default=dict)
    baseline_metrics: Mapped[dict] = mapped_column(JSONType, nullable=False, default=dict)
    ml_metrics: Mapped[Optional[dict]] = mapped_column(JSONType)
    ml_beat_rules: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    test_account_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    train_account_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    threshold_rule: Mapped[float] = mapped_column(Float, nullable=False, default=50.0)
    threshold_baseline_amount: Mapped[float] = mapped_column(Float, nullable=False, default=50000.0)
    notes: Mapped[Optional[str]] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
