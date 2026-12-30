# FraudLens Android App (Phase 3)

Kotlin + Jetpack Compose companion app targeting **Android 10+ (API 29+)**.

## Included in this project
- **Design System:** Dark (`#0A0A0A`, `#B0259A`, `#FF4DD2`, `#1B0D19`) & Light (`#FAF7FB`, white, `#1C1020`, `#9C1F89`, `#F6DDF1`), `Light / Dark / System` theme toggle (DataStore), English & Hindi strings (`values/` + `values-hi/`).
- **Minimal Permissions (`AndroidManifest.xml`):**
  - `INTERNET`
  - `RECEIVE_SMS`
  - `READ_CONTACTS` (used locally to skip saved contacts — **never uploaded**)
  - `POST_NOTIFICATIONS`
  - `ROLE_CALL_SCREENING` (`CallScreeningService`)
  - **NO** `READ_SMS`, **NO** `RECORD_AUDIO`, **NO** `READ_CALL_LOG`, **NO** `CALL_PHONE`.
- **Unknown SMS Consent Flow:** `UnknownSmsReceiver` checks contacts first; saved contacts are ignored. Unknown senders prompt `"Unknown number. Check this message?"` with **Check once / Always check unknown / No**.
- **Call Screening (`< 5 seconds`):** `FraudLensCallScreeningService` reads **only** the local Room offline cache (1.5s timeout guard) and calls `respondToCall()` immediately. Posts async risk notification with **Check details / Block next time / Report**. Reported regions only — never live caller location.
- **Press-and-Hold SOS:** Floating red SOS button on every screen opens the dialer pre-filled with `1930` (`Intent.ACTION_DIAL`) — never auto-calls.
- **Settings & Erasure:** Plain-language permission explanations before every system prompt, consent revoke buttons, LAN API URL field, and **Delete All Local Data**.

## How to run on a real phone (USB)
1. Install **Android Studio** (includes Android SDK + Gradle).
2. Open `d:\fraudlens\android` in Android Studio and let Gradle sync.
3. Connect your Android 10+ phone over USB with **Developer options → USB debugging** enabled.
4. Click **Run** in Android Studio.
5. On the app's **Settings** tab, set **Backend API URL** to your laptop's LAN IP (e.g. `http://192.168.1.10:8000/api/v1/`) and start FastAPI with `--host 0.0.0.0 --port 8000`.
6. On the **Calls** tab, tap **Sync Offline Risk Cache** to pull flagged numbers (including DEMO test number `+919999900001`).

> **Google Play Protect note (India):** Play Protect can block SMS-permission APKs sideloaded via browser/chat. Always install directly from **Android Studio over USB** for demos. **Never ask users to turn off Play Protect.**
