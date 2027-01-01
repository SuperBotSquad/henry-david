# Book Factory — App Overview

**The Fun Activity Coloring Guide Factory** lives at `apps/the-fun-activity-coloring-guide-factory/` and runs locally on `http://127.0.0.1:3150`.

## Core Philosophy
- **The Parity Law:** Everything a human can do in the Web UI can be done via the REST API, and vice versa.
- **Zero In-App AI Generation:** The app is the Book Frame, Review Studio, Deterministic Puzzle Engine, and Print-Ready Press. Henry David handles all writing, planning, and image generation (via ComfyUI) externally and stages results through the REST API.
- **Hierarchy:** `Project` (Brand/Series + Personas + Media Library + Project Comments) → `Book` (Metadata, KDP Size, Margins, Fonts, Book Comments) → `Pages` (Front Matter, Chapters/Topics, 7 Activity Suites + Notebook, Back Matter, Image Takes, Page Comments).

## Running Locally
- Double-click `apps/the-fun-activity-coloring-guide-factory/run.bat` or run `npm run dev` inside that folder.
- Health check: `GET /api/health`
- Live Help Center (shared by UI `/help` and agents): `GET /api/help`
- OpenAPI 3.1 Spec: `GET /api/openapi.json`
- Print-Ready HTML (for browser Print → Save as PDF): `GET /api/books/:bookId/print`
- Backup & restore (moves a book to another machine with everything: pages, images, persona, comments, history): `GET /api/books/:bookId/export?format=zip` → `POST /api/projects/:projectId/books/import` (UI: Book Settings → Export Backup; project page → Import Backup)
- Full verification check after code edits: `npm run check` (`typecheck + test + build`).

