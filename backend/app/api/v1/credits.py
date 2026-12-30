from __future__ import annotations

from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.v1.scans import DAILY_CREDIT_LIMIT
from app.core.database import get_db
from app.core.security import enforce_rate_limit, get_current_user
from app.models.entities import CreditLedgerEntry, User
from app.schemas.scans import CreditEntryOut, CreditSummaryOut

router = APIRouter(prefix="/credits", tags=["Rewards & Credits"], dependencies=[Depends(enforce_rate_limit)])


@router.get("/summary", response_model=CreditSummaryOut, summary="Get non-cash awareness points summary and history")
def get_credit_summary(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> CreditSummaryOut:
    total = (
        db.query(func.coalesce(func.sum(CreditLedgerEntry.points), 0))
        .filter(CreditLedgerEntry.user_id == current_user.id)
        .scalar()
        or 0
    )
    start_of_day = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    earned_today = (
        db.query(func.coalesce(func.sum(CreditLedgerEntry.points), 0))
        .filter(
            CreditLedgerEntry.user_id == current_user.id,
            CreditLedgerEntry.created_at >= start_of_day,
        )
        .scalar()
        or 0
    )
    rows = (
        db.query(CreditLedgerEntry)
        .filter(CreditLedgerEntry.user_id == current_user.id)
        .order_by(CreditLedgerEntry.created_at.desc())
        .limit(50)
        .all()
    )
    return CreditSummaryOut(
        total_points=int(total),
        earned_today=int(earned_today),
        daily_limit=DAILY_CREDIT_LIMIT,
        no_cash_value_notice="FraudLens awareness points have no cash or monetary value.",
        history=[
            CreditEntryOut(
                id=r.id,
                points=r.points,
                reason=r.reason,
                unique_link_hash=r.unique_link_hash[:12] + "…",
                created_at=r.created_at,
            )
            for r in rows
        ],
    )
