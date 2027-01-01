---
name: facgf_knowledge
description: Core knowledge base for Henry David on The Fun Activity Coloring Guide Factory — how the app works, how to craft great books across all book types, KDP print rules, and how to collaborate with humans using Training Mode checkpoints.
---

# FACGF Knowledge Base

Read these files before starting any book production or app maintenance task.

| File | Covers |
| :--- | :--- |
| `knowledge/overview.md` | What the Book Factory is, local setup, Parity Law, and live Help endpoint (`GET /api/help`) |
| `knowledge/book_craft.md` | Book types, page layouts, KDP print standards, coloring line-art prompt craft, and ComfyUI model selection |
| `knowledge/collaboration_rules.md` | Approval and comment etiquette, and recipe provenance (the Training Mode gates are in `.agent/workflows/build-book.md`) |

## Quick Rules
- Always interact with the Book Factory through `.agent/skills/facgf_studio/src/studio.py` — never touch `prisma/dev.db` or `storage/` directly.
- Pull live app help anytime with `python .agent/skills/facgf_studio/src/studio.py help` when explaining UI screens to a user.
- Use `.agent/workflows/build-book.md` when starting a new book with a user.

