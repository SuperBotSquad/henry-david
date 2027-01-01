---
name: facgf_studio
description: The only way Henry David talks to The Fun Activity Coloring Guide Factory. One Python CLI over the Studio REST API — projects, personas, books, pages, puzzles, image uploads with recipes, non-destructive takes & edits, 3-level comments, inbox, help docs, print HTML, KDP checks / print prep / full-wrap cover / PDF, and full book backup/restore (export + import). Reads the `.recipe.json` files the comfyui skill writes. Never touch prisma/dev.db or storage/ directly.
---

# FACGF Studio CLI Skill

The Book Factory is where every project, persona, book, page, puzzle, image take, and comment lives.

## Setup

Settings come from one config, `facgf-studio.json`, read through the config skill:

```json
{ "base_url": "http://127.0.0.1:3150", "agent_key": "", "agent_id": "henry-david", "chrome_path": "" }
```

- `base_url`: where the Studio runs. With no config the CLI uses `http://127.0.0.1:3150`, the app's own default (an address is not a secret).
- `agent_key`: only needed when the app is started with agent keys switched on (`AGENT_API_KEYS` in the app's own `.env`). Comes only from the config.
- `agent_id`: the name your work is recorded under. Default `henry-david`.
- `chrome_path`: only if `pdf` cannot find Chrome, Edge or Chromium by itself.

## Rules
1. **API only.** Every read and write goes through `studio.py` over HTTP. Never open `prisma/dev.db` or write into `storage/` directly.
2. **Recipe on generated media.** Every generated image goes in with its provenance. For ComfyUI outputs, `upload` picks up the `<file>.recipe.json` the `comfyui` skill writes beside each output (or pass `--recipe <file>`); otherwise pass `--source-type generated --model <model> --prompt "<prompt>" --seed <seed>` yourself.
3. **Unreachable means stop.** If `studio.py health` exits 3, tell the user the local studio server isn't running (or start `apps/the-fun-activity-coloring-guide-factory/run.bat` if asked).
4. **Never approve on the human's behalf.** Stage pages as `ready_for_review`; leave `--active` off for candidate takes the human hasn't picked.

## Output, exit codes, dry run, stdin

- Output is JSON on stdout. Errors are JSON on stderr.
- Exit codes: **0** done · **1** the Studio refused (HTTP error) or a local input problem (file not found) · **2** bad arguments or bad JSON · **3** the Studio is unreachable.
- `--dry-run` (before the command) prints every write the command would make (`{"dry_run": true, "would_send": [...]}`) and sends none of them. Reads still run. Use it before anything you are unsure of, and always before a `call` that changes or deletes something.
- Any text option given as `-` is read from stdin: `--body -`, `--constitution -`, `--text -`, `--data -`, `--data-file -`. One per command. Long text never needs a scratch file.

## Commands

```bash
S="python .agent/skills/facgf_studio/src/studio.py"

$S health
$S help
$S openapi
$S inbox [--project <projectId>] [--book <bookId>]

# Projects & Personas
$S projects
$S project-create --title "Cryptid Guides" --description "Cryptid books"
$S project <projectId>
$S persona-create <projectId> --name "Guide" --character "<character name>" --constitution - < persona.md

# Books & Pages
$S book-create <projectId> --title "Bigfoot Across America" --size letter --type illustrated_guide
$S book <bookId>
$S page-add <bookId> --section chapter --type chapter --title "Washington" --body "..." --quote "..." --status ready_for_review
$S page-update <pageId> --status ready_for_review --title "Washington"
$S puzzle-generate <pageId> --data '{"entries":[{"word":"BIGFOOT","clue":"Forest giant"}]}'

# Media & Takes
$S upload <filePath> --project <projectId>                      # auto-reads <filePath>.recipe.json if present
$S upload <filePath> --project <projectId> --recipe <file.recipe.json> --stage-page <pageId> --slot main --label "Take 1" --active
$S upload <filePath> --project <projectId> --source-type generated --model kromoss_turbo --seed 42 --prompt "..."
$S stage <pageId> --asset <assetId> --slot main --label "Take 1" --active
$S image-edit <assetId> --rotate 90 --clean-edges --stage-page <pageId>
$S asset-download <assetId> --out projects/active/<name>/temp/refs/<file>.png   # e.g. a persona reference for ComfyUI

# Fonts: upload a font file, then use it for text roles (or switch a role to a Google Font)
$S upload fonts/Wobbly.ttf --project <projectId> --font
$S book-font <bookId> --role titles --asset <fontAssetId>
$S book-font <bookId> --role body --google "Lora" --size 11

# Comments (3 levels) & Print
$S comment --page <pageId> --text "Updated line weight per feedback"
$S resolve <commentId>
$S reopen <commentId>
$S print-html <bookId> --out projects/active/<name>/temp/book-print.html

# KDP paperback (black & white): check, fix images, cover, PDFs
$S preflight <bookId> [--images]                 # page count, margins, image DPI/colour/grey boxes, answers, placeholders, approval
$S print-prep <bookId> --plan                    # what would change; then without --plan to do it (new active takes, originals kept)
$S image-edit <assetId> --upscale-to 2400 --grayscale --whiten 245 --stage-page <pageId>   # one image by hand
$S cover <bookId> [--pages 56]                   # KDP cover size, spine, barcode box (JSON); --out file.html for the page
$S pdf <bookId> --out projects/active/<name>/temp/interior.pdf
$S pdf <bookId> --cover --out projects/active/<name>/temp/cover.pdf   # trimmed to KDP's exact size (needs pypdf)

# Backup & restore (ZIP = everything: settings, persona, pages + status, takes + media, comments, history;
# JSON = the same without image files). Import into any project, on this or another machine.
$S export <bookId> --format zip --out projects/active/<name>/temp/<book>-backup.zip
$S import <projectId> --file <backup>.zip

# Generic REST escape hatch (anything the API offers that has no command yet). Dry-run writes first.
$S call GET /api/projects
$S --dry-run call DELETE /api/pages/<pageId>
```

Pass project temp paths (`projects/active/<name>/temp/...`) to `--out` when the work belongs to a project. How a generated image gets from ComfyUI onto a page is in `.agent/workflows/build-book.md`.

## Tests

```bash
python -m pytest .agent/skills/facgf_studio/tests -q
```

They run against a fake Studio in a throwaway agent root; the real app and config are never touched.
