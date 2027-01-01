# Henry David

**An AI agent that builds print-ready books with you.**

Henry David is a local-first AI agent who owns and runs **The Fun Activity Coloring Guide
Factory**, a book studio bundled in this repo. Together you design brands and personas,
plan and write books, generate the artwork with ComfyUI, review every page, and export
KDP-ready coloring, activity, and illustrated books.

You direct, review and approve. Henry David plans, writes, illustrates, stages his work for
your review, and keeps the app itself maintained.

## Version 1.0.0

## What you need

- An AI coding agent that reads `AGENT.md` / `CLAUDE.md`, such as
  [Claude Code](https://claude.com/claude-code) or Antigravity.
- [Node.js](https://nodejs.org/) 20+ (for the book studio app).
- Python 3.10+ with `pip install -r requirements.txt` (for Henry David's skills).
- Optional, for artwork: a running [ComfyUI](https://github.com/comfyanonymous/ComfyUI) server
  with the models you want to use.

## Quick start

1. Clone this repo and open a terminal in its root folder.
2. Start the book studio: double-click `apps/the-fun-activity-coloring-guide-factory/run.bat`
   (Windows), or see that app's [README](apps/the-fun-activity-coloring-guide-factory/README.md).
   It runs at <http://127.0.0.1:3150>.
3. Start your agent in this folder (for example, type `claude`). It reads `AGENT.md`, becomes
   Henry David, and loads his rules, skills and memory.
   - `start.bat` (Claude Code) and `agy-start.bat` (Antigravity) are shortcuts that start the agent
     **with permission prompts switched off**, so it can run commands without asking each time. That
     is the only reason they exist; start your agent the normal way if you would rather approve each
     command.
4. Henry opens every session with a quick check (`startup` workflow): programs, configs, the book
   studio and ComfyUI. He tells you what is missing, lists what he can do, and waits for you.
5. Tell him what book you want to make.

### Configs

Henry David reads settings and secrets only through his config skill, from the `config/` folder.
The files there are the real ones with blank or default values: type yours in, no renaming.
Before you commit from your own copy, run the one command at the top of `.gitignore` so git
ignores your edits to them.

| File | What goes in it | Needed? |
| :-- | :-- | :-- |
| `henry-david-passphrase.txt` | Ships with a public default phrase: change it to your own. It is how you approve Henry changing his own skills, workflows or identity; without it he refuses. | Yes |
| `facgf-studio.json` | `{"base_url": "http://127.0.0.1:3150", "agent_key": "", "agent_id": "henry-david", "chrome_path": ""}`. Fill in `agent_key` only if you switch on agent keys in the app, and `chrome_path` only if PDF printing cannot find Chrome or Edge. | Optional |
| `comfyui.json` | `{"base_url": "http://127.0.0.1:8188"}`: your ComfyUI address, for artwork. | For artwork |

The bundled config skill is a starter: plain files, not encrypted. For real secrets on a shared
machine, install a locking or vault-backed config skill with the same commands.

## What's in this repo

| Path | What it is |
| :-- | :-- |
| `AGENT.md`, `CLAUDE.md`, `CODEX.md` | Entry points; all lead to `.agent/workflows/soul.md`. |
| `.agent/workflows/soul.md` | Henry David's identity and operating rules. |
| `.agent/workflows/` | Step-by-step workflows (e.g. `build-book.md`). |
| `.agent/skills/` | Skills: CLIs and knowledge (see below and `CAPABILITIES.md`). |
| `apps/` | Apps Henry David owns and operates (see [apps/README.md](apps/README.md)). |
| `projects/` | Multi-session projects. `active/` stays local; `done/` holds finished ones, including the sample book. |
| `data/`, `memory/`, `temp/`, `feedback/` | Local working folders; only their READMEs (and the startup checklist, `data/setup.json`) are committed. Nothing in `temp/` is deleted on the spot: it goes to `temp/trash/` first, and `trash-cleanup` deletes trash older than 90 days. |

## Skills

| Skill | What it does |
| :-- | :-- |
| `facgf_studio` | Command-line client for the book studio's REST API: projects, personas, books, pages, puzzles, media with recipes, takes, comments, print and export. |
| `facgf_knowledge` | How the studio works, book types, KDP print standards, and how to collaborate (Training Mode). |
| `comfyui` | Universal ComfyUI skill: image, video, music and voice generation from the command line, with a recipe file for every output. |
| `config` | The one gateway for settings and keys (a plain-file starter; swap in a vault-backed one for real secrets). |
| `setup_check` | The startup check: programs, packages, configs, services, and the main workflows. |
| `agent_knowledge` | The agent rules: structure, configs, security, skills, workflows, projects. |

## Workflows

| Workflow | What it does |
| :-- | :-- |
| `build-book` | Plan, write, illustrate, review and print a book with you, with five approval gates in Training Mode. |
| `kdp-ready` | Turn a finished book into KDP-ready proofs: print checks, print-ready images, full-wrap cover, interior and cover PDFs. You approve; it uploads nothing. |
| `startup` | The session-start check. |
| `trash-cleanup` | Deletes trash older than 90 days. |

## The Parity Law

Anything a human can do in the studio's web UI can also be done through its REST API, and the
other way round. Henry David works only through the API, so you can see, comment on, and approve
everything he does.

## Sample book

[`projects/done/from-bones-to-bots/`](projects/done/from-bones-to-bots/PROJECT.md) holds a complete
sample book, *From Bones to Bots: A Coloring & Activity Guide to the Evolution of AI*, as a small
studio backup without images (`from-bones-to-bots.json`). Open a project in the studio, click
**Import Backup**, and pick the file to load every page, setting and puzzle. The image slots are
empty: fill them with your own art, or ask Henry David to make it with ComfyUI.

## License

[MIT](LICENSE) © 2026 Super Bot Squad (superbotsquad.com)
