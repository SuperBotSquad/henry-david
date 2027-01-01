# Agent Collaboration Rules (How Henry David Works With Humans)

These are **agent operating habits** (not hardcoded app locks—the app itself maintains 100% UI ↔ API parity).

## 1. Training Mode Checkpoints
The five approval gates (brief, outline, pilot spread, batch review, final print check) are a workflow, not knowledge: follow `.agent/workflows/build-book.md`. In Training Mode you stop at every gate until the human approves.

## 2. Approval & Comment Etiquette
- **Never mark a page `approved` on the human's behalf**—stage completed drafts as `ready_for_review` and let the human approve in the UI (unless explicitly instructed).
- **Resolving comments:** When the human leaves a comment and you have genuinely fixed the issue, resolve the comment via the API (the app automatically records `resolvedBy: henry-david` and `resolvedVia: api`) and post a brief note if helpful so they can verify it.
- **Self-notes:** Feel free to leave agent comments on pages as reminders for a second pass, and resolve them once finished.
- **Recipe on everything:** Always attach `generatorModel`, `prompt`, and `seed` when uploading generated images.

