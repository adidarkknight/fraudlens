from __future__ import annotations

import ipaddress
import uuid
from datetime import datetime, timezone
from typing import Annotated, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.crypto import sha256_hex
from app.core.database import get_db
from app.core.security import enforce_rate_limit, get_optional_user
from app.models.entities import CommunityReport, User
from app.services.masking import mask_sensitive_data

router = APIRouter(prefix="/network", tags=["IP Flagging & Network Safety"], dependencies=[Depends(enforce_rate_limit)])


def _extract_client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for", "").strip()
    if fwd:
        first = fwd.split(",")[0].strip()
        if first:
            return first
    if request.client and request.client.host:
        return request.client.host
    return "127.0.0.1"


def _mask_ip(raw_ip: str) -> str:
    try:
        addr = ipaddress.ip_address(raw_ip.strip())
        if isinstance(addr, ipaddress.IPv4Address):
            parts = raw_ip.strip().split(".")
            return f"{parts[0]}.{parts[1]}.*.*"
        # IPv6: keep first 2 groups
        parts = addr.exploded.split(":")
        return f"{parts[0]}:{parts[1]}:*:*"
    except ValueError:
        return "invalid"


class IpCheckOut(BaseModel):
    masked_ip: str
    ip_hash_short: str
    is_private_or_local: bool
    flagged: bool
    report_count: int
    risk_level: str
    linked_numbers: list[str]
    note: str
    checked_at: datetime


class ReportIpIn(BaseModel):
    ip: Optional[str] = Field(default=None, max_length=64)
    category: str = Field(default="suspicious_ip", max_length=50)
    linked_number: Optional[str] = Field(default=None, max_length=24)
    description: Optional[str] = Field(default=None, max_length=400)


@router.get("/ip-check", response_model=IpCheckOut, summary="Check current or supplied IP address against FraudLens community flags")
def check_ip(
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    ip: Optional[str] = Query(default=None, max_length=64),
) -> IpCheckOut:
    raw = ip.strip() if ip and ip.strip() else _extract_client_ip(request)
    try:
        addr = ipaddress.ip_address(raw)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Please enter a valid IPv4 or IPv6 address.") from exc

    masked = _mask_ip(str(addr))
    ip_hash = sha256_hex(f"ip:{addr}")
    reports = (
        db.query(CommunityReport)
        .filter(CommunityReport.target_type == "ip_hash", CommunityReport.target_value == ip_hash)
        .all()
    )
    count = len(reports)
    linked_nums = sorted(
        {
            r.category.split("|num:", 1)[1]
            for r in reports
            if "|num:" in (r.category or "")
        }
    )[:5]

    risk_level = "high" if count >= 3 else "medium" if count >= 1 else "low"
    return IpCheckOut(
        masked_ip=masked,
        ip_hash_short=ip_hash[:12],
        is_private_or_local=bool(addr.is_private or addr.is_loopback),
        flagged=count > 0,
        report_count=count,
        risk_level=risk_level,
        linked_numbers=linked_nums,
        note=(
            "IP addresses are masked and hashed before storage. Standard cellular calls do not expose "
            "a caller's IP address; IP checks apply to web visits, suspicious links, VoIP/email headers, and user reports."
        ),
        checked_at=datetime.now(timezone.utc),
    )


@router.post("/report-ip", response_model=IpCheckOut, status_code=status.HTTP_201_CREATED, summary="Flag a suspicious IP address (stored hashed & masked)")
def report_ip(
    payload: ReportIpIn,
    request: Request,
    current_user: Annotated[User | None, Depends(get_optional_user)],
    db: Annotated[Session, Depends(get_db)],
) -> IpCheckOut:
    raw = payload.ip.strip() if payload.ip and payload.ip.strip() else _extract_client_ip(request)
    try:
        addr = ipaddress.ip_address(raw)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Please enter a valid IPv4 or IPv6 address.") from exc

    ip_hash = sha256_hex(f"ip:{addr}")
    cat = payload.category.strip()[:30]
    if payload.linked_number and payload.linked_number.strip():
        clean_num = "".join(ch for ch in payload.linked_number.strip() if ch.isdigit() or ch == "+")[:16]
        if clean_num:
            cat = f"{cat}|num:{clean_num}"

    masked_desc = mask_sensitive_data(payload.description).masked_text if payload.description else None
    db.add(
        CommunityReport(
            id=str(uuid.uuid4()),
            user_id=current_user.id if current_user else None,
            target_type="ip_hash",
            target_value=ip_hash,
            category=cat,
            description_masked=masked_desc,
            status="pending",
            is_demo=False,
        )
    )
    db.commit()
    return check_ip(request=request, db=db, ip=str(addr))
