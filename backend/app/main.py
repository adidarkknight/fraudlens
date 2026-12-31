from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect, status
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import admin, alerts, assistant, calls, consents, demo_alerts, family, gmail, gmail_alerts, health, me, network, news, reports, scans
from app.core.config import get_settings
from app.core.database import SessionLocal
from app.core.security import get_or_create_user, init_firebase, verify_token_payload
from app.models.entities import UserRole
from app.services.ws_manager import alert_ws_manager


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_firebase()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version="0.1.0",
        description=(
            "FraudLens backend API — scam detection, risk scoring, consent management, "
            "Gmail phishing checks, call flags, incident reporting, and analyst alerts for India."
        ),
        openapi_url=f"{settings.api_v1_prefix}/openapi.json",
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def add_security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Permissions-Policy", "camera=(), microphone=()")
        if settings.app_env == "production":
            response.headers.setdefault(
                "Strict-Transport-Security",
                "max-age=63072000; includeSubDomains; preload",
            )
        return response

    prefix = settings.api_v1_prefix
    app.include_router(health.router, prefix=prefix)
    app.include_router(me.router, prefix=prefix)
    app.include_router(consents.router, prefix=prefix)
    app.include_router(scans.router, prefix=prefix)
    app.include_router(gmail.router, prefix=prefix)
    app.include_router(gmail_alerts.router, prefix=prefix)
    app.include_router(calls.router, prefix=prefix)
    app.include_router(reports.router, prefix=prefix)
    app.include_router(assistant.router, prefix=prefix)
    app.include_router(alerts.router, prefix=prefix)
    app.include_router(news.router, prefix=prefix)
    app.include_router(admin.router, prefix=prefix)
    app.include_router(admin.admin_router, prefix=prefix)
    app.include_router(network.router, prefix=prefix)
    app.include_router(family.router, prefix=prefix)
    app.include_router(demo_alerts.router, prefix=prefix)

    @app.websocket("/ws/alerts")
    async def ws_alerts(websocket: WebSocket, token: str = ""):
        """Authenticated WebSocket streaming live masked fraud alerts (analyst/admin only)."""
        if not token:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return
        try:
            claims = verify_token_payload(token)
            db = SessionLocal()
            try:
                user = get_or_create_user(db, claims)
                if user.role != UserRole.ADMIN:
                    await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
                    return
            finally:
                db.close()
        except Exception:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return

        await alert_ws_manager.connect(websocket)
        try:
            while True:
                # Keepalive listener
                await websocket.receive_text()
        except WebSocketDisconnect:
            alert_ws_manager.disconnect(websocket)

    @app.get("/", include_in_schema=False)
    def root() -> dict:
        return {
            "service": settings.app_name,
            "docs": "/docs",
            "health": f"{prefix}/health",
        }

    return app


app = create_app()
