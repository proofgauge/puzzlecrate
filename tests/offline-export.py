"""Optional browser smoke test for the public, watermarked app."""

import os
import shutil
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright

html = (Path(__file__).resolve().parents[1] / "index.html").read_text(encoding="utf-8")
with sync_playwright() as playwright, TemporaryDirectory() as folder:
    executable = os.environ.get("CHROMIUM") or shutil.which("chromium")
    browser = playwright.chromium.launch(executable_path=executable)
    page = browser.new_page(offline=True, accept_downloads=True)
    errors = []
    requests = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda req: requests.append(req.url) if req.url.startswith("http") else None)
    page.set_content(html)
    page.click("#modePro")
    for preset in ("kids-ws", "maze-book"):
        page.click(f"[data-preset={preset}]")
        page.locator("#downloadBtn:enabled").wait_for(state="attached")
        assert page.locator("#fSeed").is_visible()
        # Check the button synchronously, before the delayed rebuild can finish.
        disabled = page.locator("#fSeed").evaluate("""seed => {
            for (const value of ["paper-4", "paper-5"]) {
                seed.value = value;
                seed.dispatchEvent(new Event("input", {bubbles: true}));
            }
            return document.getElementById("downloadBtn").disabled;
        }""")
        assert disabled, "old book still available after editing the seed"
        with page.expect_download() as download:
            page.click("#downloadBtn")
        result = download.value
        assert "paper-5-free-trial-watermarked" in result.suggested_filename
        target = Path(folder) / (preset + ".pdf")
        result.save_as(target)
        text = subprocess.check_output(["pdftotext", "-raw", str(target), "-"]).decode()
        pages = ["".join(p.split()) for p in text.split("\f") if p.strip()]
        assert any("paper-5" in p for p in pages)
        assert all("FREETRIALPROOF" in p for p in pages)
        print(preset, len(pages), "watermarked pages")
    browser.close()
    assert not requests, requests
    assert not errors, errors
