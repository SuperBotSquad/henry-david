# The Fun Activity Coloring Guide Factory

Local-first **Book Studio, Review Workspace, and Print-Ready Publishing Engine** built for humans and AI agents (like Henry David).

> **The Parity Law:** Everything a human can do in the Web UI can also be done via the REST API, and vice versa. Zero in-app AI generation—agents create content & artwork externally (e.g., via ComfyUI) and stage them into the studio for review, commenting, approval, and print publishing.

## Quick Start (Windows / Local)

Double-click **`run.bat`**, or run:

```powershell
cd apps\the-fun-activity-coloring-guide-factory
npm install
node first-run.mjs
npx prisma generate
npx prisma db push
npm run dev
```

Open **`http://127.0.0.1:3150`** in Chrome or Edge.

## Versioning

The version lives only in `package.json`; the UI badge, `GET /api/health`, `GET /api/help` and `/api/openapi.json` all read it. Record every release in `CHANGELOG.md`.

## Key Endpoints

- **Web UI:** `http://127.0.0.1:3150/`
- **Built-In Help Center (UI):** `http://127.0.0.1:3150/help`
- **Help Docs (REST JSON):** `GET /api/help`
- **OpenAPI 3.1 Spec:** `GET /api/openapi.json`
- **Health Check:** `GET /api/health`
- **Live SSE Events:** `GET /api/events/stream`
- **Print-Ready HTML:** `GET /api/books/:bookId/print`
- **Backup / Restore:** `GET /api/books/:bookId/export?format=zip` · `POST /api/projects/:projectId/books/import` (or **Book Settings → Export Backup** and **Import Backup** on a project page)

## Verification

```powershell
npm run check   # TypeScript typecheck + ESLint + Vitest unit/API suite (own test database) + Next.js production build
```

