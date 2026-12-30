from __future__ import annotations

import hmac
import json
import logging
import time
import uuid
from collections import defaultdict, deque
from typing import Annotated, Deque, Dict

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.crypto import encrypt_field, mask_email, mask_phone
from app.core.database import get_db
from app.models.entities import AuditLog, Consent, ConsentScope, ConsentState, User, UserRole

logger = logging.getLogger(__name__)

_bearer_scheme = HTTPBearer(auto_error=False)
_firebase_initialized = False
_rate_buckets: Dict[str, Deque[float]] = defaultdict(deque)


def init_firebase() -> bool:
    """Initialize Firebase Admin SDK if credentials are provided."""
    global _firebase_initialized
    if _firebase_initialized:
        return True

    settings = get_settings()
    if not settings.firebase_configured:
        logger.info("Firebase credentials not configured; token verification inactive.")
        return False

    try:
        import firebase_admin
        from firebase_admin import credentials

        if firebase_admin._apps:
            _firebase_initialized = True
            return True

        options = {}
        if settings.firebase_project_id.strip():
            options["projectId"] = settings.firebase_project_id.strip()

        if settings.firebase_credentials_json.strip():
            cred_dict = json.loads(settings.firebase_credentials_json)
            cred = credentials.Certificate(cred_dict)
            firebase_admin.initialize_app(cred, options or None)
        elif settings.firebase_credentials_path.strip():
            cred = credentials.Certificate(settings.firebase_credentials_path.strip())
            firebase_admin.initialize_app(cred, options or None)
        else:
            # Uses GOOGLE_APPLICATION_CREDENTIALS or GCE/Cloud Run ADC
            firebase_admin.initialize_app(options=options or None)

        _firebase_initialized = True
        logger.info("Firebase Admin SDK initialized.")
        return True
    except Exception as exc:
        logger.error("Failed to initialize Firebase Admin SDK: %s", exc)
        return False


def enforce_rate_limit(request: Request) -> None:
    """Lightweight in-memory sliding-window rate limiter per client IP.

    Note: Replace with Redis-backed limiter for multi-worker production deployments.
    """
    settings = get_settings()
    limit = max(5, settings.rate_limit_per_minute)
    client_ip = request.client.host if request.client else "unknown"
    now = time.monotonic()
    window_start = now - 60.0

    bucket = _rate_buckets[client_ip]
    while bucket and bucket[0] < window_start:
        bucket.popleft()
    if len(bucket) >= limit:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Rate limit exceeded. Please wait a moment and try again.",
        )
    bucket.append(now)


def _verify_dev_token(token: str) -> dict | None:
    """Strictly gated dev/test token verification.

    Format: dev:<firebase_uid>:<role>:<email>
    Enabled ONLY when DEV_AUTH_MODE=true AND APP_ENV != production.
    """
    settings = get_settings()
    if not settings.dev_auth_mode or settings.app_env == "production":
        return None
    if not token.startswith("dev:"):
        return None

    parts = token.split(":", 3)
    if len(parts) < 3:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed dev token.",
        )
    _, uid, role = parts[:3]
    email = parts[3] if len(parts) == 4 else f"{uid}@dev.local"
    if not settings.dev_auth_secret:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="DEV_AUTH_SECRET must be set to use dev tokens.",
        )
    # Require explicit HMAC signature via header or embedded token? Keep simple:
    # format dev:<secret>:<uid>:<role>:<email> for authenticated local tests.
    sig_parts = token.split(":", 4)
    if len(sig_parts) < 4:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Dev token must follow dev:<secret>:<uid>:<role>[:<email>].",
        )
    provided_secret = sig_parts[1]
    if not hmac.compare_digest(provided_secret, settings.dev_auth_secret):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid dev auth secret.",
        )
    uid = sig_parts[2].strip()
    role = sig_parts[3].strip().lower()
    email = sig_parts[4].strip() if len(sig_parts) == 5 else f"{uid}@dev.local"
    if role not in {r.value for r in UserRole}:
        role = UserRole.USER.value
    return {
        "uid": uid,
        "email": email,
        "phone_number": None,
        "role": role,
        "auth_provider": "dev_test_token",
    }


def verify_token_payload(token: str) -> dict:
    """Verify a Firebase ID token (or gated dev test token)."""
    dev_claims = _verify_dev_token(token)
    if dev_claims is not None:
        return dev_claims

    if not init_firebase():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Authentication service is not configured yet. "
                "Add Firebase Admin credentials to backend/.env."
            ),
        )

    from firebase_admin import auth as fb_auth

    try:
        decoded = fb_auth.verify_id_token(token, check_revoked=True)
    except fb_auth.ExpiredIdTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired. Please sign in again.",
        ) from exc
    except fb_auth.RevokedIdTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has been revoked. Please sign in again.",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
        ) from exc

    role_claim = str(decoded.get("role", UserRole.USER.value)).lower()
    if role_claim not in {r.value for r in UserRole}:
        role_claim = UserRole.USER.value
    return {
        "uid": decoded["uid"],
        "email": decoded.get("email"),
        "phone_number": decoded.get("phone_number"),
        "role": role_claim,
        "auth_provider": "firebase",
    }


def _ensure_default_consents(db: Session, user: User) -> None:
    existing = {c.scope for c in db.query(Consent).filter(Consent.user_id == user.id).all()}
    for scope in ConsentScope:
        if scope not in existing:
            default_state = (
                ConsentState.ASK
                if scope == ConsentScope.SMS_UNKNOWN_CHECK
                else ConsentState.DENIED
            )
            db.add(
                Consent(
                    id=str(uuid.uuid4()),
                    user_id=user.id,
                    scope=scope,
                    state=default_state,
                )
            )


def get_or_create_user(db: Session, claims: dict) -> User:
    firebase_uid = claims["uid"]
    user = db.query(User).filter(User.firebase_uid == firebase_uid).first()
    if user is None:
        role_value = UserRole(claims.get("role", UserRole.USER.value))
        # In Firebase production mode, only accept custom claims for elevated roles;
        # new self-registered users always default to USER unless explicitly granted.
        user = User(
            id=str(uuid.uuid4()),
            firebase_uid=firebase_uid,
            email_masked=mask_email(claims.get("email")),
            email_encrypted=encrypt_field(claims.get("email")),
            phone_masked=mask_phone(claims.get("phone_number")),
            phone_encrypted=encrypt_field(claims.get("phone_number")),
            role=role_value,
            lang="en",
            theme="system",
        )
        db.add(user)
        db.flush()
        _ensure_default_consents(db, user)
        db.add(
            AuditLog(
                id=str(uuid.uuid4()),
                actor_id=user.id,
                actor_role=user.role.value,
                action="user.created",
                target_type="user",
                target_id=user.id,
                details={"provider": claims.get("auth_provider", "firebase")},
            )
        )
        db.commit()
        db.refresh(user)
        return user

    # If user was previously erased/soft-deleted, restore cleanly only with explicit new login
    if user.deleted_at is not None:
        user.deleted_at = None
        user.email_masked = mask_email(claims.get("email"))
        user.email_encrypted = encrypt_field(claims.get("email"))
        user.phone_masked = mask_phone(claims.get("phone_number"))
        user.phone_encrypted = encrypt_field(claims.get("phone_number"))
        _ensure_default_consents(db, user)
        db.commit()
        db.refresh(user)
    return user


def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer_scheme)],
    db: Annotated[Session, Depends(get_db)],
) -> User:
    if not credentials or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authorization Bearer token is required.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    claims = verify_token_payload(credentials.credentials)
    return get_or_create_user(db, claims)


def get_optional_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer_scheme)],
    db: Annotated[Session, Depends(get_db)],
) -> User | None:
    """Return authenticated User when a valid Bearer token is present, else None."""
    if not credentials or credentials.scheme.lower() != "bearer":
        return None
    claims = verify_token_payload(credentials.credentials)
    return get_or_create_user(db, claims)


def require_roles(*allowed_roles: UserRole):
    def _checker(current_user: Annotated[User, Depends(get_current_user)]) -> User:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions for this resource.",
            )
        return current_user

    return _checker
