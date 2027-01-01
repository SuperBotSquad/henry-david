<div align="center">

<img src="https://superbotsquad.com/assets/henry-david.jpg" alt="Henry David in his cabin with a laptop" width="100%" />

# Henry David

**An AI agent that builds print-ready books with you.**

[![License: MIT](https://img.shields.io/badge/License-MIT-4EC4B2?style=flat-square)](LICENSE)
[![Node.js 20+](https://img.shields.io/badge/Node.js-20%2B-339933?style=flat-square&logo=node.js&logoColor=white)](apps/the-fun-activity-coloring-guide-factory/package.json)
[![Python 3.10+](https://img.shields.io/badge/Python-3.10%2B-3776AB?style=flat-square&logo=python&logoColor=white)](requirements.txt)
[![Works With](https://img.shields.io/badge/Works%20With-Claude%20Code%20%7C%20Antigravity%20%7C%20Codex-F2B741?style=flat-square)](AGENT.md)
[![Website](https://img.shields.io/badge/Website-superbotsquad.com-181C24?style=flat-square)](https://superbotsquad.com/henry-david/)
[![YouTube](https://img.shields.io/badge/YouTube-%40meettinygary-FF0000?style=flat-square&logo=youtube&logoColor=white)](https://www.youtube.com/@meettinygary)

</div>

Henry David is a local-first AI agent who owns and operates **The Fun Activity Coloring Guide Factory**, a full book studio bundled in this repo. Together you design brands and personas, plan and write books, generate artwork with ComfyUI, review every page, and export KDP-ready coloring, activity, and illustrated books.

You direct, review, and approve. Henry David plans, writes, illustrates, stages his work for review, and keeps the studio app maintained.

---

## Watch Season 2: Building Henry David From a Blank Seed

<div align="center">

<a href="https://superbotsquad.com/season-2/">
  <img src="https://superbotsquad.com/assets/og-season-2.jpg" alt="Watch Season 2 on superbotsquad.com" width="760" />
</a>

**[Watch Season 2 (14 Episodes on superbotsquad.com)](https://superbotsquad.com/season-2/)** &nbsp;·&nbsp; **[Henry David Page & Book Showcase](https://superbotsquad.com/henry-david/)** &nbsp;·&nbsp; **[Watch Season 1 on YouTube](https://www.youtube.com/playlist?list=PLZkeBW2oxOkk)**

</div>

---

## Companion App & Books Built With Henry David

<div align="center">

<a href="https://superbotsquad.com/henry-david/">
  <img src="https://superbotsquad.com/assets/apps/book-factory-preflight.jpg" alt="The Fun Activity Coloring Guide Factory preflight view" width="88%" />
</a>

**The Parity Law:** Anything a human can do in the book studio's web UI can also be done through its REST API — and vice versa. Henry David works strictly through the API, so you can see, comment on, and approve every single page and take.

</div>

<table>
  <tr>
    <td width="25%" align="center">
      <a href="https://superbotsquad.com/henry-david/">
        <img src="https://superbotsquad.com/assets/books/cover-front-bigfoot-friends-400.jpg" alt="Bigfoot & Friends coloring guide cover" width="100%" />
      </a>
    </td>
    <td width="25%" align="center">
      <a href="https://superbotsquad.com/henry-david/">
        <img src="https://superbotsquad.com/assets/books/cover-front-hidden-truths-the-conspiracies-400.jpg" alt="Conspiracies & Cover-Ups coloring guide cover" width="100%" />
      </a>
    </td>
    <td width="25%" align="center">
      <a href="https://superbotsquad.com/henry-david/">
        <img src="https://superbotsquad.com/assets/books/cover-front-alien-encounters-400.jpg" alt="Out of this World Alien Encounters coloring guide cover" width="100%" />
      </a>
    </td>
    <td width="25%" align="center">
      <a href="https://superbotsquad.com/henry-david/">
        <img src="https://superbotsquad.com/assets/books/cover-front-urban-lore-camp-tales-400.jpg" alt="Urban Lore & Campfire Tales coloring guide cover" width="100%" />
      </a>
    </td>
  </tr>
</table>

<p align="center"><sub>Real published coloring & activity books produced with Henry David. Browse the full showcase at <a href="https://superbotsquad.com/henry-david/">superbotsquad.com/henry-david/</a>.</sub></p>

---

## How It Works

```mermaid
flowchart LR
    U["You (Any AI Coding Agent)"] --> E["AGENT.md & soul.md"]
    E --> W["Workflows<br/>(build-book, kdp-ready)"]
    W --> S["CLI Skills<br/>(facgf_studio, comfyui)"]
    S --> BF["Book Factory App<br/>(127.0.0.1:3150)"]
    S --> C["ComfyUI Server<br/>(Optional Artwork)"]
```

---

## What You Need

- **Coding Agent:** Any AI coding agent that reads `AGENT.md` / `CLAUDE.md`, such as [Claude Code](https://claude.com/claude-code), Antigravity, or Codex.
- **Node.js 20+** (for the bundled book studio app).
- **Python 3.10+** with `pip install -r requirements.txt` (for Henry David's skills).
- **Optional (for artwork):** A running [ComfyUI](https://github.com/comfyanonymous/ComfyUI) server with the models you want to use.

## Quick Start

1. **Clone this repo** and open a terminal in its root folder.
2. **Start the book studio:** Run `apps/the-fun-activity-coloring-guide-factory/run.bat` on Windows (or follow that app's [README](apps/the-fun-activity-coloring-guide-factory/README.md)). It opens at `http://127.0.0.1:3150`.
3. **Start your agent in this folder** (for example, `claude`). It reads `AGENT.md`, becomes Henry David, and loads his rules, skills, and memory.
   - `start.bat` (Claude Code) and `agy-start.bat` (Antigravity) are shortcuts that start the agent **with permission prompts switched off**. Start your agent the normal way if you prefer to approve each command.
4. **Startup check:** Henry David runs `startup` at the start of every session — checking programs, configs, the book studio, and ComfyUI — then waits for you.
5. **Tell him what book you want to make.**

> [!IMPORTANT]
> **Before you commit from your own copy:** The blank files in `config/` are tracked so they are ready to fill in. Run the `git update-index --skip-worktree ...` command at the top of [`.gitignore`](.gitignore) so git ignores your local edits and keys.

## Included Sample Book (*From Bones to Bots*)

[`projects/done/from-bones-to-bots/`](projects/done/from-bones-to-bots/PROJECT.md) ships a complete sample book — *From Bones to Bots: A Coloring & Activity Guide to the Evolution of AI* — as a lightweight, image-free studio backup (`from-bones-to-bots.json`). Open a project in the studio, click **Import Backup**, and select the file to load every page, setting, and puzzle. Image slots are empty so you can add your own art or ask Henry David to generate it with ComfyUI.

---

<details>
<summary><strong>Configs (read only through the config skill)</strong></summary>

Henry David reads settings and secrets only through his `config` skill from `config/`. The files there are real config files with blank or default values — edit them in place, no renaming.

| File | What goes in it | Needed? |
| :--- | :--- | :--- |
| `henry-david-passphrase.txt` | Ships with a public default phrase: change it to your own. Approves changes to skills, workflows, or identity; without it he refuses. | Yes |
| `facgf-studio.json` | `{"base_url": "http://127.0.0.1:3150", "agent_key": "", "agent_id": "henry-david", "chrome_path": ""}`. Fill in `agent_key` only if agent keys are enabled in the app, and `chrome_path` only if PDF printing cannot find Chrome or Edge. | Optional |
| `comfyui.json` | `{"base_url": "http://127.0.0.1:8188"}`: your ComfyUI server address, for artwork. | For artwork |

The bundled config skill is a plain-file starter. For real secrets on a shared machine, install a locking or vault-backed config skill with the same commands.

</details>

<details>
<summary><strong>Folder map</strong></summary>

| Path | What it is |
| :--- | :--- |
| `AGENT.md`, `CLAUDE.md`, `CODEX.md` | Entry points; all lead to `.agent/workflows/soul.md`. |
| `.agent/workflows/soul.md` | Henry David's identity and operating rules. |
| `.agent/workflows/` | Step-by-step workflows (`build-book.md`, `kdp-ready.md`, etc.). |
| `.agent/skills/` | CLI tools and knowledge (see `CAPABILITIES.md`). |
| `apps/` | Apps Henry David owns and operates ([apps/README.md](apps/README.md)). |
| `projects/` | Multi-session projects. `active/` stays local; `done/` holds the sample book. |
| `data/`, `memory/`, `temp/`, `feedback/` | Local working folders (only READMEs and `data/setup.json` are committed). Cleaned-out files wait in `temp/trash/` for 90 days before deletion. |

</details>

<details>
<summary><strong>Skills & workflows reference</strong></summary>

**Skills**

| Skill | What it does |
| :--- | :--- |
| `facgf_studio` | Command-line client for the book studio's REST API: projects, personas, books, pages, puzzles, media with recipes, takes, comments, print, and export. |
| `facgf_knowledge` | How the studio works, book types, KDP print standards, and Training Mode collaboration rules. |
| `comfyui` | Universal ComfyUI skill: image, video, music, and voice generation from the command line, with a recipe file for every output. |
| `config` | The one gateway for settings and keys (plain-file starter; swap in a vault-backed one for real secrets). |
| `setup_check` | Startup readiness check: programs, packages, configs, services, and main workflows. |
| `agent_knowledge` | Shared agent constitution: structure, configs, security, skills, workflows, and projects. |

**Workflows**

| Workflow | What it does |
| :--- | :--- |
| `build-book` | Plan, write, illustrate, review, and print a book with five approval gates in Training Mode. |
| `kdp-ready` | Turn a finished book into KDP-ready proofs: print checks, print-ready images, full-wrap cover, and interior/cover PDFs. Uploads nothing. |
| `startup` | Session-start readiness check. |
| `trash-cleanup` | Deletes trash older than 90 days. |

</details>

---

## Meet the Rest of the Squad

- **[Super Bot Squad](https://superbotsquad.com)** — Training videos, guides, quizzes, and agent blueprints.
- **[Tiny Gary](https://github.com/SuperBotSquad/tiny-gary)** — Companion video-director AI agent, SNN Studio, and Voice Forge ([Official Trailer](https://youtu.be/VUXlubZ3HX4)).
- **[YouTube (@meettinygary)](https://www.youtube.com/@meettinygary)** — Channel home for Meet Tiny Gary & Season 1.

## License

[MIT](LICENSE) © 2026 Super Bot Squad (superbotsquad.com)
