# FZ-1 Quishing-to-Incident — Data, ML Model, Log Generation & Run Steps

## Safety & Privacy Guarantee
- **Never visits live suspicious links.** Shortened URLs are resolved strictly via a local inert fixture map (`backend/data/fz1/shortener_fixtures.json`).
- **QR codes decoded server-side** using `zxing-cpp` from MIME inline (`cid:`) and attached email images (`image/*`) without executing HTML, JavaScript, or attachments.
- **Sandboxed landing-page preview** renders local inert fixture HTML inside `<iframe sandbox="">` with `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox`.

## ML Phishing Classifier (`backend/scripts/train_phishing_model.py`)
- **Static features only (14 features)** — strictly computable **without visiting the page**: URL length, IP literal, `@`, `//` redirect, domain hyphen, subdomain depth, HTTPS flag, shortener match, suspicious TLD, digit ratio, domain Shannon entropy, brand/official-domain mismatch, path keyword hits, and EN/HI/MR message urgency cues.
- **Public dataset note:** Mirrors the non-network lexical subset of the **UCI Phishing Websites** dataset & **PhishTank** URL heuristics (live/DOM/WHOIS features intentionally excluded to obey the offline safety rule). The current saved split (`backend/data/fz1/dataset_split.json`) uses 48 inert multilingual phishing/benign fixtures (`seed=2027`, 70/30 stratified split). Drop in an organizer or UCI static CSV/JSON anytime via **Evaluation & Feedback → Evaluate Organizer Test Set**.
- **Saved artifacts:** `backend/data/fz1/phishing_clf.joblib`, `model_meta.json`, `dataset_split.json`.
- **Feedback loop:** Admin analysts can mark incidents True Phishing / Benign (`POST /api/v1/fz1/feedback`) and trigger retraining (`POST /api/v1/fz1/model/retrain`).

## Synthetic Login Log Generation (`backend/app/services/log_anomaly.py`)
- Seeded generator (`seed=2027`) creates 4 synthetic user profiles (`usr_aarav` Delhi, `usr_priya` Mumbai, `usr_rohan` Pune, `usr_meera` Bengaluru).
- Baseline: 5 daytime logins (10:00–19:00 IST) per user from home city and normal device.
- Injected downstream attacks aligned to the EN/HI/MR quishing fixtures:
  - `usr_aarav` → `Frankfurt` (+18 min) → **impossible travel** (`> 900 km/h`) + **new location**.
  - `usr_priya` → `Singapore` (02:14 IST) → **impossible travel** + **new location** + **odd hours** (`00:00–05:00 IST`).
  - `usr_rohan` → `Moscow` (+35 min) → **impossible travel** + **new location**.
- Detector reads zero ground-truth labels (`label_is_attack` is stored strictly for audit/evaluation).

## Run Steps
1. Retrain model (optional — auto-created on first call): `cd d:\fraudlens\backend && .\.venv\Scripts\python.exe scripts\train_phishing_model.py`
2. Database migration (already applied to Supabase): `.\.venv\Scripts\alembic.exe upgrade head`
3. Start FastAPI (`0.0.0.0:8000`) & Next.js (`localhost:3000`).
4. Sign in with an **admin** account → open **Quishing-to-Incident** in the sidebar (or `/analyst` → **Launch FZ-1 Console**).
5. Click **Run EN/HI/MR Pipeline** to ingest all 4 inert `.eml` fixtures (English, Hindi, Marathi, plus benign RBI bulletin), generate synthetic login logs, watch **3 raw alerts collapse into 1 correlated incident**, preview the inert sandbox page, record feedback, and run evaluation.
