from __future__ import annotations

import io
from email.message import EmailMessage
from unittest.mock import patch

import pytest
import qrcode
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture()
def client() -> TestClient:
    return TestClient(app)


def _build_eml_bytes_with_qr() -> bytes:
    qr_img = qrcode.make("http://bit.ly/parcel-customs-demo.example")
    buf = io.BytesIO()
    qr_img.save(buf, format="PNG")
    qr_bytes = buf.getvalue()

    msg = EmailMessage()
    msg["From"] = "SBI Alert <alerts@notify.example>"
    msg["Reply-To"] = "collect@other.example"
    msg["To"] = "user@test.example"
    msg["Cc"] = "copy@test.example"
    msg["Subject"] = "शेवटची सूचना: Urgent KYC & QR fee"
    msg["Authentication-Results"] = "spf=fail dkim=fail dmarc=fail"
    msg.set_content("तातडीने केवायसी अपडेट करा आणि ओटीपी सांगा.")
    msg.add_alternative(
        '<p>Click <a href="http://sbi-kyc-verify.example/login">https://onlinesbi.sbi/kyc</a></p>',
        subtype="html",
    )
    msg.add_attachment(qr_bytes, maintype="image", subtype="png", filename="customs-qr.png")
    return msg.as_bytes()


def test_eml_upload_decodes_qr_html_mismatch_and_marathi_offline(client: TestClient) -> None:
    eml_bytes = _build_eml_bytes_with_qr()
    with patch("httpx.AsyncClient") as mock_http:
        res = client.post(
            "/api/v1/gmail/alerts/inspect-eml",
            files={"file": ("suspicious.eml", eml_bytes, "message/rfc822")},
        )
        mock_http.assert_not_called()

    assert res.status_code == 200
    data = res.json()
    assert data["is_eml_upload"] is True
    assert data["risk_level"] == "high"
    assert data["cc_recipients"] == ["copy@test.example"]
    qr_items = [x for x in data["suspicious_items"] if x["kind"] == "qr"]
    assert len(qr_items) == 1
    assert qr_items[0]["value"] == "http://bit.ly/parcel-customs-demo.example"
    assert any("actually points to" in r for r in data["reasons_en"])


def test_eml_upload_detects_marathi_only_email(client: TestClient) -> None:
    msg = EmailMessage()
    msg["From"] = "Power Desk <bills@notice.example>"
    msg["To"] = "user@test.example"
    msg["Subject"] = "शेवटची सूचना: आज रात्री वीज कनेक्शन खंडित होईल"
    msg.set_content("तातडीने बिल भरा आणि ओटीपी सांगा.")
    res = client.post(
        "/api/v1/gmail/alerts/inspect-eml",
        files={"file": ("marathi.eml", msg.as_bytes(), "message/rfc822")},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["risk_level"] in {"medium", "high"}
    assert any("Marathi" in r for r in data["reasons_en"])


def test_eml_upload_rejects_empty_file(client: TestClient) -> None:
    res = client.post(
        "/api/v1/gmail/alerts/inspect-eml",
        files={"file": ("empty.eml", b"", "message/rfc822")},
    )
    assert res.status_code == 400
