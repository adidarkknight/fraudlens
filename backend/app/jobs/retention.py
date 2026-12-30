from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.entities import CallEvent, Scan

logger = logging.getLogger(__name__)


def purge_expired_records(db: Session, retention_days: int | None = None) -> dict:
    """Erase expired scans and aged call events per DPDP purpose-limited retention policy."""
    settings = get_settings()
    days = max(1, retention_days if retention_days is not None else settings.data_retention_days)
    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(days=days)

    deleted_scans = (
        db.query(Scan)
        .filter((Scan.expires_at.is_not(None) & (Scan.expires_at < now)) | (Scan.created_at < cutoff))
        .delete(synchronize_session=False)
    )
    deleted_calls = (
        db.query(CallEvent)
        .filter(CallEvent.created_at < cutoff)
        .delete(synchronize_session=False)
    )
    db.commit()
    summary = {
        "retention_days": days,
        "deleted_scans": int(deleted_scans),
        "deleted_call_events": int(deleted_calls),
        "purged_at": now.isoformat(),
    }
    logger.info("DPDP retention purge complete: %s", summary)
    return summary
