# PuzzleCrate

**Create print-ready puzzle books for Amazon KDP, Etsy and Teachers Pay Teachers, offline. Pay once and keep 100% of your royalties.**

**Try it free:** https://proofgauge.github.io/puzzlecrate/

![PuzzleCrate landing page and free generator](docs/screenshot.png)

PuzzleCrate makes Sudoku, Word Search, Maze, Cryptogram and Word Scramble books with answer keys, KDP-correct margins and fully embedded fonts. It is one web page that runs entirely in your browser: no install, no account, no tracking, and nothing is uploaded.

**Who it is for:** people who sell low-content and activity books on Amazon KDP, teachers who sell worksheets on TpT, and Etsy sellers of printables. You do not need any technical knowledge.

## Start in 3 steps

1. **Open** https://proofgauge.github.io/puzzlecrate/ (or download `index.html` from this page and double-click it; it works without internet).
2. **Pick a book**, for example "Large Print Sudoku Book" or "Kids Word Search Pack". The preview shows every page with the KDP margin guides and a green "Margins OK for KDP" badge.
3. **Download** the PDF. The free version saves the whole finished book with a "FREE TRIAL" watermark on every page, so you can check every page before you buy. Standard and Studio make the same book (same settings and seed) without the watermark. Step 4 then makes the matching KDP cover.

## Why sellers choose it

- **Every puzzle is checked.** A solver proves each Sudoku has exactly one solution, every word-search word is verified at its answer-key position, every maze has exactly one path, and every cryptogram decodes back to its sentence.
- **KDP margins you can see.** The preview draws the safe area and the gutter (the extra space on the binding side, so nothing disappears into the spine). The gutter follows KDP's page-count table plus 1/8 inch. Anything outside the margins is flagged before you upload.
- **A matching KDP cover.** Step 4 makes a full-wrap paperback cover (back, spine and front in one PDF) sized with KDP's cover formula: trim size plus 1/8 inch bleed on every side, and a spine width from your page count and paper (white 0.002252 in or cream 0.0025 in per page). Spine text is added only when KDP allows it (more than 79 pages), and the back keeps a white area where KDP prints the barcode. 3 designs, 7 color themes, optional large-print badge.
- **Listing images for your store page.** Step 5 turns your real pages and cover into 7 JPGs in one ZIP: an Etsy listing photo (2700 × 2025), a square cover mockup that also works as a TpT thumbnail, a look-inside picture, a puzzle next to its answer key, a Pinterest pin (1000 × 1500), an Amazon A+ banner (970 × 600) and the front cover alone.
- **Fonts embedded.** KDP requires embedded fonts. PuzzleCrate embeds Liberation Sans in every PDF.
- **100% offline.** Checked with [offline-proof](https://github.com/proofgauge/offline-proof): 0 network requests while building and downloading a book.
- **Reproducible.** A seed (a short code) recreates exactly the same book later.

## Editions

| | Free | Standard **$49** one-time | Studio **$79** one-time |
|---|---|---|---|
| Live preview of the whole book with KDP guides | ✓ | ✓ | ✓ |
| PDF export | The full book (up to 200 pages), watermark on every page | Books up to 200 pages, no watermark | Books up to 200 pages, no watermark |
| Answer keys, title, copyright and clickable contents pages | ✓ (watermarked) | ✓ | ✓ |
| Full-wrap KDP cover (back, spine, front) | ✓ (watermarked) | ✓ | ✓ |
| Listing images: Etsy, TpT, Pinterest, Amazon A+, cover mockup (7 JPGs) | ✓ (watermarked) | ✓ | ✓ |
| All 16 KDP paperback trim sizes, bleed, automatic gutter, seeds | preview | ✓ | ✓ |
| Your own words (paste or CSV) + 18 themed word packs | preview | ✓ | ✓ |
| Mixed activity books (several puzzle types in one book) | preview | — | ✓ |
| Series builder with duplicate check | — | — | ✓ |
| TpT worksheet layout (Name & Date line) | preview | — | ✓ |
| Generation history log | — | — | ✓ |
| Plain-English commercial license | — | ✓ | ✓ |

Standard and Studio are sold on the [PuzzleCrate website](https://proofgauge.github.io/puzzlecrate/#pricing) as a ZIP download (the app as one HTML file, a quick-start guide, the commercial license and the word packs). No subscription.

## Words you will see

- **Trim size**: the final width and height of your printed book after it is cut.
- **Gutter (inside margin)**: the extra space on the binding side so nothing disappears into the spine.
- **Bleed**: extra edge area for backgrounds that reach the page edge. Most puzzle books don't need it.
- **Seed**: a short code that recreates exactly the same book later. Change it to get different puzzles.
- **Answer key**: the solutions pages at the back of the book.
- **Full-wrap cover**: one image with the back cover, the spine and the front cover side by side, the way KDP prints a paperback cover.
- **Spine**: the narrow strip on the book's binding edge. Its width depends on how many pages the book has.

## What is in this repository

The public website and free version are in `index.html` (one self-contained
file, about 2.1 MB with the fonts built in). The paid editions are not
published here. The separate tests are only for development.

## Check the text before printing

The PDF uses embedded Liberation Sans and WinAnsi encoding. A browser can
preview characters using another font that the PDF cannot print. For example,
entering `Study 日本` as the book title used to produce `Study ??` on paper.
The editor now keeps your input, marks the field and pauses the affected
preview and downloads. **Review** opens the field, including hidden Pro
settings. Replace unsupported characters, for example with `Café?`, and wait
for the updated preview. A literal question mark is valid.

The check applies to text printed on each output. A back cover text error
pauses the cover and listing images while keeping a valid interior available.
Seeds only need printable characters when printed on the copyright page.
New lines work in the extra copyright text and back cover text. The checker
does not translate text or add new fonts. Check longer lines for fit in the
preview. If the browser cannot save the draft, copy your edits before closing.

Run `node --test tests/print-text.test.cjs` with Node.js 20 or later to check
the embedded fonts, SVG text, PDF bytes and recovery after an invalid edit.
The offline browser test in `tests/offline-sudoku.py` also checks the controls
and reads the corrected title back from the downloaded trial PDF.

## Checking answer keys

A listed word can appear more than once by chance. The answer key circles
each location allowed by the selected difficulty. A word still gets one
checkbox. A palindrome read in both directions on the same cells gets one
circle. The seeded letters stay unchanged.

Run `node --test tests/answer-keys.test.cjs` with Node.js 20 or later.
The 12×12 example with seed `paper-5`, across and down, uses SUN, MOON, SKY,
RAY, DAY and SEA. MOON starts down at row 3, column 8 and across at row 4,
column 7. Both are correct. Previously only the first was marked.
The tests independently scan 300 word searches and check 200 rectangular
mazes, including separate tests for damaged passages and incorrect answers.

### Maze and word-search numbering

In Maze Adventure Book, the 20 easy, 20 medium and 10 hard mazes now run
from #1 through #50 on both the puzzle pages and the solution pages.
Each puzzle type has its own counter. With three word searches, two mazes
and four more word searches, the second word-search section starts at #4.
The numbers change only the labels. Seeds and puzzle layouts stay the same.

When you edit settings, wait for the new preview before downloading.
To check the printed output, install Python 3.10 or later, Playwright,
PyMuPDF, Chromium and Poppler's `pdftotext`. Run
`python tests/offline-export.py` and set `CHROMIUM` to the executable path
if necessary. The test downloads watermarked trial PDFs offline into a
temporary directory. It compares the printed walls of each maze with its
answer and follows the solution from entrance to exit to check that it
never crosses a wall. A mixed book checks both numbering sequences.

### Sudoku numbering and validation

Sudoku numbers continue across sections, even when two sections have the
same difficulty. For example, three Medium sections of 1, 7 and 13 puzzles
previously had three different answers labelled Sudoku #1. They now run
from #1 through #21 in both the puzzles and the answer key. The subtitle
shows the actual clue count. Difficulty is a generation target and
individual puzzles vary. The number and subtitle changes leave the grids
unchanged for a given seed and section setup.

An invalid section count used to silently become another number. For
example, entering 1.9 produced one puzzle. The app now pauses generation
until every count is a whole number from 1 to 200. Editing a long book
cancels superseded preview work between generation batches.

The Node tests also independently solve 100 seeded Sudoku puzzles, check
all four levels and reject malformed grids, inconsistent clues and
ambiguous answers. For an end-to-end check install PyMuPDF alongside
Playwright and Chromium, then run `python tests/offline-sudoku.py`.
This reads all 21 puzzles and answers back from their printed positions
in a 30-page trial PDF and checks every watermark offline.

## How this was built (Grok Bot scope)

PuzzleCrate was built with **Grok Bot**, xAI's AI assistant: it wrote the code, the automated tests (5,000 generated puzzles checked per run), the PDF checks (pdfinfo / pdffonts / page renders), the headless-browser tests and this README. The owner (a person) decided what to build and approved each step before publishing. The tool itself uses no AI at run time.

## Fonts

Liberation Sans © 2010 Google Corporation, © 2012 Red Hat, Inc., licensed under the SIL Open Font License 1.1 (full text inside the app, under "Font license").

## Disclaimer

PuzzleCrate is provided “as is”, without warranty of any kind. Technology and the rules of platforms such as Amazon KDP, Etsy and Teachers Pay Teachers can change at any time, so nothing here is guaranteed to be accepted. Listing approval, review approval and sales are not guaranteed. The author accepts no liability for any loss, damage or claims arising from the use of this tool, and no liability for leaked license files, download links or API keys, or for any resulting damages or claims.
