# FraudLens: project context (PS1 — FZ-1 Quishing-to-Incident)

## Target
Incursion 2027, Firewall Zero, **FZ-1 Quishing-to-Incident**: unified threat detection across phishing, QR codes and log anomalies.

## What PS1 asks for
Core:
1. Ingest suspicious emails and messages (`.eml` + pasted messages, extracting text links, inline images, and image attachments).
2. Decode QR codes on the server and reveal destinations without opening live suspicious links (short links resolved strictly through a local fixture map).
3. Score links and message content with a saved ML classifier trained on public/static URL & message features only (never visiting the page).
4. Generate seeded synthetic login logs with normal behaviour and attacks; detect unusual location, impossible travel, and odd hours.
5. Correlate email, QR destination, and login anomaly by user and time window into one unified incident timeline (replacing 3 separate alerts).
6. Extend Analyst page with incident list, timeline, plain-language explanation, review status, and notes.
7. Report precision, recall, false-positive rate, correlation accuracy, and processing latency on a held-out labelled set (supporting organizer test-set upload).

Bonus (only after 1–7):
- Analyst feedback loop for retraining.
- Hindi and Marathi phishing message samples.
- Sandboxed rendering of local fixture landing pages (`iframe sandbox=""`).

## Existing features (audited against commit `fd6f99c`)
| Feature | Status | Notes |
|---|---|---|
| Message and link check | `done` | `web/src/app/scan/page.tsx`, `backend/app/api/v1/scans.py`, `link_inspector.py` (rules, lookalikes, shorteners, Safe Browsing, Gemini fallback) |
| Email phishing analyzer | `partial` | `email_analyzer.py` + `gmail.py` inspect headers/SPF/DKIM/DMARC/reply-to/attachments; missing `.eml` upload, inline/attached image extraction, and QR decoding |
| UPI QR reader | `partial` | Client-side `jsqr` inside `web/src/app/payment-guard/page.tsx` handles `upi://pay` QRs only; missing server-side QR decoding for email images & local fixture short-link resolution |
| Analyst console | `partial` | `web/src/app/analyst/page.tsx` + `alerts.py` show individual alerts via WebSocket; missing correlated incidents, timeline, ML evaluation, feedback loop, and sandboxed fixture view |
| Admin | `done` | `web/src/app/admin/page.tsx`, `backend/app/api/v1/admin.py` (server-side RBAC) |
| English and Hindi | `done` | Global toggle + inline EN/HI switchers in Inspector Help Guide and Ask FraudLens (Marathi samples `missing` — FZ-1 bonus) |
| Scan history | `done` | `web/src/app/history/page.tsx` |
| Call flags | `done` | `web/src/app/call-flags/page.tsx`, `backend/app/api/v1/calls.py`, Android `CallScreeningService` |
| Payment intent questions | `done` | Quick Questions API + `web/src/app/payment-guard/page.tsx` (`70%+` biometric brake) |
| Fraud reporting & SOS | `done` | `web/src/app/report/page.tsx`, `reports.py`, ReportLab PDF, press-and-hold `1930` SOS |
| Ask FraudLens | `done` | `web/src/components/ask-fraudlens.tsx`, `assistant.py` (EN/HI, live voice + encrypted Voice Messages) |
| News | `done` | `web/src/app/news/page.tsx`, `news.py` (live Indian financial scam RSS feeds) |
| Sign-in and profile | `done` | `signin/page.tsx`, `account-menu.tsx` (Google sign-in live; SMS OTP requires paid Firebase Blaze) |

### Missing FZ-1 capabilities (to add additively)
- `.eml` ingestion + text link, inline image, and image attachment extraction (`missing`)
- Server-side QR decoding + local fixture short-link resolver (`missing`)
- Saved ML phishing classifier trained on static URL/text features only + training script & saved split (`missing`)
- Synthetic login log generator + anomaly detector: new location, impossible travel, odd hours (`missing`)
- Cross-channel correlator linking email + QR + login anomaly into 1 unified incident (`missing`)
- Analyst Incident View (list, timeline, plain-language explanation, status, notes) + Evaluation metrics panel (`missing`)
- Bonus: analyst feedback retraining, Hindi/Marathi fixture samples, sandboxed local fixture landing-page preview (`missing`)

## Rules
- Add only. Extend existing modules; never delete or duplicate existing features.
- Never open, fetch or scan a live suspicious link. Use inert fixtures only.
- Synthetic logs and approved datasets only. No real personal data.
- No hardcoded scores, incidents or metrics. Show honest errors.
- Keys stay on the server.

## Data
- Organizer test set: not yet added.
- Document datasets, log generation, assumptions and limits in `context/data.md`.

## Change log
- 2026-12-31: Audited codebase at commit `fd6f99c`, created `context/project.md` baseline for FZ-1 Quishing-to-Incident before coding.
- 2026-12-31: Added FZ-1 Quishing-to-Incident (additive `fz1_*` tables, `.eml` parser + server-side `zxing-cpp` QR decoder + local fixture short-link resolver, static-feature ML phishing classifier + saved split + training script, synthetic login log generator & anomaly detector, 3→1 cross-channel incident correlator, EN/HI/MR fixtures, sandboxed fixture HTML preview, analyst feedback retraining, flagship `/analyst/quishing` UI, `context/data.md`, and `tests/test_fz1.py`).
