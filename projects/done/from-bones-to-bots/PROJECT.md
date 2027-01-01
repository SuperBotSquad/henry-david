# From Bones to Bots (sample book)

## RULES

- Update this file every response while working on this project.
- This is the public sample book shipped with Henry David. It ships **without images** (the operator's call:
  users make their own art with the agent, and the repo stays small). Keep the file in step with the book in the
  studio: re-export it after any change (`studio.py export <bookId> --format json --out projects/done/from-bones-to-bots/from-bones-to-bots.json`).

## Summary

*Henry David's From Bones to Bots: A Coloring & Activity Guide to the Evolution of AI* is a complete
coloring and activity book made side by side by a human and Henry David in The Fun Activity Coloring
Guide Factory: chapters, activity suites and a KDP-ready layout. It ships without its illustrations: every
image slot is empty, ready for you (and Henry David with ComfyUI) to fill. It ships with the repo
as a free sample so new users can see what a finished book looks like and how one is put together.
It is a sample only and is not sold.

**Licence:** the book (text and illustrations) is © 2026 Super Bot Squad (superbotsquad.com) and shared under
[Creative Commons Attribution 4.0 (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/): copy, change and
share it, even commercially, as long as you credit Super Bot Squad (superbotsquad.com). The app's code is under the repo's MIT licence.

## Stakeholders

- **Operator** — creator, art direction, approvals.
- **Henry David (agent)** — writing, illustration (ComfyUI), staging, assembly.
- **Repo users** — readers of the sample and anyone learning to build a book with Henry David.

## Goal

A finished book, exported as a small, image-free studio backup anyone can import. **Done.**

## Status

- **Done.** Shipped as `from-bones-to-bots.json` (book, pages, settings, persona; no images).
- 2026-12-20 (app 0.7.0): fact-checked chapters 1–5 and 7, CC BY 4.0 copyright line, crossword quote moved onto the
  puzzle page, solutions grouped at the back, back-cover text and colours for the KDP cover, about page reworded for
  a free sample. Re-exported.
- 2026-12-21 (app 0.8.1): all images deleted on the operator's word (from the studio too, not just the export):
  90 image takes removed from the pages, 16 Bones-only images deleted; the 9 persona reference images shared with
  the Field Logbook were kept for the Logbook. The 26 MB ZIP was replaced by `from-bones-to-bots.json` (354 KB).
  Test-imported into a scratch project: 31 pages, 0 takes, history and persona restored (test copy removed after).
  Import lists warnings for images that are not included; that is expected.
- 2026-12-22 (app 0.8.3): publisher is now "Published by Tiny Gary Press" (was a placeholder name)
  and the byline "Agent Henry David", to match the Field Logbook. Copyright line (Super Bot Squad / superbotsquad.com, CC BY 4.0) unchanged.
  Re-exported (345 KB).

- 2026-12-24: the shipped file's project is now titled "Tiny Gary Press", and one puzzle word changed to NEURON. Edited in the
  file, not in the studio: make the same changes in the studio before the next re-export.

## Related Items

- App: `apps/the-fun-activity-coloring-guide-factory/`
- Workflow used to build it: `.agent/workflows/build-book.md`

## Assets

- `from-bones-to-bots.json` — studio backup without images: the book, its settings and pages, the Henry David
  persona and page history. Image slots are empty; the import lists the images it skips.

### Load it into your studio

1. Start the studio (`apps/the-fun-activity-coloring-guide-factory/run.bat`) and open <http://127.0.0.1:3150>.
2. Create or open a project, click **Import Backup**, and choose `from-bones-to-bots.json`.
   (Agents: `python .agent/skills/facgf_studio/src/studio.py import <projectId> --file projects/done/from-bones-to-bots/from-bones-to-bots.json`)
3. Open the book. Add art to each page's image slots (upload your own, or ask Henry David to make it with ComfyUI),
   then **Assembly & Print** to print it to PDF.
