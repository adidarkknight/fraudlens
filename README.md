# FraudLens — Scam Detection & Fraud Response Platform (India)

Consent-first scam detection and fraud response platform for India across a **Next.js website**, a **Kotlin/Jetpack Compose Android companion app (Android 10+)**, and a **FastAPI + PostgreSQL backend** powered by deterministic rules, SSRF-safe link checks, real RSS advisories, WebSockets, and the **Gemini API** (backend-only).

> **Honesty & Safety Commitments**
> - Never claims any message, call, or link is `"100% safe"`.
> - Never opens suspicious links on the user's device.
> - Never uploads SMS from saved contacts; never records call audio; never claims live caller location.
> - Masks OTPs, card numbers, bank account numbers, Aadhaar, and PAN before AI analysis or storage.
> - Labels all seeded sample alerts/numbers clearly with **`DEMO`**. Never invents news articles.
> - Evidence PDFs are **NOT** submitted directly to `cybercrime.gov.in`.

---

## Architecture

```text
d:\fraudlens/
├── backend/              # FastAPI, SQLAlchemy 2, Alembic, Gemini (google-genai), ReportLab, pytest
├── web/                  # Next.js 15, TypeScript, Tailwind CSS v4 (Dark/Light/System, EN/हिन्दी)
├── android/              # Kotlin, Jetpack Compose, Room offline cache, CallScreeningService (API 29+)
├── docs/                 # SECURITY_REVIEW.md & DEMO_SCRIPT.md (5-minute live demo)
├── docker-compose.yml    # Optional local PostgreSQL 16
├── render.yaml           # Deployment blueprint (FastAPI + managed Postgres)
└── .env.example          # Environment variable reference (never commit real .env)
```

---

## Quick Local Setup

### 1. Environment Variables
Copy values from [.env.example](.env.example) into `backend/.env` and `web/.env.local`. Never commit real `.env` files, keys, or Firebase JSON.

Generate a `FIELD_ENCRYPTION_KEY`:
```powershell
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

### 2. Backend API (FastAPI, Python 3.12+)
```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
.\.venv\Scripts\alembic upgrade head
.\.venv\Scripts\uvicorn app.main:app --host 127.0.0.1 --port 8000
```
- Interactive OpenAPI Docs: `http://127.0.0.1:8000/docs`
- Live health & integration check: `http://127.0.0.1:8000/api/v1/health`
- Optional PostgreSQL: `docker compose up -d postgres` (defaults to `sqlite_dev_fallback` for local dev if `DATABASE_URL` is unset).

### 3. Website (Next.js 15)
```powershell
cd web
npm install
npm run dev
```
Open `http://localhost:3000`. All 10 routes: `/`, `/scan`, `/history`, `/call-flags`, `/report`, `/rewards`, `/settings`, `/privacy`, `/analyst`, `/admin`.

### 4. Android Companion App (Android 10+ / USB Install)
See [android/README.md](android/README.md).
1. Install **Android Studio**, open `d:\fraudlens\android`, let Gradle sync.
2. Enable **USB debugging** on your Android 10+ phone and click **Run**.
3. On the **Settings** tab, point **Backend API URL** to your laptop's LAN IP (`http://<LAN_IP>:8000/api/v1/`).
4. Start FastAPI with `--host 0.0.0.0 --port 8000`.

> **Google Play Protect Note (India):** Play Protect can block sideloaded SMS-permission APKs downloaded from browsers/chat. Always install from **Android Studio over USB** during demos. **Never ask users to turn off Play Protect.**

---

## Verified API & Policy Choices
- **Google Web Risk vs. Safe Browsing:** Safe Browsing API is strictly non-commercial. FraudLens defaults to **Google Web Risk** (`uris.search`, 100k free calls/month) with optional Safe Browsing only for non-commercial demos.
- **Gemini API:** Uses `google-genai` Interactions API (`gemini-3.5-flash-lite` default after live benchmarking: ~8s vs 48s+ on larger models), strict Pydantic JSON schema validation, `<untrusted_data>` prompt-injection fencing, and `asyncio.wait_for(..., timeout=18.0)` rules-only fallback.
- **Gmail OAuth:** Uses **`gmail.readonly` only** in Google OAuth **Testing mode**. Testing-mode refresh tokens expire after 7 days (`invalid_grant`) → handled with a `"Reconnect Gmail"` prompt.
- **Firebase Auth Phone OTP:** Live SMS OTP requires the Firebase **Blaze** plan; use Firebase Console **test phone numbers** for free development testing.

---

## Automated Tests
```powershell
cd backend
.\.venv\Scripts\pytest -v
```
```powershell
cd web
npm run typecheck
npm run build
```

---

## Google Play Store Release (Out of Scope)
Publishing publicly to Google Play would additionally require:
1. Public privacy policy URL & Play Console Data Safety declarations.
2. Google Play **SMS & Call Log Permissions Declaration Form** justifying core caller-ID/anti-fraud use (or removing `RECEIVE_SMS` if non-exempt).
3. Google OAuth restricted-scope verification + annual **CASA** security assessment for public `gmail.readonly` access.
4. Firebase Blaze billing for production Phone OTP SMS delivery.
5. Formal legal review of the DPDP Act 2023 privacy notice.

---

## Docs
- [Security & DPDP Act Review](docs/SECURITY_REVIEW.md)
- [5-Minute Live Demo Script](docs/DEMO_SCRIPT.md)
- [Android Companion README](android/README.md)
