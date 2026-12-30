from __future__ import annotations

from fastapi import APIRouter

from app.core.config import get_settings
from app.schemas.common import HealthResponse, IntegrationStatus

router = APIRouter(tags=["System"])


@router.get("/health", response_model=HealthResponse, summary="Service health and live integration status")
def get_health() -> HealthResponse:
    settings = get_settings()
    integrations = IntegrationStatus(
        database="postgresql" if settings.is_postgres else "sqlite_dev_fallback",
        firebase_auth=settings.firebase_configured,
        dev_auth_mode=settings.dev_auth_mode,
        gemini_ai=settings.gemini_configured,
        web_risk=settings.web_risk_configured,
        safe_browsing=settings.safe_browsing_configured,
        gmail_oauth=settings.gmail_configured,
        news_api=bool(settings.news_api_key.strip()),
        phase=5,
    )
    return HealthResponse(
        status="ok",
        app=settings.app_name,
        env=settings.app_env,
        integrations=integrations,
    )
