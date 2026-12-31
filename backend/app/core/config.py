from __future__ import annotations

from functools import lru_cache
from typing import List

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "FraudLens API"
    app_env: str = "development"  # development | staging | production
    debug: bool = False
    api_v1_prefix: str = "/api/v1"

    database_url: str = "sqlite:///./fraudlens_dev.db"
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    # Security / Encryption
    field_encryption_key: str = ""
    rate_limit_per_minute: int = 60
    data_retention_days: int = 90

    # Firebase Auth & FCM
    firebase_credentials_path: str = ""
    firebase_credentials_json: str = ""
    firebase_project_id: str = ""

    # Local dev / test auth toggle (STRICTLY forbidden in production)
    dev_auth_mode: bool = False
    dev_auth_secret: str = ""

    # Phase 2: AI & Link Reputation
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    google_web_risk_api_key: str = ""
    google_safe_browsing_api_key: str = ""

    # Phase 4: Gmail OAuth (gmail.readonly only)
    google_oauth_client_id: str = ""
    google_oauth_client_secret: str = ""
    google_oauth_redirect_uri: str = "http://localhost:8000/api/v1/gmail/connect/callback"

    # Phase 5: News & Breach Check
    news_api_key: str = ""
    hibp_api_key: str = ""

    @field_validator("app_env")
    @classmethod
    def normalize_env(cls, value: str) -> str:
        return value.strip().lower()

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]

    @property
    def is_postgres(self) -> bool:
        return self.database_url.startswith("postgresql")

    @property
    def firebase_configured(self) -> bool:
        return bool(
            self.firebase_credentials_path.strip()
            or self.firebase_credentials_json.strip()
            or self.firebase_project_id.strip()
        )

    @property
    def gemini_configured(self) -> bool:
        return bool(self.gemini_api_key.strip())

    @property
    def web_risk_configured(self) -> bool:
        return bool(self.google_web_risk_api_key.strip())

    @property
    def safe_browsing_configured(self) -> bool:
        return bool(self.google_safe_browsing_api_key.strip())

    @property
    def gmail_configured(self) -> bool:
        return bool(
            self.google_oauth_client_id.strip()
            and self.google_oauth_client_secret.strip()
        )

    @property
    def hibp_configured(self) -> bool:
        return bool(self.hibp_api_key.strip())


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    settings = Settings()
    if settings.app_env == "production" and settings.dev_auth_mode:
        raise RuntimeError("DEV_AUTH_MODE cannot be enabled when APP_ENV=production.")
    return settings
