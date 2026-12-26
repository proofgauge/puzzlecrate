"""Optional browser smoke test for the public, watermarked app."""

import os
import re
import shutil
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

import pymupdf
from playwright.sync_api import sync_playwright
from printed_mazes import verify_mazes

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
        if preset == "maze-book":
            verify_mazes(target, 50)

    # Two word-search sections separated by a maze section. The word-search
    # counter continues after the break and the maze counter starts at one.
    for i, (kind, count) in enumerate([("wordsearch", 3), ("maze", 2), ("wordsearch", 4)], 1):
        page.get_by_label(f"Puzzle type for section {i}").select_option(kind)
        page.get_by_label(f"Difficulty for section {i}").select_option("easy")
        page.get_by_label(f"Number of puzzles in section {i}").fill(str(count))
    with page.expect_download() as download:
        page.click("#downloadBtn")
    mixed = Path(folder) / "mixed.pdf"
    download.value.save_as(mixed)
    verify_mazes(mixed, 2)
    words, keys = [], []
    with pymupdf.open(mixed) as document:
        for printed in document:
            text = printed.get_text()
            assert "FREETRIALPROOF" in "".join(text.split())
            target_labels = keys if "Solutions\n" in text else words
            target_labels.extend(
                (title, int(number))
                for title, number in re.findall(r"^(.+?) #(\d+)$", text, re.MULTILINE)
                if title != "Maze"
            )
    assert words == keys and [number for _, number in words] == list(range(1, 8))
    print("Mixed trial book matched seven numbered word searches and two mazes")
    browser.close()
    assert not requests, requests
    assert not errors, errors
