"""Check Sudoku numbers and actual printed digits in the offline trial PDF."""

import os
import re
import shutil
from pathlib import Path

import pymupdf
from playwright.sync_api import sync_playwright


def read_grids(page):
    """Read each digit by position inside its vector square."""
    boxes = [
        d["rect"] for d in page.get_drawings()
        if d["rect"].width > 90 and abs(d["rect"].width - d["rect"].height) < .02
    ]
    spans = [
        s for block in page.get_text("dict")["blocks"]
        for line in block.get("lines", []) for s in line["spans"]
    ]
    for box in boxes:
        cells = [0] * 81
        for span in spans:
            if not re.fullmatch("[1-9]", span["text"]):
                continue
            x, y = span["origin"]
            if not box.contains(pymupdf.Point(x, y)):
                continue
            col = int((x - box.x0) * 9 / box.width)
            row = int((y - box.y0) * 9 / box.height)
            assert cells[row * 9 + col] == 0
            cells[row * 9 + col] = int(span["text"])
        yield cells


def check_solution(puzzle, answer):
    assert all(p == 0 or p == a for p, a in zip(puzzle, answer, strict=True))
    for i in range(9):
        start = i // 3 * 27 + i % 3 * 3
        box = [answer[start + j // 3 * 9 + j % 3] for j in range(9)]
        for unit in (answer[i * 9:i * 9 + 9], answer[i::9], box):
            assert set(unit) == set(range(1, 10))


def run():
    html = (Path(__file__).resolve().parents[1] / "index.html").read_text(encoding="utf-8")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM") or shutil.which("chromium"))
        page = browser.new_page(offline=True, accept_downloads=True)
        errors, requests = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("request", lambda r: requests.append(r.url) if r.url.startswith("http") else None)
        page.set_content(html)
        page.click("#modePro")
        page.click("[data-preset=lp-sudoku]")
        page.locator("#downloadBtn:enabled").wait_for(state="attached")
        count = page.get_by_label("Number of puzzles in section 1")
        for bad in ("", "0", "1.9", "201"):
            count.fill(bad)
            assert count.get_attribute("aria-invalid") == "true"
            assert "whole number" in page.locator("#progress").inner_text()
            assert page.locator("#downloadBtn").is_disabled()
            assert page.locator("#preview [data-page]").count() == 0

        # Three identically titled sections and both full and partial answer pages.
        for i, n in enumerate((1, 7, 13), start=1):
            page.get_by_label(f"Number of puzzles in section {i}").fill(str(n))
            page.get_by_label(f"Difficulty for section {i}").select_option("medium")
        page.fill("#fSeed", "paper-5")
        page.fill("#fTitle", "Study 日本")
        page.locator("#fTitleWarning").wait_for()
        title = page.locator("#fTitle")
        assert title.input_value() == "Study 日本"
        assert title.get_attribute("aria-invalid") == "true"
        assert title.get_attribute("aria-describedby") == "fTitleWarning"
        assert "U+65E5" in page.locator("#fTitleWarning").inner_text()
        assert page.locator("#preview [data-page]").count() == 0
        for selector in ("#downloadBtn", "#coverBtn", "#listingBtn"):
            assert page.locator(selector).is_disabled()

        title.fill("Café?")
        page.fill("#fSubtitle", "Test 🦉")
        page.click("#modeBeginner")
        page.get_by_role("button", name="Review Subtitle").click()
        assert page.locator("#fSubtitle:focus").count() == 1
        page.fill("#fSubtitle", "Twenty-one puzzles")
        page.locator("#coverBtn:enabled").wait_for(state="attached")
        assert title.get_attribute("aria-invalid") is None
        assert page.locator("#preview").get_by_text("Café?", exact=True).count() == 1

        # A pending or unprintable back cover must not invalidate the interior.
        page.fill("#cBlurb", "Word 🦉")
        assert page.locator("#coverBtn").is_disabled()
        page.locator("#cBlurbWarning").wait_for()
        assert page.locator("#downloadBtn").is_enabled()
        assert page.locator("#listingBtn").is_disabled()
        assert page.locator("#coverPreview svg").count() == 0
        page.fill("#cBlurb", "Line one\nLine two")
        page.locator("#coverBtn:enabled").wait_for(state="attached")
        assert page.locator("#listingBtn").is_enabled()
        assert page.locator("#cBlurbWarning").count() == 0
        with page.expect_download() as download:
            page.click("#downloadBtn")
        pdf = download.value.path().read_bytes()
        assert not errors and not requests
        browser.close()

    puzzles, answers = {}, {}
    with pymupdf.open(stream=pdf, filetype="pdf") as doc:
        assert len(doc) == 30
        assert "Café?" in doc[0].get_text()
        for page in doc:
            text = page.get_text()
            assert "FREETRIALPROOF" in "".join(text.split())
            grids = list(read_grids(page))
            if not grids:
                continue
            numbers = [int(x) for x in re.findall(r"Sudoku #(\d+)", text)]
            target = answers if "Solutions\n" in text else puzzles
            for number, grid in zip(numbers, grids, strict=True):
                assert number not in target
                target[number] = grid
                if target is puzzles:
                    assert f"{sum(bool(v) for v in grid)} clues" in text
        assert set(puzzles) == set(answers) == set(range(1, 22))
        for number, puzzle in puzzles.items():
            check_solution(puzzle, answers[number])
        print(len(doc), "watermarked pages,", len(answers), "Sudoku keys matched by number and position")


if __name__ == "__main__":
    run()
