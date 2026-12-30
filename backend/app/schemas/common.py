from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

from app.models.entities import ConsentScope, ConsentState, UserRole


class IntegrationStatus(BaseModel):
    database: Literal["postgresql", "sqlite_dev_fallback"]
    firebase_auth: bool
    dev_auth_mode: bool
    gemini_ai: bool
    web_risk: bool
    safe_browsing: bool
    gmail_oauth: bool
    news_api: bool
    phase: int = 6


class HealthResponse(BaseModel):
    status: str = "ok"
    app: str
    env: str
    integrations: IntegrationStatus


class UserOut(BaseModel):
    id: str
    email_masked: Optional[str] = None
    phone_masked: Optional[str] = None
    display_name: Optional[str] = None
    city: Optional[str] = None
    role: UserRole
    lang: str
    theme: str
    created_at: datetime


class PreferencesUpdate(BaseModel):
    lang: Optional[Literal["en", "hi"]] = None
    theme: Optional[Literal["light", "dark", "system"]] = None
    display_name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    city: Optional[str] = Field(default=None, max_length=100)


class ConsentOut(BaseModel):
    scope: ConsentScope
    state: ConsentState
    updated_at: datetime


class ConsentUpdate(BaseModel):
    state: ConsentState


class FcmTokenIn(BaseModel):
    token: str = Field(..., min_length=16, max_length=4096)
    platform: Literal["android", "web"] = "android"


class DataDeletionResponse(BaseModel):
    deleted: bool
    message: str


class AuditLogOut(BaseModel):
    id: str
    actor_id: Optional[str] = None
    actor_role: str
    action: str
    target_type: str
    target_id: Optional[str] = None
    details: dict
    created_at: datetime
