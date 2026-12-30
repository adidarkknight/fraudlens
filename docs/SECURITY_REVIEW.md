# FraudLens — Security & DPDP Act 2023 Review

## Implemented Controls
| Area | Control | Location |
| :--- | :--- | :--- |
| **Authentication & RBAC** | Firebase Admin ID token verification (`check_revoked=True`), server-side roles (`user`, `analyst`, `admin`). `DEV_AUTH_MODE` raises `RuntimeError` if enabled in `production`. | `backend/app/core/security.py` |
| **Encryption at Rest** | `Fernet` symmetric encryption (env `FIELD_ENCRYPTION_KEY`) for Gmail OAuth tokens, trusted contact phone numbers, and incident transaction/UTR IDs. | `backend/app/core/crypto.py` |
| **Sensitive Data Masking** | Masks OTP/PIN/CVV, card numbers (Luhn + grouped), bank account numbers, Aadhaar, and PAN before storage, AI calls, or analyst views. | `backend/app/services/masking.py` |
| **Prompt-Injection Defense** | Wraps untrusted text in `<untrusted_data>` tags, validates Gemini output against strict Pydantic JSON schema, enforces deterministic safety floor, filters `"100% safe"` claims. | `backend/app/services/ai_service.py`, `risk_engine.py` |
| **Ask FraudLens Guardrail** | Negation-aware secret-request filter prevents the chat assistant from asking users to share OTPs, PINs, or passwords. | `backend/app/services/ai_service.py` |
| **SSRF Protection** | Blocks non-HTTP(S) schemes, localhost, RFC1918 private, loopback, link-local, and cloud metadata (`169.254.169.254`) IPs on DNS resolution and every redirect hop. `HEAD`-only, zero JS execution. | `backend/app/services/link_inspector.py` |
| **Gmail Minimal Scope** | Requests `gmail.readonly` only, HMAC-signed CSRF `state`, never opens/downloads attachments, stores verdicts & reasons only, revokes token & deletes data on Disconnect. | `backend/app/api/v1/gmail.py`, `services/gmail_service.py` |
| **Android Privacy** | Minimal permissions (no `READ_SMS`, `RECORD_AUDIO`, `READ_CALL_LOG`, `CALL_PHONE`); skips saved contacts locally; `CallScreeningService` uses <1.5s offline Room lookup. | `android/` |
| **IDOR Protection** | Incident PDFs, history, credits, consents, and trusted contacts are strictly scoped by `current_user.id` (verified by `test_idor_prevents_other_user_reading_incident_pdf`). | `backend/tests/test_phase6.py` |
| **HTTP Security Headers** | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and `HSTS` in `production` (web + backend). | `backend/app/main.py`, `web/next.config.ts` |
| **DPDP Act 2023 Readiness** | EN/HI plain-language privacy notice, granular consent toggles, consent withdrawal, one-click erasure (`DELETE /api/v1/me/data`), and scheduled retention purge (`jobs/retention.py`). | `web/src/app/privacy`, `backend/app/jobs/retention.py` |

## Remaining Pre-Production Items (Honest Checklist)
- Switch `DATABASE_URL` from SQLite dev fallback to managed PostgreSQL with automated backups & TLS.
- Replace in-memory rate limiter and WebSocket manager with Redis-backed implementations for multi-worker scaling.
- Configure Firebase Auth credentials (and Blaze plan only if live production Phone OTP is required).
- Configure Google Web Risk API key (`GOOGLE_WEB_RISK_API_KEY`) for commercial threat-list lookups.
- Complete Google Cloud OAuth verification + CASA assessment before public Gmail access.
- Obtain formal legal review of the EN/HI DPDP Act 2023 privacy policy and grievance officer contact details.
- Perform external penetration testing before public launch.
