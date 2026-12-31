from __future__ import annotations

import asyncio
import base64
import os
import re
from html.parser import HTMLParser
from pathlib import Path
from typing import Optional
from urllib.parse import urlparse

FIXTURES_DIR = Path(__file__).resolve().parent.parent / "safe_preview_fixtures"

# Explicit allowlist mapping ONLY harmless demo .example URLs -> local HTML fixtures.
# NEVER fetch, resolve, or navigate to any URL from an email!
SAFE_PREVIEW_FIXTURE_MAP: dict[str, str] = {
    "http://sbi-kyc-verify.example/login": "apexbharat_kyc.html",
    "https://sbi-kyc-verify.example/login": "apexbharat_kyc.html",
    "http://hdfc-kyc-demo.example/update": "apexbharat_kyc.html",
    "https://hdfc-kyc-demo.example/update": "apexbharat_kyc.html",
    "http://kisanbank-kyc.example/login": "apexbharat_kyc.html",
    "http://bit.ly/parcel-customs-demo.example": "swiftparcel_fee.html",
    "https://bit.ly/parcel-customs-demo.example": "swiftparcel_fee.html",
    "http://swiftparcel-fee.example/pay": "swiftparcel_fee.html",
    "http://bill-pay-notice.example/pay": "voltgrid_bill.html",
    "https://bill-pay-notice.example/pay": "voltgrid_bill.html",
    "http://voltgrid-bill.example/pay": "voltgrid_bill.html",
}

# Fictional brand labels inside our local fixtures (matched against link hostnames)
KNOWN_FIXTURE_BRANDS: list[tuple[str, str]] = [
    ("ApexBharat Bank", "apexbharat"),
    ("SwiftParcel Express", "swiftparcel"),
    ("VoltGrid Power", "voltgrid"),
]

_CANDIDATE_CHROME_PATHS = [
    os.environ.get("PLAYWRIGHT_CHROME_PATH", ""),
    r"C:\Users\win10_win11\AppData\Local\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
]


def _normalize_lookup_url(raw_url: str) -> str:
    return raw_url.strip().rstrip("/").lower()


def resolve_fixture_path(raw_url: str) -> Optional[Path]:
    """Return an explicit allowlisted local HTML file path, or None if unmapped."""
    key = _normalize_lookup_url(raw_url)
    filename = SAFE_PREVIEW_FIXTURE_MAP.get(key)
    if not filename:
        return None
    target = (FIXTURES_DIR / filename).resolve()
    # Defense-in-depth: strictly inside FIXTURES_DIR
    if target.parent != FIXTURES_DIR.resolve() or not target.is_file():
        return None
    return target


def _find_browser_executable() -> Optional[str]:
    for p in _CANDIDATE_CHROME_PATHS:
        if p and Path(p).is_file():
            return p
    return None


class _FixtureInspector(HTMLParser):
    """Static DOM analyzer fallback & cross-check for password/OTP/card/form-action findings."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.password_fields: list[str] = []
        self.otp_fields: list[str] = []
        self.card_fields: list[str] = []
        self.form_actions: list[str] = []
        self.text_parts: list[str] = []
        self.labels_by_for: dict[str, str] = {}
        self._current_for: Optional[str] = None
        self._current_label: list[str] = []
        self._inputs: list[dict[str, str]] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, Optional[str]]]) -> None:
        t = tag.lower()
        ad = {k.lower(): (v or "") for k, v in attrs}
        if t == "form":
            action = ad.get("action", "").strip()
            if action:
                self.form_actions.append(action)
        elif t == "label":
            self._current_for = ad.get("for")
            self._current_label = []
        elif t == "input":
            self._inputs.append(ad)

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() == "label" and self._current_for is not None:
            self.labels_by_for[self._current_for] = " ".join("".join(self._current_label).split())
            self._current_for = None
            self._current_label = []

    def handle_data(self, data: str) -> None:
        self.text_parts.append(data)
        if self._current_for is not None:
            self._current_label.append(data)

    def finalize(self, url_hostname: str) -> dict:
        for inp in self._inputs:
            itype = inp.get("type", "text").lower()
            name = inp.get("name", "")
            iid = inp.get("id", "")
            placeholder = inp.get("placeholder", "")
            label = self.labels_by_for.get(iid, "") or placeholder or name or itype
            blob = f"{itype} {name} {iid} {placeholder} {label}".lower()

            if itype == "password":
                self.password_fields.append(label)
            if any(k in blob for k in ("otp", "one-time", "verification code", "ओटीपी")):
                self.otp_fields.append(label)
            if any(k in blob for k in ("card", "cvv", "expiry", "debit", "credit")):
                self.card_fields.append(label)

        full_text = " ".join(self.text_parts)
        host_low = (url_hostname or "").lower()
        brand_mismatches: list[str] = []
        for brand_name, host_token in KNOWN_FIXTURE_BRANDS:
            if brand_name.lower() in full_text.lower() and host_token not in host_low:
                brand_mismatches.append(
                    f"Page displays '{brand_name}', which does not match the link domain '{url_hostname}'."
                )

        # Deduplicate preserving order
        def _uniq(items: list[str]) -> list[str]:
            return list(dict.fromkeys(x for x in items if x))

        return {
            "password_fields": _uniq(self.password_fields),
            "otp_fields": _uniq(self.otp_fields),
            "card_fields": _uniq(self.card_fields),
            "form_actions": _uniq(self.form_actions),
            "brand_mismatches": _uniq(brand_mismatches),
        }


def _render_with_playwright_sync(html: str, url_hostname: str) -> tuple[str, list[str], dict]:
    """Render local HTML inside a fresh isolated headless Playwright context.

    Security controls enforced:
    - java_script_enabled=False
    - service_workers='block'
    - accept_downloads=False
    - ALL network requests aborted via page.route('**/*', abort)
    - Uses set_content(html), NEVER page.goto(remote_url)
    """
    from playwright.sync_api import sync_playwright

    blocked_requests: list[str] = []
    exe = _find_browser_executable()

    with sync_playwright() as p:
        launch_kwargs: dict = {
            "headless": True,
            "args": [
                "--no-sandbox",
                "--disable-setuid-sandbox",
                "--disable-dev-shm-usage",
                "--disable-gpu-sandbox",
                "--disable-background-networking",
                "--disable-sync",
                "--no-first-run",
            ],
        }
        if exe:
            launch_kwargs["executable_path"] = exe

        browser = p.chromium.launch(**launch_kwargs)
        try:
            context = browser.new_context(
                viewport={"width": 960, "height": 640},
                java_script_enabled=False,
                service_workers="block",
                accept_downloads=False,
                ignore_https_errors=False,
            )
            page = context.new_page()

            def _abort_all(route):
                blocked_requests.append(route.request.url)
                route.abort()

            page.route("**/*", _abort_all)
            page.set_content(html, wait_until="load")

            # Read rendered DOM text/forms too (cross-checks static parser)
            rendered_html = page.content()
            png_bytes = page.screenshot(type="png", full_page=True)
            context.close()
        finally:
            browser.close()

    inspector = _FixtureInspector()
    inspector.feed(rendered_html)
    findings = inspector.finalize(url_hostname)
    data_url = "data:image/png;base64," + base64.b64encode(png_bytes).decode("ascii")
    return data_url, blocked_requests, findings


def render_safe_preview_sync(raw_url: str, override_html: Optional[str] = None) -> dict:
    """Return a sandboxed Simulated Preview for allowlisted demo URLs only.

    For unmapped URLs, immediately returns 'Preview unavailable for safety' without
    launching a browser or touching the network.
    """
    if override_html is not None:
        html = override_html
        parsed_host = (urlparse(raw_url).hostname or raw_url).lower()
        fixture_name = "test-override.html"
    else:
        fixture_path = resolve_fixture_path(raw_url)
        if fixture_path is None:
            return {
                "available": False,
                "simulated": True,
                "label": "Simulated preview",
                "status": "unavailable",
                "message": "Preview unavailable for safety",
                "url": raw_url,
                "screenshot_data_url": None,
                "findings": None,
                "blocked_requests_count": 0,
            }
        html = fixture_path.read_text(encoding="utf-8")
        parsed_host = (urlparse(raw_url).hostname or "").lower()
        fixture_name = fixture_path.name

    screenshot_data_url, blocked, findings = _render_with_playwright_sync(html, parsed_host)

    return {
        "available": True,
        "simulated": True,
        "label": "Simulated preview",
        "status": "ok",
        "message": "Rendered locally in an isolated headless browser with JavaScript disabled, downloads and service workers blocked, and all network requests aborted.",
        "url": raw_url,
        "fixture_name": fixture_name,
        "screenshot_data_url": screenshot_data_url,
        "findings": findings,
        "blocked_requests_count": len(blocked),
        "external_requests_made": 0,
    }


async def render_safe_preview(raw_url: str) -> dict:
    return await asyncio.to_thread(render_safe_preview_sync, raw_url)
