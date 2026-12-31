from __future__ import annotations

import uuid
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import enforce_rate_limit, get_optional_user
from app.models.entities import DemoAlert, User

router = APIRouter(prefix="/demo-alerts", tags=["Simulated Demo Alerts"], dependencies=[Depends(enforce_rate_limit)])


class DemoAlertIn(BaseModel):
    feature_key: str = Field(..., min_length=2, max_length=64)
    title: str = Field(..., min_length=2, max_length=180)
    severity: Literal["low", "medium", "high"] = "high"


class DemoAlertOut(BaseModel):
    id: str
    feature_key: str
    title: str
    severity: str
    is_demo: bool = True
    created_at: datetime


@router.post("", response_model=DemoAlertOut, status_code=status.HTTP_201_CREATED, summary="Log a simulated Device Protection demo alert (isolated from real Alert analytics)")
def create_demo_alert(
    payload: DemoAlertIn,
    current_user: Annotated[User | None, Depends(get_optional_user)],
    db: Annotated[Session, Depends(get_db)],
) -> DemoAlertOut:
    rec = DemoAlert(
        id=str(uuid.uuid4()),
        user_id=current_user.id if current_user else None,
        feature_key=payload.feature_key.strip()[:64],
        title=payload.title.strip()[:180],
        severity=payload.severity,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return DemoAlertOut(
        id=rec.id,
        feature_key=rec.feature_key,
        title=rec.title,
        severity=rec.severity,
        is_demo=True,
        created_at=rec.created_at,
    )


@router.get("", response_model=list[DemoAlertOut], summary="List recent simulated demo alerts (never mixed into real detections)")
def list_demo_alerts(
    db: Annotated[Session, Depends(get_db)],
) -> list[DemoAlertOut]:
    rows = db.query(DemoAlert).order_by(DemoAlert.created_at.desc()).limit(25).all()
    return [
        DemoAlertOut(
            id=r.id,
            feature_key=r.feature_key,
            title=r.title,
            severity=r.severity,
            is_demo=True,
            created_at=r.created_at,
        )
        for r in rows
    ]


@router.delete("", status_code=status.HTTP_204_NO_CONTENT, summary="Clear simulated demo alert log")
def clear_demo_alerts(db: Annotated[Session, Depends(get_db)]) -> None:
    db.query(DemoAlert).delete()
    db.commit()
