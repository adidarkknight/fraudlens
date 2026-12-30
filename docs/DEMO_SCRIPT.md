# FraudLens — 5-Minute Live Demo Script

Uses **only harmless test inputs** (no real phishing sites, no live call to `1930`).

## Pre-Demo Check (30 seconds before presenting)
1. Backend running at `http://127.0.0.1:8000` (check `/api/v1/health` shows `ok`, `gemini_ai: true`).
2. Web running at `http://127.0.0.1:3000`.
3. Android phone connected with USB install complete, **Backend API URL** set to laptop LAN IP, and **Offline Risk Cache** synced (shows `DEMO` number `+919999900001`).

---

## Minute 0:00 – 0:45 · Home, Themes & Languages
- Open `http://127.0.0.1:3000`. Point out the live backend status pill and exact Dark theme aesthetic.
- Toggle **Theme** (`Dark → Light → System`) and **Language** (`EN / हिन्दी → हिन्दी / EN`).
- Scroll down to show section order ending with the **real RSS Cyber Fraud News Portal** right before the Footer.

## Minute 0:45 – 1:45 · Message Check, Masking, AI & Quick Questions
- Click **"Harmless KYC phishing test"** on `/scan` (`URGENT: Your SBI KYC expired! Share OTP 482910 or visit https://example.com/sbi-kyc-update`).
- Show:
  - **High Risk** badge + score (0–100) + **Rules + Gemini AI**.
  - **Masked preview:** `482910` replaced with `[REDACTED_OTP]` before AI.
  - Non-clickable link inspection details (and note `"Web Risk key not configured"` honestly).
- Answer the **3 yes/no questions** → show caution window + non-cash awareness points note.
- Open **Ask FraudLens** (bottom-left) and ask *"Should I share my OTP to complete KYC?"* — receives instant calm guidance referencing `1930`.

## Minute 1:45 – 2:45 · Gmail Phishing Analyzer (`gmail.readonly`)
- Switch to the **Gmail Check** tab on `/scan`.
- Show Testing-mode note (`gmail.readonly` only, 7-day expiry reconnect prompt, verdict-only storage).
- Run the harmless spoof preview (`From: SBI Alert <alerts@gmail.com>`, `Reply-To: support@sbi-kyc-update.xyz`, `spf=fail; dkim=fail; dmarc=fail`, attachment `kyc_form.apk`).
- Highlight **`score=100`, `high`, `Reply-To mismatch`, `SPF/DKIM/DMARC fail`, `attachments NOT opened`, `full email NOT stored`**.

## Minute 2:45 – 3:45 · Real Phone SMS & Call Screening (Acceptance #1, #2, #3)
- Send a harmless test SMS from an **unsaved second phone** → notification asks *"Unknown number. Check this message?"* (**Check once / Always check unknown / No**). Tap **Check once** → verdict notification appears.
- Send an SMS from a **saved contact** → nothing uploaded, no prompt.
- On `/call-flags` (and Android **Calls** tab), inspect the **`DEMO`** flagged number **`+919999900001`** → show offline cache (<5s `CallScreeningService`, zero audio recording, reported region only — never live location).

## Minute 3:45 – 4:30 · Analyst Dashboard & Evidence PDF (Acceptance #5)
- Open `/analyst` (signed in as Analyst/Admin) → show **WebSocket Live**, **`DEMO`** badges, severity/status filters, and the newly generated masked High alert.
- Open `/report` → fill harmless sample incident (`INR 2,500`, `UTR999888777`) → click **Download Evidence PDF** → open the PDF to highlight the red **"NOT submitted to the government"** banner and `cybercrime.gov.in` link.

## Minute 4:30 – 5:00 · Press-and-Hold SOS (Acceptance #6)
- Press and hold the red **Hold SOS** button (bottom-right) for 1.2s on both web and Android.
- Click **Open dialer with 1930** → confirms the dialer opens pre-filled with **`1930`** (**do NOT place a test call to 1930**).
