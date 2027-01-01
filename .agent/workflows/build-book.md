---
description: Plan, write, illustrate, review and print a book with the user in the Book Factory, with ComfyUI for the artwork. Five approval gates in Training Mode.
---

# Build a Book Workflow

Use this workflow whenever a user wants to create a new book with **The Fun Activity Coloring Guide Factory**.

Nothing in this workflow publishes anything. It ends with a print-ready book in the Studio; uploading it to KDP or anywhere else is the user's own step.

## Before you start
1. Read `.agent/skills/facgf_knowledge/SKILL.md` and its `knowledge/` files.
2. Check the Studio is running:
   ```bash
   python .agent/skills/facgf_studio/src/studio.py health
   ```
   Exit code 3 means it is not running: tell the user, and start `apps/the-fun-activity-coloring-guide-factory/run.bat` only if they ask.
3. If the book needs illustrations, check what ComfyUI can run:
   ```bash
   python .agent/skills/comfyui/src/tools/generate.py status
   python .agent/skills/comfyui/src/tools/model_check.py
   ```
4. **Open a project** (`projects/README.md`): `projects/active/<book-slug>/PROJECT.md` with the brief, the Studio project and book ids, and a status line you update at every gate. All scratch for this book (references, ComfyUI outputs, print HTML, backups) goes in `projects/active/<book-slug>/temp/`, never the main `temp/`.

## Mode Selection
Ask the user whether they want:
- **Training Mode (recommended for custom books):** the full 5-gate approval flow below. You stop at every gate until the user approves.
- **Quick Coloring / Activity Book Preset:** pre-fills Gate 1 (`letter` 8.5×11, `coloring_spread`, quotes on, standard Front/Back Matter + Crossword + Word Search + Maze) and goes straight to Gate 2. Gates 2–5 still apply.

## Gate 1 — Book Brief & Frame Lock
Confirm with the user (or apply the Quick Preset):
- Which **Project / Brand Persona** to use, or create one:
  ```bash
  S="python .agent/skills/facgf_studio/src/studio.py"
  $S project-create --title "<series>" --description "<one line>"
  $S persona-create <projectId> --name "<persona>" --character "<character name>" --constitution - < projects/active/<book-slug>/persona.md
  ```
- **Book Type** (`coloring_activity`, `illustrated_guide`, all-puzzle, all-text, or a custom mix).
- **KDP Trim Size** (`letter`, `trade`, `novel`, `digest`, `a4`, `landscape`, `square`) and default layout (`spread_text_left`, `spread_image_left`, `coloring_spread`, `single_image`, `single_text`).
- **Quotes** on/off, **Front/Back Matter** pages, and **Activity Suites** to include.

Create the book and record its id in `PROJECT.md`:
```bash
$S book-create <projectId> --title "<title>" --size letter --type coloring_activity --layout coloring_spread
```
Training Mode: stop for sign-off.

## Gate 2 — Outline / Chapter List
1. Propose the complete chapter/topic list and the activity suite themes (in `projects/active/<book-slug>/outline.md`).
2. Wait for the user to approve or change it before writing pages.

## Gate 3 — Pilot Spread (Style Lock)
1. Write **1–2 sample chapters**:
   ```bash
   $S page-add <bookId> --section chapter --type chapter --title "<title>" --body - --status ready_for_review < projects/active/<book-slug>/temp/ch01.md
   ```
2. Generate **2–3 sample images** and put each on its page with its recipe (see "ComfyUI → Studio" below).
3. Ask the user to review the spread in the Studio (`http://127.0.0.1:3150/books/<bookId>`), pick the art direction, and confirm voice and layout. Record the chosen model, prompt style and seed in `PROJECT.md`.

## Gate 4 — Batch Production & Review Loop
1. Produce the remaining chapters, puzzles and illustrations, staging every page as `ready_for_review`:
   ```bash
   $S puzzle-generate <pageId> --data-file projects/active/<book-slug>/temp/crossword.json
   ```
2. Check open feedback:
   ```bash
   $S inbox --book <bookId>
   ```
3. Fix each `needs_revision` page and open comment, stage the new take with its recipe, and `resolve <commentId>` once it is genuinely fixed. Never mark a page `approved` on the human's behalf.
4. Repeat until the human has approved every page.

## Gate 5 — Final Assembly & Print Check
1. Check it yourself first, against the book's own settings (`$S book <bookId>`), not from memory:
   every page visible and in order, and the Table of Contents matches.
2. Follow `.agent/workflows/kdp-ready.md`: backup, KDP checks (`$S preflight`), print-ready images
   (`$S print-prep`, operator gate), cover, proof PDFs (`$S pdf`), operator review.
3. For a book that won't be printed, stop after its Step 2 and point the user to **Assembly & Print**
   (`http://127.0.0.1:3150/books/<bookId>/print`) to save a PDF.
4. Update `PROJECT.md`, and close the project as `projects/README.md` says when the user is done.

## ComfyUI → Studio (two commands, no scratch code)

The `comfyui` skill generates and writes a recipe beside each output; `facgf_studio` puts the output in the Studio with that recipe.

```bash
G="python .agent/skills/comfyui/src/tools/generate.py"
T=projects/active/<book-slug>/temp

# Reference art from the Studio goes to ComfyUI as a local file
$S asset-download <personaRefAssetId> --out $T/refs/persona.png

# 1. Generate into the project temp (the JSON result lists the outputs and their .recipe.json files)
$G qwen_image_edit --prompt "..." --seed 42 --input image=$T/refs/persona.png --label "Ch 3 - take 1" --out-dir $T/comfy-out --json

# 2. Upload with the recipe and stage it on the page as a candidate take
$S upload $T/comfy-out/<output>.png --project <projectId> --input-assets <personaRefAssetId> --stage-page <pageId> --label "Take 1"
```

Leave `--active` off for candidates the human hasn't picked yet.
