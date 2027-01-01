# Henry David — Installed Skills & Capabilities

## FACGF Knowledge (`facgf_knowledge`)
Core knowledge base for **The Fun Activity Coloring Guide Factory** — app overview, book types, KDP print craft, ComfyUI model selection, and Training Mode collaboration rules.

| File | Contents |
| :--- | :--- |
| `.agent/skills/facgf_knowledge/SKILL.md` | Index and quick rules |
| `.agent/skills/facgf_knowledge/knowledge/overview.md` | App overview, Parity Law, local startup, `/api/help` |
| `.agent/skills/facgf_knowledge/knowledge/book_craft.md` | Book types, KDP print standards, ComfyUI model matrix |
| `.agent/skills/facgf_knowledge/knowledge/collaboration_rules.md` | Training Mode QA gates, approval & comment etiquette |

## FACGF Studio CLI (`facgf_studio`)
The **only** way Henry David talks to the Book Factory over its REST API (`python .agent/skills/facgf_studio/src/studio.py`).
- `.agent/skills/facgf_studio/SKILL.md` — CLI reference for projects, personas, books, pages, puzzles, uploads with recipes (reads comfyui `.recipe.json` files), takes, image edits, asset download, custom fonts, comments, inbox, help docs, print HTML, KDP checks, print prep, KDP cover and PDFs, and full book backup/restore (export + import).

- Settings: config `facgf-studio.json` (`base_url`, `agent_key`, `agent_id`). With no config the app's default address is used.
- Global flags: `--dry-run` (show every write, send none; reads still run), `--base-url`.
- Text options take `-` to read from stdin (`--body -`, `--constitution -`, `--text -`, `--data -`, `--data-file -`).
- Exit codes: 0 done, 1 refused or local input problem, 2 bad arguments, 3 studio unreachable.
- Used by the `build-book` workflow, and by `kdp-ready` (KDP checks → print prep → cover → proof PDFs; called from build-book Gate 5).
- Tests: `python -m pytest .agent/skills/facgf_studio/tests -q`

---

## comfyui

Generate images, video, music, and voices through a running ComfyUI server's HTTP API — no browser, no clicking through the UI, no access to its folders. Universal: knows nothing about any app. The server address is one config value (`comfyui.json`, read through the config skill); every output gets a `.recipe.json` beside it.

| Action | Command |
|--------|---------|
| Server and queue status | `python .agent/skills/comfyui/src/tools/generate.py status` |
| List workflows and their fields | `python .agent/skills/comfyui/src/tools/generate.py list` |
| Which workflows have every model they need | `python .agent/skills/comfyui/src/tools/model_check.py` |
| Which model files are installed | `python .agent/skills/comfyui/src/tools/model_check.py --installed [folder]` |
| Generate (output + `<output>.recipe.json`) | `python .agent/skills/comfyui/src/tools/generate.py <workflow> --prompt "..." --seed 42 [--input image=<file>] [--json]` |
| Long render: submit, then collect | `generate.py <workflow> ... --no-wait`, then `generate.py jobs` / `generate.py collect <promptId>` |
| Layout control (MOSS / Kromoss) | `python .agent/skills/comfyui/src/tools/moss_edit.py run --layout-json '{...}' --seed 7` |
| Generate and put on a book page | generate with `--out-dir projects/active/<name>/temp/comfy-out`, then `studio.py upload <output> --stage-page <pageId>` (facgf_studio; see `build-book.md`) |
| Run any API-format workflow file | `python .agent/skills/comfyui/src/tools/generate.py --workflow <file> --set NODE.INPUT=value` |

**Docs:** `.agent/skills/comfyui/SKILL.md`

---

## config
The one gateway for settings and keys: every skill reads its settings through it, and the agent never opens `config/` itself.
This default backend keeps plain files in `config/`. It is a starter: for real secrets on a shared machine, install a locking or vault-backed config skill with the same commands.

```bash
C="python .agent/skills/config/get_config.py"
$C exists <name>               # true/false
$C status <name>               # exists, empty, field names, blank fields - never values
echo "<candidate>" | $C check <name>   # exit 0 match, 1 no match - compares without printing
$C get <name>                  # prints the value: skills use this, never in chat
$C set <name> -                # operator-approved writes only (passphrase), value from stdin
```

---

## setup_check

Is the agent set up and ready? Programs and versions, packages, configs filled in (never shows values), the profile, services answering; lists the main workflows. Changes nothing. Used by the `startup` workflow.

| Action | Command |
|--------|---------|
| Run the checklist (`data/setup.json`) | `python .agent/skills/setup_check/src/check.py [--json] [--no-network]` |

**Docs:** `.agent/skills/setup_check/SKILL.md`

---

## agent_knowledge

Platform-agnostic constitution for all agents. Rules for how agents are built, operate, stay secure, and change over time. Read when answering questions about what you are and are not allowed to do.

**Docs:** `.agent/skills/agent_knowledge/SKILL.md`
