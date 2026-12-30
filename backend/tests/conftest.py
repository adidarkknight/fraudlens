from __future__ import annotations

import os
import tempfile

from cryptography.fernet import Fernet

# Configure one isolated, deterministic test environment for the whole pytest session.
_tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_tmp_db.close()

os.environ["DATABASE_URL"] = f"sqlite:///{_tmp_db.name}"
os.environ["APP_ENV"] = "test"
os.environ["DEV_AUTH_MODE"] = "true"
os.environ["DEV_AUTH_SECRET"] = "fraudlens-test-secret"
os.environ["FIELD_ENCRYPTION_KEY"] = Fernet.generate_key().decode()
# Disable live Gemini calls during deterministic offline test suite
os.environ["GEMINI_API_KEY"] = ""
os.environ["GOOGLE_WEB_RISK_API_KEY"] = ""
os.environ["GOOGLE_SAFE_BROWSING_API_KEY"] = ""
os.environ["GOOGLE_OAUTH_CLIENT_ID"] = ""
os.environ["GOOGLE_OAUTH_CLIENT_SECRET"] = ""
os.environ["RATE_LIMIT_PER_MINUTE"] = "500"
