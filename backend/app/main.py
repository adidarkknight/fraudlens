from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import admin, assistant, calls, consents, credits, gmail, health, me, scans
from app.core.config import get_settings
from app.core.security import init_firebase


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

    prefix = settings.api_v1_prefix
    app.include_router(health.router, prefix=prefix)
    app.include_router(me.router, prefix=prefix)
    app.include_router(consents.router, prefix=prefix)
    app.include_router(scans.router, prefix=prefix)
    app.include_router(gmail.router, prefix=prefix)
    app.include_router(calls.router, prefix=prefix)
    app.include_router(credits.router, prefix=prefix)
    app.include_router(assistant.router, prefix=prefix)
    app.include_router(admin.router, prefix=prefix)

    @app.get("/", include_in_schema=False)
    def root() -> dict:
        return {
            "service": settings.app_name,
            "docs": "/docs",
            "health": f"{prefix}/health",
        }

    return app


app = create_app()
