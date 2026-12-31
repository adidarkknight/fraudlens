# FraudLens: project context

## Product
FraudLens warns people about scams before they lose money, in English and Hindi.

## Target problem statement
Incursion 2027, Firewall Zero, **FZ-2 MuleTrace India**: find activity possibly linked to mule accounts, show how accounts and transactions connect, and explain why to an analyst.

## Existing features (audited against commit `2127a08`)
| Feature | Status | Notes |
|---|---|---|
| Scam message and link check with reasons | `done` | `web/src/app/scan/page.tsx`, `backend/app/api/v1/scans.py` (masking, rules, Safe Browsing, Gemini AI fallback) |
| Payment intent questions | `done` | Quick Questions API + `web/src/app/payment-guard/page.tsx` (`70%+` modal with 3 yes/no questions & WebAuthn biometrics) |
| Call flags and number lookup | `done` | `web/src/app/call-flags/page.tsx`, `backend/app/api/v1/calls.py`, Android `CallScreeningService` offline cache |
| Email phishing analyzer | `done` | `backend/app/api/v1/gmail.py`, `web/src/components/gmail-panel.tsx` (`gmail.readonly` OAuth, SPF/DKIM/DMARC/reply-to/attachments) |
| Fraud reporting and tracking, victim help, SOS 1930 | `done` | `web/src/app/report/page.tsx`, `backend/app/api/v1/reports.py`, ReportLab PDF, press-and-hold `1930` SOS |
| Scam news feed | `done` | `web/src/app/news/page.tsx`, `backend/app/api/v1/news.py` (real Indian financial scam RSS feeds) |
| Ask FraudLens chat and voice | `done` | `web/src/components/ask-fraudlens.tsx`, `backend/app/api/v1/assistant.py`, inline EN/HI switcher, encrypted Voice Messages (`gemini-3.5-transcribe` + `gemini-3.8-flash-lite-tts`) |
| Sign in, profile, sidebar, light/dark, help guide | `done` | Google sign-in live (SMS OTP requires paid Firebase Blaze), Light/Dark only, `390px` mobile frame, Bulb Inspector Help Guide with inline EN/HI switcher |
| Learn how fraud happens, risk profile, Family Protect | `done` | `learn/page.tsx`, `risk-profile/page.tsx`, `family/page.tsx`, `backend/app/api/v1/family.py` |
| UPI QR payee announcer, email breach check | `partial` | Payee announcer `done` (merged into `web/src/app/payment-guard/page.tsx` with `jsqr` + TTS; also on Android). Email breach check intentionally removed in `84e3489`/`2127a08` (`HIBP_API_KEY` is paid). |
| Analyst and Admin (admin accounts only) | `done` | `web/src/app/analyst/page.tsx`, `web/src/app/admin/page.tsx`, `backend/app/api/v1/alerts.py`, `admin.py` (server-side RBAC + WebSocket live alerts) |

## New features for FZ-2 (under Analyst)
1. Load a labelled synthetic transaction graph (accounts, devices, beneficiaries, transfers).
2. Account behaviour alerts: sudden activity change, fan-in, fan-out, rapid onward transfer.
3. Connected-account graph: shared devices, beneficiaries, repeat counterparties, cycles.
4. Money trail with splits and merges, plus replay over time.
5. Alert detail: risk score, plain-language reasons, supporting transactions.
6. Legitimate-account view showing why it was not flagged.
7. Metrics: precision, recall, false-alert rate, against a simple baseline.
8. Case summary and graph export (GraphML).

## Rules
- Add only. Do not delete or duplicate existing features.
- Synthetic or organizer-approved data only. No real personal or financial data, no real money actions.
- PaySim, IEEE-CIS and Elliptic are method references, not Indian UPI records.
- Alerts mean "needs review", never proof of wrongdoing.
- Results come from the backend. Never hardcode alerts or metrics.
- Test labels are never used as detection inputs.
- API keys stay on the server.

## Data
- Organizer graph: not yet added. Until then use a generated graph, clearly labelled.
- Document generation method, assumptions and limitations in `context/data.md`.

## Change log
- 2026-12-31: Audited codebase at commit `2127a08` and recorded baseline status in `context/project.md` before starting FZ-2 MuleTrace India.
- 2026-12-31: Added FZ-2 MuleTrace India (additive `mt_*` tables via Alembic `1f25c25e93fa`, synthetic generator + configurable CSV/JSON loader, NetworkX + optional LogisticRegression detector, held-out evaluation vs ₹50,000 baseline, Cytoscape.js `/analyst/muletrace` workspace with replay/case summary/GraphML export, `context/data.md`, and `tests/test_muletrace.py`). All 52 pytest tests and Next.js 20/20 build passed.
