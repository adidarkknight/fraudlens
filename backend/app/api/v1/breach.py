from __future__ import annotations

import hashlib
import re
from typing import Annotated, Optional
from urllib.parse import quote

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.core.config import get_settings
from app.core.crypto import mask_email
from app.core.security import enforce_rate_limit

router = APIRouter(prefix="/breach", tags=["Data Breach Check"], dependencies=[Depends(enforce_rate_limit)])

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class BreachCheckIn(BaseModel):
    email: str = Field(..., min_length=5, max_length=200)


class BreachItemOut(BaseModel):
    name: str
    breach_date: Optional[str] = None
    data_classes: list[str]
    description: str


class BreachCheckOut(BaseModel):
    email_masked: str
    source: str  # "have_i_been_pwned" | "demo_simulation"
    is_demo: bool
    breached: bool
    breach_count: int
    breaches: list[BreachItemOut]
    note: str


@router.post("/check", response_model=BreachCheckOut, summary="Check an email against Have I Been Pwned (server-side key, never stores email or collects passwords)")
async def check_email_breach(payload: BreachCheckIn) -> BreachCheckOut:
    email = payload.email.strip().lower()
    if not _EMAIL_RE.match(email):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Please enter a valid email address.")

    settings = get_settings()
    masked = mask_email(email) or email

    if not settings.hibp_configured:
        # Clearly labelled deterministic demo result when HIBP_API_KEY is not configured.
        digest = int(hashlib.sha256(email.encode("utf-8")).hexdigest()[:2], 16)
        demo_found = (digest % 2) == 0
        items = (
            [
                BreachItemOut(
                    name="DEMO — Sample E-Commerce Exposure",
                    breach_date="2024-06-15",
                    data_classes=["Email addresses", "Names", "Phone numbers"],
                    description="Simulated demo entry because HIBP_API_KEY is not configured on this server.",
                )
            ]
            if demo_found
            else []
        )
        return BreachCheckOut(
            email_masked=masked,
            source="demo_simulation",
            is_demo=True,
            breached=demo_found,
            breach_count=len(items),
            breaches=items,
            note="DEMO result: add HIBP_API_KEY in backend/.env for live Have I Been Pwned checks. We never store your email or ask for passwords or card numbers.",
        )

    url = f"https://haveibeenpwned.com/api/v3/breachedaccount/{quote(email)}?truncateResponse=false"
    headers = {
        "hibp-api-key": settings.hibp_api_key.strip(),
        "user-agent": "FraudLens-India/1.0",
    }
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(url, headers=headers)
        if resp.status_code == 404:
            return BreachCheckOut(
                email_masked=masked,
                source="have_i_been_pwned",
                is_demo=False,
                breached=False,
                breach_count=0,
                breaches=[],
                note="No known breaches found in Have I Been Pwned right now. Stay cautious and enable 2-step verification.",
            )
        if resp.status_code != 200:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Have I Been Pwned returned an error. Please try again later.",
            )
        raw_items = resp.json()
        breaches = [
            BreachItemOut(
                name=str(b.get("Name", "Unknown")),
                breach_date=b.get("BreachDate"),
                data_classes=[str(x) for x in b.get("DataClasses", [])[:8]],
                description=re.sub(r"<[^>]+>", "", str(b.get("Description", "")))[:240],
            )
            for b in raw_items[:15]
        ]
        return BreachCheckOut(
            email_masked=masked,
            source="have_i_been_pwned",
            is_demo=False,
            breached=len(breaches) > 0,
            breach_count=len(raw_items),
            breaches=breaches,
            note="Checked live via Have I Been Pwned. Your email was not stored. Change reused passwords immediately and enable 2-step verification.",
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not reach Have I Been Pwned right now.",
        ) from exc
