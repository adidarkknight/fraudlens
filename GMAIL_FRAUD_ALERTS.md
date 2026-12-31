# Gmail Fraud Alerts

Added on branch **`gmail-fraud-alerts`** without removing, renaming, or changing existing FraudLens features.

## What was built

### Backend
- **Database tables** (Alembic migration `888dea5ec30a_add_gmail_fraud_alerts.py`, applied cleanly):
  - `gmail_fraud_alerts` — stores alert metadata only (never full email bodies): sender, subject, visible `To`/`CC`, received time, score, level, scam type, non-clickable suspicious links/QR destinations, reasons (EN/HI), impact, recommended actions, unreadable parts (`"Could not check"`), SHA-256 link hashes, read state, and user feedback (`correct` / `false_alarm`).
  - `gmail_seen_messages` — stores SHA-256 hashes of seen Gmail message IDs per user so the **same email is never scanned twice** (including Low/safe emails).
  - `gmail_connections.share_link_count_consent` (default `false`) — opt-in flag for anonymous duplicate-link counts.
- **Offline scanner** (`backend/app/services/gmail_alert_scanner.py`):
  - Parses plain text and HTML (`html.parser`), flagging `<a href>` destinations that do not match the visible link/button text.
  - Decodes QR codes from inline images and image attachments **in memory** using `Pillow` + `zxing-cpp` (no files saved to disk, non-image attachments never opened).
  - Marks unreadable/corrupt/oversized images as **"Could not check"**, never **"Safe"**.
  - **Zero network calls and zero AI calls** during Gmail alert scans — suspicious links and QR destinations are never opened, visited, or unshortened.
  - Reuses existing `email_analyzer.py` (Reply-To mismatch, SPF/DKIM/DMARC, risky filenames), `extractor.py`, and local URL heuristics from `link_inspector.py`.
  - Adds English, Hindi, and Marathi urgency/threat and OTP/password/KYC/payment checks.
  - Risk thresholds: **Low 0–39**, **Medium 40–69**, **High 70–100**.
- **Gmail helper extensions** (`backend/app/services/gmail_service.py`):
  - Added `list_inbox_message_ids()` (latest 20 inbox emails) and `fetch_message_with_images_for_alert_scan()` (headers + bodies + in-memory image bytes only, capped at 3 MB / 6 images).
- **API routes** (`backend/app/api/v1/gmail_alerts.py`, mounted under `/api/v1/gmail/alerts`):
  - `GET /api/v1/gmail/alerts` — owner-scoped alerts (newest first), unread count, connection status, and anonymous consented duplicate-link count.
  - `POST /api/v1/gmail/alerts/sync` — fetches latest 20 inbox emails, skips seen IDs, scans offline, stores Medium/High alerts.
  - `POST /api/v1/gmail/alerts/mark-read` — clears unread badge once viewed.
  - `POST /api/v1/gmail/alerts/{alert_id}/feedback` — saves `correct` or `false_alarm`.
  - `PATCH /api/v1/gmail/alerts/consent` — toggles anonymous link-count opt-in.
  - `GET /api/v1/gmail/alerts/demo` — works without Google sign-in; runs the real offline analyzer + QR decoder on 5 clearly labelled `.example` sample emails (safe, English link phishing, real generated QR phishing, Hindi phishing, Marathi phishing).
- **Disconnect cleanup** (`backend/app/api/v1/gmail.py`):
  - Existing `/api/v1/gmail/disconnect` now also deletes the user's `gmail_fraud_alerts` and `gmail_seen_messages` rows in addition to revoking tokens and deleting `gmail_connections` and Gmail `scans`.

### Frontend
- **`web/src/components/gmail-alerts-provider.tsx`** — mounted inside `AppProviders`; fetches unread count, auto-syncs on `?gmail=connected`, and polls every **60 seconds** while the app is open, connected, and the tab is visible.
- **`web/src/components/account-menu.tsx`** — keeps `Profile`, `Settings`, and `Sign out` intact, adds a **red unread badge** on the profile avatar (`Medium` + `High` unread count), and adds the **`Fraud alerts`** menu item.
- **`web/src/app/fraud-alerts/page.tsx`** — new page matching FraudLens Dark/Light themes, EN/हिन्दी, and scattered glitter:
  - `Connect Gmail` / `Reconnect Gmail` / `Disconnect Gmail` / `Check now` controls.
  - Clearly labelled **Demo mode** toggle (works signed out, defaults on when signed out).
  - Non-clickable monospace display (`<code>`, never `<a>`) for exact suspicious links and decoded QR destinations.
  - Shows sender, subject, time received, risk level & score, reasons, what could happen, what to do, visible `To`/`CC` (with BCC note), anonymous consented count, `"Could not check"` warnings, and `Correct` / `False alarm` feedback buttons.
- **`web/src/components/gmail-panel.tsx`** — adds a single link button to `/fraud-alerts` while keeping the existing manual Gmail check intact.

### Safety & Privacy
- Scope requested for mailbox access: `https://www.googleapis.com/auth/gmail.readonly` only (with `email` for masked display).
- Client secret and tokens stay strictly on the server; access and refresh tokens are encrypted with Fernet (`FIELD_ENCRYPTION_KEY`).
- Each user sees only their own alerts and feedback. Cross-user duplicate link counts include only other users who explicitly opt in, and return only an integer count (never names or emails).
- Scores are estimates, not proof. Low does not mean guaranteed safe.

### Existing clashes kept isolated
- Existing `risk_engine.py` remains **0–34 / 35–69 / 70–100** for SMS/link/QR scans; Gmail Fraud Alerts uses **0–39 / 40–69 / 70–100**.
- Existing manual `/api/v1/gmail/scan` remains unchanged; the new `/api/v1/gmail/alerts/*` pipeline is strictly offline (no Gemini calls, no HTTP link visits).

---

## Step-by-step Google Cloud setup

1. Open [Google Cloud Console](https://console.cloud.google.com/) and select or create a project.
2. Go to **APIs & Services → Library**, search for **Gmail API**, and click **Enable**.
3. Go to **APIs & Services → OAuth consent screen**:
   - Choose **External**.
   - Fill in App name (e.g., `FraudLens`), User support email, and Developer contact email.
   - Click **Data Access → Add or remove scopes**, add:
     - `https://www.googleapis.com/auth/gmail.readonly`
     - `email`
   - Keep Publishing status in **Testing**.
   - Under **Audience → Test users**, click **Add users** and add your Gmail address (and any collaborator/tester Gmail addresses).
4. Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**
   - Authorized redirect URIs:
     - Local: `http://localhost:8000/api/v1/gmail/connect/callback`
     - (Add your deployed HTTPS backend callback URL too when deploying.)
5. Copy the Client ID and Client Secret into **`backend/.env`** (never commit this file):
   ```env
   GOOGLE_OAUTH_CLIENT_ID=<your-client-id>
   GOOGLE_OAUTH_CLIENT_SECRET=<your-client-secret>
   GOOGLE_OAUTH_REDIRECT_URI=http://localhost:8000/api/v1/gmail/connect/callback
   ```
6. Restart the FastAPI backend.

> **Important (Testing mode expiry):** While the OAuth consent screen is in Testing mode, Google expires refresh tokens after **7 days**. FraudLens automatically detects `invalid_grant` and shows **Reconnect Gmail**.

---

## Safe Preview (Sandboxed Local HTML Fixtures)

Each suspicious link or QR destination in Gmail Alerts includes a **Safe Preview** button (`POST /api/v1/gmail/alerts/safe-preview`):

- **Local fixtures only (`backend/app/safe_preview_fixtures/`):**
  - `apexbharat_kyc.html` — fictional **ApexBharat Bank** (mapped from `http://sbi-kyc-verify.example/login`, `http://hdfc-kyc-demo.example/update`, `http://kisanbank-kyc.example/login`)
  - `swiftparcel_fee.html` — fictional **SwiftParcel Express** (mapped from `http://bit.ly/parcel-customs-demo.example`, `http://swiftparcel-fee.example/pay`)
  - `voltgrid_bill.html` — fictional **VoltGrid Power** (mapped from `http://bill-pay-notice.example/pay`, `http://voltgrid-bill.example/pay`)
- **Never fetches live email URLs:** Unmapped links immediately return **"Preview unavailable for safety"** without launching a browser or making any request.
- **Playwright lockdown (`backend/app/services/safe_preview.py`):**
  - Fresh headless browser context per preview
  - `java_script_enabled=False`
  - `service_workers="block"`
  - `accept_downloads=False`
  - `page.route("**/*", abort)` aborts all network requests
  - Loads only static HTML text via `page.set_content(html)` (never `page.goto`)
- **Findings reported:** password fields, OTP fields, card fields, form action destinations, and brand mismatches against the link's hostname — always labelled **"Simulated preview"**.
- **Optional container isolation in production:** Run Playwright in a dedicated container with `--network=none`, `--read-only`, non-root user, and **no** database URL or `.env` secrets mounted.

## Marathi (`mr` / मराठी) Support
- Added Marathi scam cues (urgency, threats, OTP/KYC/UPI/bill/reward/impersonation) to `backend/app/services/extractor.py` so SMS, messages, and emails in Marathi are scored accurately.
- Expanded `lang` in `web/src/lib/i18n.ts` and the top-bar language toggle to cycle **English (`EN`) → हिन्दी → मराठी**.
- Merged **Recent Gmail** directly inside the **Fraud alerts** tab of `/gmail-alerts`, auto-loading the latest 20 inbox emails after Gmail connects.

