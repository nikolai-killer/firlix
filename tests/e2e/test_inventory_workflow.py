"""Playwright journey against the running Compose web and API services."""

import os
from pathlib import Path
import re

import pytest

FRONTEND_URL = os.environ.get("FIRLIX_FRONTEND_URL", "http://localhost:8080")
USERNAME = os.environ.get("E2E_OPERATOR_USERNAME")
PASSWORD = os.environ.get("E2E_OPERATOR_PASSWORD")

pytestmark = pytest.mark.skipif(
    not USERNAME or not PASSWORD,
    reason="Set E2E_OPERATOR_USERNAME and E2E_OPERATOR_PASSWORD for the live-stack journey.",
)


def test_operator_can_import_scan_review_export_and_resume() -> None:
    from playwright.sync_api import expect, sync_playwright

    repo_root = Path(__file__).resolve().parents[2]
    supplier_file = repo_root / "docs" / "Bullyworld.txt"
    assert supplier_file.is_file()
    session_name = f"Playwright count {os.getpid()}"

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        page = browser.new_page(accept_downloads=True)
        page.set_default_timeout(20_000)
        page.add_init_script(
            """(() => {
              window.__firlixPlayedAudio = [];
              HTMLMediaElement.prototype.play = function () {
                window.__firlixPlayedAudio.push(this.currentSrc || this.src);
                return Promise.resolve();
              };
            })();"""
        )

        try:
            page.goto(FRONTEND_URL, wait_until="networkidle")
            expect(page.get_by_role("heading", name="Bei Firlix anmelden")).to_be_visible()
            page.get_by_role("radio", name="English").click()
            expect(page.get_by_role("heading", name="Sign in to Firlix")).to_be_visible()
            page.get_by_label("Username").fill(USERNAME or "")
            page.get_by_label("Password").fill(PASSWORD or "")
            page.get_by_role("button", name="Sign in").click()
            expect(page.get_by_role("heading", name="Choose a session")).to_be_visible()
            expect(page.get_by_role("radio", name="English")).to_be_checked()

            page.get_by_label("Session name").fill(session_name)
            page.get_by_role("radio", name="Deutsch").click()
            expect(page.get_by_role("heading", name="Sitzung auswählen")).to_be_visible()
            expect(page.get_by_label("Sitzungsname")).to_have_value(session_name)
            page.get_by_role("radio", name="English").click()
            expect(page.get_by_role("heading", name="Choose a session")).to_be_visible()
            expect(page.get_by_label("Session name")).to_have_value(session_name)
            page.get_by_role("button", name="Create session").click()
            expect(page.get_by_role("heading", name="Scan items")).to_be_visible()
            expect(page.get_by_role("radio", name="English")).to_be_checked()

            page.get_by_role("button", name="Katalog").click()
            page.get_by_label("Company name").fill("Playwright supplier")
            page.get_by_label("Discount (%)").fill("10")
            page.get_by_label("Priority").fill("1")
            page.get_by_role("button", name="Create company").click()
            expect(page.get_by_role("heading", name="Supplier catalog")).to_be_visible()

            page.get_by_label("Supplier file", exact=True).set_input_files(str(supplier_file))
            page.get_by_role("button", name="Preview import").click()
            expect(page.get_by_role("status").filter(has_text="rows checked")).to_be_visible(timeout=60_000)
            import_button = page.get_by_role("button", name=re.compile(r"Import \d+ valid rows?"))
            expect(import_button).to_be_enabled(timeout=60_000)
            import_button.click()
            expect(page.get_by_role("status").filter(has_text="imported")).to_be_visible(timeout=60_000)

            page.get_by_role("button", name="Scan", exact=True).click()
            scan_input = page.get_by_label("Scan barcode (EAN)")
            scan_input.fill("4063847112400")
            scan_input.press("Enter")
            expect(page.get_by_role("status").filter(has_text="scanned")).to_be_visible(timeout=20_000)
            expect(page.get_by_text("DC Batman", exact=False).first).to_be_visible()
            scan_input.fill("4063847112400")
            scan_input.press("Enter")
            expect(page.get_by_role("status").filter(has_text="scanned")).to_be_visible(timeout=20_000)
            expect(page.locator(".session-totals__row").nth(0)).to_contain_text("2")
            expect(page.locator(".session-totals__row").nth(1)).to_contain_text("2")
            page.get_by_role("radio", name="Deutsch").click()
            expect(page.get_by_role("heading", name="Artikel scannen")).to_be_visible()
            expect(page.locator(".session-totals__row").nth(0)).to_contain_text("2")
            expect(page.locator(".session-totals__row").nth(1)).to_contain_text("2")
            expect(page.get_by_text("DC Batman", exact=False).first).to_be_visible()
            page.get_by_role("radio", name="English").click()
            expect(page.get_by_role("heading", name="Scan items")).to_be_visible()
            expect(page.locator(".session-totals__row").nth(0)).to_contain_text("2")
            expect(page.locator(".session-totals__row").nth(1)).to_contain_text("2")

            page.get_by_role("combobox", name="Not-found sound").select_option("fail2")
            expect(page.get_by_role("status").filter(has_text="Sound saved")).to_be_visible()
            scan_input.fill("0000000000000")
            scan_input.press("Enter")
            expect(page.get_by_role("status").filter(has_text="was not found")).to_be_visible(timeout=20_000)
            page.wait_for_function("window.__firlixPlayedAudio.length > 0")

            page.get_by_role("button", name="Review session").click()
            expect(page.get_by_role("heading", name=session_name)).to_be_visible()
            expect(page.locator(".review-stats .review-stat").nth(0)).to_contain_text("3")
            expect(page.locator(".review-stats .review-stat").nth(1)).to_contain_text("2")
            with page.expect_download() as download_info:
                page.get_by_role("button", name="Download CSV").click()
            download = download_info.value
            assert download.suggested_filename.endswith(".csv")

            page.get_by_role("button", name="Back to sessions").click()
            page.get_by_role("button", name="Sign out").click()
            page.reload(wait_until="networkidle")
            expect(page.get_by_role("heading", name="Bei Firlix anmelden")).to_be_visible()
            expect(page.get_by_role("radio", name="Deutsch")).to_be_checked()
            page.get_by_role("radio", name="English").click()
            expect(page.get_by_role("heading", name="Sign in to Firlix")).to_be_visible()
            page.get_by_label("Username").fill(USERNAME or "")
            page.get_by_label("Password").fill(PASSWORD or "")
            page.get_by_role("button", name="Sign in").click()
            expect(page.get_by_role("heading", name="Choose a session")).to_be_visible()
            page.get_by_role("button", name=f"Continue session {session_name}").click()
            expect(page.get_by_role("heading", name="Scan items")).to_be_visible()
            expect(page.get_by_text("2", exact=True).first).to_be_visible()
            expect(page.get_by_text("DC Batman", exact=False).first).to_be_visible()
        finally:
            browser.close()
