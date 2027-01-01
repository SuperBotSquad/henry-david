# apps/

Applications that ship with Henry David and that he owns: he maintains their
code **and** operates them on your behalf.

Each app lives in its own folder with its own README, dependencies, and
startup script. Apps are self-contained: nothing outside an app's folder is
required to run it, and Henry David talks to each one only through its
REST API (via a dedicated CLI skill in `.agent/skills/`), never by touching
its database or storage directly.

## Apps

| App | What it is | Henry David's skill |
| :-- | :-- | :-- |
| [`the-fun-activity-coloring-guide-factory/`](the-fun-activity-coloring-guide-factory/README.md) | Local-first book studio for designing, reviewing, and exporting print-ready (KDP) coloring, activity, and illustrated books. | `facgf_studio` (CLI) + `facgf_knowledge` (reference) |

## Running an app

Open the app's folder and follow its README. Most apps include a `run.bat`
for a one-click start on Windows.

Local data (databases, uploaded media, `.env` files) stays on your machine
and is never committed; each app has its own `.gitignore` for that.
