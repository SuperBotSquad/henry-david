---
description: Takes one finished book to KDP-ready proofs - backup, print checks, print-ready images, full-wrap cover, interior and cover PDFs, operator review. Called from build-book Gate 5, or run on its own for a finished book. Uploads nothing.
---

# KDP-Ready Workflow

Take one finished book in the Studio to KDP-ready proofs: a black & white paperback interior PDF and a
full-wrap cover PDF at KDP's exact size. One job, one check: **`preflight` reports 0 errors, both PDFs are
the sizes KDP expects, and the operator has looked at the proofs.**

Called from `build-book.md` Gate 5. Uses the `facgf_studio` skill only; KDP's rules and their sources are
in `facgf_knowledge` (`knowledge/book_craft.md`), and KDP's own help pages win if they disagree.

```bash
S="python .agent/skills/facgf_studio/src/studio.py"
P=projects/active/<book-slug>          # the book's project folder; scratch goes in $P/temp
```

## Before you start
- `$S health` must exit 0. Exit 3 means the Studio isn't running: stop and tell the operator.
- Know the book id (`$S book <bookId>`). Never change pages to `approved`: only the operator approves.

## Step 1 — Backup (always, before anything changes)
```bash
$S export <bookId> --format zip --out $P/temp/<book>-before-kdp.zip
```
Check: the command exits 0 and the JSON result shows `bytes` > 0.

## Step 2 — KDP checks
```bash
$S preflight <bookId> --images
```
Read every check that is not `ok`:
- `page_count`: odd counts get a blank page from KDP. Add a page the book can use (Notes, Session Index, etc.).
- `margins`: change the book's gutter/margins in its settings until the check passes.
- `solutions`: set answers to the back (`$S call PATCH /api/books/<bookId>` with the book's fonts JSON and
  `solutionPlacement: "grouped_at_back"`; read the book first and send the whole fonts object back).
- `placeholder`: fix the text with `$S page-update <pageId> ... --status ready_for_review`.
- `image_dpi`, `image_colour`, `image_grey_box`: Step 3.
- `approval`: leave for the operator (Step 6).

Text and layout fixes go through `page-update` / `call PATCH` and stage the page `ready_for_review`.

## Step 3 — Print-ready images
```bash
$S print-prep <bookId> --plan
```
**STOP — operator gate.** Show the plan (which images, why, upscale size) and ask before running it.
Large art that needs more than about 1.5x enlargement looks better upscaled in ComfyUI (`comfyui` skill, then
`$S upload ... --stage-page <pageId> --slot <slot> --active` only if the operator picks it).
When approved:
```bash
$S print-prep <bookId>
```
Each prepared image becomes the page's new active take; the originals stay as earlier takes.
Check: run `$S preflight <bookId>` again. No `image_*` errors. Remaining `image_dpi_soft` warnings are
named to the operator, not hidden.

## Step 4 — Cover
The KDP cover reads the Cover page fields: `backCoverText` (blank line = paragraph, first paragraph is the
lead, lines starting with "•" are bullets), `backCoverTagline`, `coverBackground`, `coverInk`, and an
optional `character` slot image for the back. Draft the blurb from the book's real contents (count pages,
don't guess) and stage it on the Cover page as `ready_for_review`.
```bash
$S cover <bookId>                     # JSON: size, spine, barcode box, spine-text verdict
```
Check: `widthIn` = 0.25 + 2 x trim width + pages x 0.002252, `heightIn` = trim height + 0.25.

## Step 5 — Proof PDFs
```bash
$S pdf <bookId> --out $P/proofs/<book>-interior.pdf
$S pdf <bookId> --cover --out $P/proofs/<book>-cover.pdf
```
Check (measurement, not opinion): the interior PDF's page size equals the trim size and its page count
equals `preflight`'s; the cover result's `kdp_size_in` equals Step 4's size. If `pdf --cover` warns that
pypdf is missing, install the root `requirements.txt` and run it again.

## Step 6 — Operator review (human check)
**STOP — operator gate.** Give the operator the two proof paths and the remaining `preflight` warnings.
They read the proofs, approve the pages in the Studio, and decide what else to fix. Loop back to the step
that owns any change. Re-run Step 5 after changes.

## Step 7 — Hand-off
- Offer a fresh backup: `$S export <bookId> --format zip --out $P/<book>-backup.zip`.
- Uploading to KDP, the price and the ISBN choice are the operator's: never upload or publish.
  Recommend ordering a printed proof copy before going live.
- Update the project's `PROJECT.md` with the preflight result, proof paths and any open items.
