# Changelog

All notable changes to The Fun Activity Coloring Guide Factory are recorded here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) · Versioning: [Semantic Versioning](https://semver.org/) (`0.x` = pre-release beta).

**How to release:** bump `version` in `package.json` (the only place the number lives — the UI, `/api/health`,
`/api/help` and `/api/openapi.json` all read it), then add a new section here.

## [0.8.4] - 2026-12-24

### Security
- Zod 4, sharp 0.35, Vitest 4 and patched transitive packages; `npm audit` reports no known vulnerabilities.

### Changed
- Neutral example names in the project and persona forms and the help text.

## [0.8.3] - 2026-12-21

### Changed
- **Darker notebook lines**: the default line colour on lined / graph pages and the Notes pages is now dark grey `#6b7280` (was `#9ca3af`, which printed faint in black & white). Pages saved with an old default (`#cbd5e1` or `#9ca3af`) get the new one; any other colour you set is kept. The box border now uses the line colour in print too, the same as the preview.

## [0.8.2] - 2026-12-21

### Fixed
- **Lined and graph notebook pages end on a whole row** (and graph paper on a whole column, centred) instead of a cut-off sliver at the bottom of the box. Print and preview both size the box with CSS `round()`; browsers without it keep the old full-height box.

## [0.8.1] - 2026-12-21

The copyright page is a normal page again. 0.8.0 replaced the Copyright Page with a "Plain Page" that had its own rules (hidden title, one picture, a "text at the bottom" switch). That was more template, not less.

### Changed
- **Plain Page is now "Page"**: a standard front / back matter page with no extras. Its title prints, with the **Left / Right Accents** beside it; it has a subtitle, an illustration, text exactly as typed (press Enter for blank lines to push text down the page), the character quote and its art, and per-page Title / Subtitle / Body / Quote font sizes. Same settings, same place in the editor, same template as the other standard pages. Old Copyright Pages become Pages (text kept, 8.5pt body).
- Removed the "Text at the bottom of the page" option (`data.textAtBottom`); blank lines do that job.

### Fixed
- The header showed the version the studio was started with (v0.7.0 after updating); it now reads `package.json` directly.
- The Body Text box grows with its text (up to 16 lines), so text pushed down with blank lines is not hidden below the fold of the box.
- Preview vs print: the running footer (and page number) now shows in the preview on every page that prints it — standard pages, Table of Contents, epigraph, chapter text pages, Award certificates and Wish You Were Here — not only on some.

## [0.8.0] - 2026-12-20

Every setting works. An audit of every page type (all front and back matter, all five chapter layouts, every activity with its Instruction, Solution, Award and Your Turn pages) found settings that did nothing, images that were accepted but never printed, and options reachable only through the API. One table now decides what each page offers, and the editor, print, preview, book check, help and API all follow it.

### Changed
- **One source of truth** (`src/lib/pageSpecs.ts`): for each page type and layout it lists the text fields, extra settings, image slots and extra pages that actually print. Image Takes shows only those slots (with labels that say where each prints); the editor shows only those fields.
- **Copyright Page type retired.** Existing ones are converted automatically when the studio starts, on backup import, and when an API call still asks for `copyright` (see 0.8.1 for what they became).
- Generating a puzzle no longer switches its Solution page back on.

### Added
- **Page type** can be changed in the editor (`PATCH /api/pages/:id` with `pageType`, checked against the section).
- Editor fields for settings that were API-only: Cover KDP text (back-cover text, tagline, spine text, colours), Welcome sign-off, How To glossary, Fun Facts facts and closing note, Other Books list and closing line, Quiz questions (with a format check), Draw by Grid squares per side, Dots & Boxes rows and columns, Notebook line colour, Word Search grid size, Word Scramble word count, maze width and height separately, and the intro text of word search, scramble and maze.
- **Images that will not print** are listed on the page (with Remove buttons) and in the book check (`image_not_printed`); each take card has a Remove button.
- The TOC preview says when the book's Table of Contents is switched off.
- Book check warns about **content that will not print** (`content_not_printed`), e.g. a glossary or closing note on a page type that does not print it.
- The editor shows the API's message when a save, image or type change is refused, instead of failing silently.

### Fixed
- The API accepted any page type in any section, any layout, and images in any slot; it now answers 400 with the valid choices.
- Epigraph printed only one of its two images; single-text chapters dropped the main image while still offering it; single-image chapters offered text that never printed.
- Glossary, facts, books and closing notes printed on any page type that had the data; they now print only on their own page type.
- Preview vs print: Wish You Were Here showed 3 of 4 stamps, the quote disappeared when a Fun Facts closing note existed, and the chapter subtitle used a different font.
- The cover's "flanking accents" checkbox only ever affected the preview; it is now labelled as a preview setting.
- **Tall or wide mazes ran off the page** (and over the page number); the maze now fills the space left on the page. Big crossword and word search Solution grids shrink to fit under the Solution art and note.
- Creating a project, persona, book or page, or staging a take, failed when optional fields were sent as `null` (as the studio CLI does); `defaultLayout` is now checked.
- Saving the editor form only writes list and number fields you changed (live edits by agents are kept; a quiz is not saved until it reads cleanly). After a page type or layout change, new images go to a slot the page prints.
- Older pages keep saving: section / type are checked only when they change, a layout only when it changes. Old images in the legacy `cover` slot still count as the main picture.
- An Instruction page no longer prints the page's hidden body text or quote on types that do not offer them.

## [0.7.0] - 2026-12-20

KDP-ready print output. A page-by-page review of two finished books against Amazon KDP's paperback rules found problems in the print layout itself; they are fixed here for every book.

### Added
- **KDP Checks** on the Assembly & Print page (`GET /api/books/:bookId/preflight`): page count (odd counts get a blank page from KDP), margins against KDP's minimums for the page count, each image's resolution at the size it actually prints, colour images in a black & white book, faint grey boxes behind art, answers next to their puzzles, leftover placeholder text, and approval.
- **Print Prep Images** (`POST /api/books/:bookId/print-prep`, `dryRun` to preview): upscales low-resolution images toward 300 DPI, converts to greyscale and whitens near-white backgrounds. Each result becomes the new active take; originals stay as earlier takes. The image editor (`POST /api/media/:assetId/edit`) gained the same `grayscale`, `whiten` and `upscaleTo` steps.
- **KDP full-wrap cover** (`GET /api/books/:bookId/cover`, Open KDP Cover): back + spine + front at KDP's exact size for the page count (spine = pages x 0.002252in, 0.125in bleed), the barcode corner kept clear, spine text only when the spine is wide enough, optional guides. Back-cover text, tagline, spine text and colours are edited on the Cover page.
- The cover is designed, not just measured: a double-rule frame on the front, the art on a white plate sized to its proportions (line art works on any cover colour), title / subtitle / ornament / bylines; on the back a bold lead line, real bullet lists, an optional vignette on a matching plate, the tagline and the publisher line clear of the barcode. Cover and ink colours are set on the Cover page.
- **Copyright Page** page type (front matter): no heading, small text set at the foot of the page, the classic title-page verso.
- `studio.py preflight`, `print-prep`, `cover`, and `pdf` (saves the interior or the cover as a PDF with local Chrome/Edge; the cover is trimmed to the exact KDP size, since browsers round PDF sizes to 1/60in). `image-edit` gained `--grayscale --whiten --upscale-to`.

### Fixed
- **Page numbers and running footer** sat 0.20in from the bottom edge, under KDP's 0.25in minimum; now 0.35in. On left-hand pages the number was on the inner (spine) side; it is now on the outside edge, and the footer follows the page margins. The footer shows on every numbered page instead of only some.
- **Lined notebook pages** could print with a missing block of lines (a Chrome PDF problem with gradient backgrounds); lines and graph paper are now real lines, in a grey dark enough for KDP's black & white printing.
- **Puzzle answers were in colour** (yellow word-search highlights, red maze path); now black outlines around each word and a grey maze path.
- **Crossword grid** was about 2in wide with heavy solid-black blocks; it now sizes to the page (up to 0.45in squares) and only answer squares are drawn. Mazes have START/FINISH labels. Word search, scramble, maze and crossword show a short instruction when the page has none.
- Activity intros, award lines, scramble letters and grid labels fell back to Times / Consolas / Inter; they now use the book's fonts. Text prints in pure black instead of navy (no halftoning), quotes and apostrophes are curly, and " — Solution" no longer wraps onto its own line.
- **Wish You Were Here** dropped its 4th decoration image in print, and had no page number.
- **Draw by Grid** reference and blank grid could land back-to-back; they now always face each other (a Notes page is added before them when needed).
- Chapter text on spreads sits together with its quote, centred under the title, instead of leaving a large gap.
- The live preview draws puzzles with the same code as print, so they always match.
- Checkboxes ("[ ]") print as drawn boxes instead of a symbol that depended on a system fallback font, and wrapped checkbox lines hang under the text. The Puzzle Solutions divider no longer says "Check your answers below!" over an empty page.

## [0.6.0] - 2026-12-20

### Added
- **Custom fonts, for real.** Book Settings → Typography now has **Upload Custom Font** (.ttf, .otf, .woff, .woff2), and every text role's font list has a *Your uploaded fonts* section. Uploaded fonts render in the live preview and in print HTML, and travel with the book in backups (the ZIP's `print.html` uses the bundled font file). The Help Center described this feature before, but it did not exist: there was no upload control and print never loaded the font.
- API: `PATCH /api/books/:bookId` accepts `fontRoles` to change single text roles without resending the whole fonts object, e.g. `{ "fontRoles": { "heading": { "assetId": "<font asset>" }, "body": { "family": "Lora", "sizePt": 11 } } }`. An uploaded font's family name comes from its file name. `GET /api/media` accepts `scope=project_and_shared`.
- `studio.py upload <file> --font` and `studio.py book-font <bookId> --role heading|titles|all --asset <fontAssetId> | --google "<Family>" [--size N]`.
- `npm run lint` works (ESLint flat config with the Next.js rules) and is now part of `npm run check`.

### Fixed
- **Clean Unused Media no longer deletes images a persona uses.** It only checked page takes, although its help said personas were protected. It now keeps persona default images and images referenced from page settings, never touches fonts, and also deletes stray files on disk that no media record points to (older than 10 minutes).
- **Deleting a project now deletes its media files** from `storage/`, not just their database records.
- **Restoring a backup into a different project no longer shares images with the original project.** In 0.5.0 an identical image owned by another project was reused, so deleting that project would have removed the images from the restored book. Images are now reused only when shared or owned by the target project.

## [0.5.0] - 2026-12-20

### Added
- **Import Backup button** on each project page (Books tab). Restores a book from a backup `.zip` or `.json`, the same as `POST /api/projects/:projectId/books/import`. Before this, restoring was only possible through the API (a Parity Law gap).
- `studio.py import <projectId> --file <backup.zip>` and `studio.py export <bookId> --format zip --out <file>` for agents.

### Fixed
- **Backups now move a book to another machine with nothing lost.** Importing used to keep only the text: images, takes, the persona, comments, the top/bottom margins and page statuses were dropped, and every page came back as a draft. A ZIP backup now restores the book's settings (every field), its persona, every page with its status, every image take and media file, book and page comments, and page history (so Undo and the Trash keep working).
- The export now also carries images that only page history, persona default images or local fonts refer to, and its `print.html` opens offline (images point at the files inside the ZIP).

### Changed
- Backup format version 2 (`book.json` has `"format": "facgf-book-backup", "version": 2` and a full asset list). Older 0.4.x backups (ZIP or JSON) still import, images included.
- Restoring a book that already exists on this machine creates a separate copy titled "(restored copy)" with new ids; images identical to ones already in the library are reused, not duplicated. On another machine every id is kept.
- Tests now run against their own throwaway database and storage folder (`prisma/test.db`, `.test-storage/`), never the studio's real data.

## [0.4.0] - 2026-12-19

### Added
- **Bold in body text.** Wrap text in `**double asterisks**` to print it bold, in the live preview and in print (body text on any page). Handy for names and headings inside a paragraph, e.g. on Acknowledgments. The editor shows a hint under Body Text, and `GET /api/help` documents it.

### Changed
- Sample-book content update (a two-page Acknowledgments) — content only; the page types and templates are unchanged.

## [0.3.0] - 2026-12-19

### Added
- **Page history, undo and Trash.** Every change to a page (text and settings, image takes, puzzle rebuilds, deletion, and page reordering) is now saved as it was beforehand. New **History** button (top bar, and on each page) with **Recently deleted** — bring a deleted page back in its old position with its text, settings and images — and **All changes**, listing who changed what (person or agent, UI or API) with a Restore button. Deleting a page shows an **Undo** toast. Restoring is itself undoable.
- API for the same: `GET /api/books/:bookId/history` (`?deleted=true`, `?pageId=`), `GET /api/history/:revisionId`, `POST /api/history/:revisionId/restore`, `POST /api/pages/:pageId/undo`. `DELETE /api/pages/:pageId` now returns a `revisionId`.
- New `PageRevision` database table (added automatically by `prisma db push`; no existing data changes). Covers pages only — not book settings, the media library or comments. Up to 100 entries kept per page; deleted-page copies are kept until restored.

## [0.2.1] - 2026-12-19

### Fixed
- Extra blank lines and leading spaces typed into page text are no longer discarded. Every extra blank line now adds one line of space, and spaces at the start of a line (manual centering/indenting) are kept, in both the preview and the printed pages. Applies to body text, intros, quotes, attribution/dedication and all the per-page text fields. Previously the editor trimmed the per-page text fields on save and the page renderers collapsed blank lines and spaces.

## [0.2.0] - 2026-12-18

### Added
- Font-size controls for every text area on every page and sub-page (cover, TOC, epigraph, front/back matter, chapters, puzzles, and the Instruction, Solution, Award and Your Turn pages). Available in the editor's "Font Sizes" box and as `data` keys via the API (listed in `GET /api/help`).

## [0.1.0] - 2026-12-18

First beta release.

### Added
- Initial release. We're tracking versions and changes from here on.
