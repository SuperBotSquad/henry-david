import { APP_VERSION } from "@/lib/version";
import { FONT_SIZE_KEYS, getPageSpec, getSubPageSlots, PAGE_TEXT_FIELDS, PAGE_TYPES_BY_SECTION, SUBPAGE_LABELS, SUBPAGE_VIEWS } from "@/lib/constants";

/** "cover = main, chibiLeft, ...; plain = main; ..." built from the same table the editor, API and print use. */
function slotsByPageType(): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const [section, types] of Object.entries(PAGE_TYPES_BY_SECTION)) {
    for (const t of types) {
      if (seen.has(t.id)) continue;
      seen.add(t.id);
      if (section === "chapter") {
        for (const layout of ["spread_text_left", "single_text", "single_image"]) {
          out.push(`chapter (${layout}${layout === "spread_text_left" ? ", spread_image_left, coloring_spread" : ""}) = ${getPageSpec(t.id, section, layout).slots.map((sl) => sl.id).join(", ")}`);
        }
      } else {
        out.push(`${t.id} = ${getPageSpec(t.id, section).slots.map((sl) => sl.id).join(", ") || "none"}`);
      }
    }
  }
  return out.join("; ");
}
export interface HelpSection {
  id: string;
  pageName: string;
  route: string;
  summary: string;
  howItWorks: string[];
  keyControls: { label: string; description: string }[];
  apiEndpoints: string[];
}

export interface HelpDocument {
  appName: string;
  version: string;
  tagline: string;
  parityNote: string;
  quickStart: string[];
  sections: HelpSection[];
}

export const HELP_DOCUMENT: HelpDocument = {
  appName: "The Fun Activity Coloring Guide Factory",
  version: APP_VERSION,
  tagline: "Local-first Book Studio, Review Workspace & Print-Ready Publishing Engine for Humans and Agents.",
  parityNote:
    "The Parity Law: Everything a human can do in the Web UI can also be done via the REST API, and vice versa. The app contains zero in-app AI generators—agents like Henry David create content and artwork externally (e.g., via ComfyUI) and stage them here for review, editing, and print publishing.",
  quickStart: [
    "Create a Project to group a brand series (e.g., 'Cryptid Guides' or 'Homestyle Books').",
    "Add a Brand Persona and any reference artwork/chibis inside the Project.",
    "Create a Book inside the Project, pick one of the 7 KDP print sizes, and configure fonts and margins.",
    "Build pages (Front Matter, Chapters/Topics, 7 Activity/Puzzle Suites, Notebook pages, Back Matter) manually or let Henry David stage drafts and candidate image takes via the REST API.",
    "Review pages in the 3-Pane Book Studio: inspect the live print-accurate preview, pick favorite image takes ★, leave comments, and approve pages.",
    "Open Assembly & Print to inspect the full book and print the pixel-perfect HTML layout directly to PDF from your browser.",
  ],
  sections: [
    {
      id: "projects-hub",
      pageName: "Projects Hub (Home)",
      route: "/",
      summary: "Your top-level dashboard listing every brand/series Project, active books, approval progress, and quick access to the Shared Media Library.",
      howItWorks: [
        "Each Project is a brand container holding Personas, a Project Media Library, standing Project-level comments, and multiple Books.",
        "Click any Project card to open its Project Dashboard, or click '+ New Project' to start a new series.",
      ],
      keyControls: [
        { label: "+ New Project", description: "Create a new brand/series project with title and description." },
        { label: "Shared Media Library", description: "Browse or upload reusable images and custom fonts shared across all projects." },
        { label: "Help", description: "Open this guide anytime (also readable by Henry David via GET /api/help)." },
      ],
      apiEndpoints: ["GET /api/projects", "POST /api/projects", "GET /api/media", "GET /api/help"],
    },
    {
      id: "project-dashboard",
      pageName: "Project Dashboard (Books, Personas, Media & Project Comments)",
      route: "/projects/[projectId]",
      summary: "Manage all books in a series, Brand Factory personas, project-level reference artwork, and standing project comments.",
      howItWorks: [
        "Books Tab: View every book in the project, see live approval progress bars, create new books, or restore one from a backup (Import Backup).",
        "Personas Tab (Brand Factory): Define character names, visual descriptions, voice constitutions, websites, and theme presets shared across books.",
        "Media Library Tab: Upload reference images, filter project vs. shared assets, inspect ComfyUI generation recipes, or clean up unused images.",
        "Project Comments Tab: Leave standing instructions that apply to every book in the project.",
      ],
      keyControls: [
        { label: "+ New Book", description: "Create a book inside this project with a chosen trim size and starter structure." },
        { label: "Import Backup", description: "Restore a book from a backup .zip (everything: pages, images, persona, comments, history) or .json. Restoring a book that already exists here makes a separate '(restored copy)'; identical images are reused, not duplicated." },
        { label: "+ New Persona", description: "Add a Brand Factory persona with character description and voice constitution." },
        { label: "Upload Media", description: "Upload PNG/JPG/WebP artwork or custom fonts to the project library." },
        { label: "Clean Unused Media", description: "Remove images that no page, persona or page setting uses (fonts are kept), plus stray files left on disk. Page history that showed a removed image restores without it." },
      ],
      apiEndpoints: [
        "GET /api/projects/:projectId",
        "GET/POST /api/projects/:projectId/personas",
        "GET/POST /api/projects/:projectId/books",
        "POST /api/projects/:projectId/books/import",
        "GET/POST /api/media",
        "GET/POST /api/comments?projectId=...",
      ],
    },
    {
      id: "book-studio",
      pageName: "3-Pane Book Studio (Chapters, Front/Back Matter & Activities)",
      route: "/books/[bookId]",
      summary: "The main workspace for reviewing, editing, commenting, and approving every page in a book with a live true-to-print preview.",
      howItWorks: [
        "Left Pane (Book Outline): Collapsible tree grouped into Front Matter, Chapters/Topics, Activities & Games, and Back Matter. Shows approval status dots, open comment badges, visibility toggles, reorder arrows, and '+ Add Page'.",
        "Center Pane (Live Print-Accurate Preview): Renders the selected page or 2-page spread at the real KDP trim aspect ratio, margins, gutters, and fonts. Toggle KDP margin guides or switch between Single Page and 2-Page Spread views.",
        "Right Pane (Inspector): Three tabs — Comments (with full UI vs. API attribution and resolve/reopen), Image Takes (click ★ to select active candidate, inspect generation recipe, or launch the built-in non-destructive Image Editor), and Edit & Layout (edit text, layout mode, quotes, TOC toggle, or puzzle configuration).",
      ],
      keyControls: [
        {
          label: "Editable page text (UI fields = API `data` keys)",
          description:
            "Every piece of template text is editable in the UI and via PATCH /api/pages/:pageId with {data:{...}} (merge the existing data object; blank/absent = built-in default). Keys: " +
            Object.values(PAGE_TEXT_FIELDS)
              .map((f) => `${f.key} (${f.label})`)
              .join("; ") +
            "; plus includeInstruction (bool), includeAward (bool), includeSolution (bool), tocEntrySizePt (TOC entries + page numbers), titleSizePt / bodySizePt / quoteSizePt, and for epigraph pages attribution + dedication. Lists (UI: one item per line, \"left | right\"): glossary [{term, definition}] on How To pages, facts [{heading, body}] on Fun Facts, books [{title, description}] on Other Books, questions [{question, options[], answerIndex, explanation}] on Quiz pages. Numbers: gridSize (Draw by Grid squares per side 3-12; Word Search letters per side), wordCount (Word Scramble), width/height (Maze), rows/cols (Dots & Boxes 2-20); notebookStyle (lined/graph/blank) and lineColor (#hex) on Notebook pages. Each block prints only on the page type that offers it.",
        },
        {
          label: "Activity sub-pages (Instruction, Solution, Award, Your Turn) — own text AND own image slots",
          description:
            "Each printed sheet an activity generates is its own page in the outline (UI) and has its own image slots (API: POST /api/pages/:pageId/takes with {slot}). Turn them on/off with data flags includeInstruction / includeSolution / includeAward. Slots: " +
            SUBPAGE_VIEWS.map((v) => `${SUBPAGE_LABELS[v]} = ${getSubPageSlots(v).map((sl) => sl.id).join(", ")}`).join("; ") +
            ". The Solution page exists for crossword, word search, word scramble, maze and quiz; Your Turn for Draw by Grid.",
        },
        {
          label: "Image slots: only the ones that print",
          description:
            "Each page type offers only the image slots it prints (UI: Image Takes; API: POST /api/pages/:pageId/takes with {slot}, which refuses a slot that would not print and lists the ones that do). Images left in a slot that no longer prints (after changing the page type or a chapter's layout) are listed under Image Takes with a Remove button, and KDP Checks warns about them. Slots by page type: " +
            slotsByPageType() +
            ".",
        },
        {
          label: "Page type (UI: Page Type select at the top of Edit & Layout; API: PATCH /api/pages/:pageId {section, pageType})",
          description:
            "Change what a page is without retyping it: text, settings and images are kept. The API refuses a page type that does not belong to the section. The Page (front or back matter) is a normal page with no extras: title (with Left/Right Accents beside it), subtitle, picture, text exactly as typed, quote, and per-page font sizes. Use it for a copyright page or any page that needs no special template.",
        },
        {
          label: "Per-text-area font sizes (UI 'Font Sizes' box = API `data` keys, in points 6-120)",
          description:
            "Every text area can override its book-default font size by setting a number in the page's data via PATCH /api/pages/:pageId {data:{...}} (remove the key to go back to the default). Keys: " +
            FONT_SIZE_KEYS.join(", ") +
            ". Which keys apply depends on the page type: e.g. titleSizePt/subTitleSizePt/bodySizePt/quoteSizePt on chapters and front/back matter; tocEntrySizePt on the TOC; attributionSizePt/dedicationSizePt on the epigraph; puzzleTextSizePt for clues/word bank/scramble list/quiz; instruction*, solution*, award* and yourTurn* keys for those sub-pages; cover* keys on the cover.",
        },
        {
          label: "Page History, Undo & Trash (UI: History button in the top bar and on each page; API: /api/books/:bookId/history)",
          description:
            "Before every change to a page — text/settings edits, image take changes, puzzle rebuilds, deleting it, or reordering pages — the page is saved as it was. History > Recently deleted lists deleted pages and brings one back in its old position with its text, settings and images; History > All changes lists every earlier version (who changed it, UI or API, and which fields) with a Restore button. Deleting a page shows an Undo toast. Restoring an earlier version never destroys anything: the state it replaces is saved too, so a restore can itself be undone. Covers pages only (not book settings, the media library or comments). API: GET /api/books/:bookId/history[?deleted=true][&pageId=][&limit=], GET /api/history/:revisionId, POST /api/history/:revisionId/restore, POST /api/pages/:pageId/undo (revert the last change; call again to redo). DELETE /api/pages/:pageId returns {revisionId} for a one-call undo. Up to 100 entries are kept per page; deleted-page copies are kept until restored.",
        },
        {
          label: "Body text spacing & bold",
          description:
            "Body text is printed exactly as typed: single line breaks stay line breaks, a blank line starts a new paragraph, every extra blank line adds one line of space, and leading spaces are kept (manual indenting/centering). Wrap text in **double asterisks** to print it bold (body text only). Same in the UI and in PATCH /api/pages/:pageId {bodyText}.",
        },
        { label: "Approve / Flag Revision", description: "Update the page's review status (Draft, Ready for Review, Approved, Needs Revision) with full attribution." },
        { label: "Toggle KDP Margins", description: "Show or hide dashed inside-gutter and trim margin guides on the live page preview." },
        { label: "Image Takes ★", description: "Switch between multiple candidate images staged for a slot without losing earlier versions." },
        { label: "Edit Image", description: "Non-destructively crop, rotate, flip, adjust brightness/contrast/saturation, clean B&W edges, or trim & square—saving the result as a new take." },
      ],
      apiEndpoints: [
        "GET /api/books/:bookId",
        "POST /api/books/:bookId/pages",
        "PATCH/DELETE /api/pages/:pageId",
        "POST /api/pages/:pageId/undo",
        "GET /api/books/:bookId/history",
        "GET /api/history/:revisionId",
        "POST /api/history/:revisionId/restore",
        "POST /api/pages/:pageId/takes",
        "POST /api/pages/:pageId/puzzle/generate",
        "POST /api/media/:assetId/edit",
        "GET/POST /api/comments",
        "PATCH /api/comments/:commentId",
      ],
    },
    {
      id: "activity-suites",
      pageName: "Activity & Puzzle Suites (All 7 Games + Notebook Pages)",
      route: "/books/[bookId] (Activity Pages)",
      summary: "Configure and deterministically generate Crosswords, Word Scrambles, Word Searches, Mazes, Quizzes, Draw by Grid, Dots & Boxes, and Notebook pages.",
      howItWorks: [
        "Add any Activity Suite from the Book Outline '+ Add' menu.",
        "Enter word lists, clues, quiz questions, or grid dimensions in the Edit & Layout tab (or via the REST API), then click 'Generate / Rebuild Puzzle' to compute a clean deterministic grid and solution key.",
        "Toggle whether the suite prints Instruction pages, Solution Keys, and Award Certificates.",
      ],
      keyControls: [
        { label: "Generate / Rebuild Puzzle", description: "Runs the server-side deterministic puzzle generator and updates both puzzle and solution views." },
        { label: "Show Solution Toggle", description: "Preview either the blank solver grid or the filled solution key right inside the studio." },
      ],
      apiEndpoints: ["POST /api/pages/:pageId/puzzle/generate", "PATCH /api/pages/:pageId"],
    },
    {
      id: "book-settings",
      pageName: "Book & Studio Settings",
      route: "/books/[bookId]/settings",
      summary: "Configure book metadata, all 7 KDP print sizes, alternating gutters, Google & custom fonts, default layouts, and local API/backup tools.",
      howItWorks: [
        "Book Details & KDP Size: Set title, subtitle, byline, publisher, copyright, and pick from Letter, Trade, Novel, Digest, A4, Landscape, or Square trim sizes.",
        "Typography & Fonts: Choose a Google Font for each text role, or click Upload Custom Font (.ttf, .otf, .woff, .woff2) and pick it under Your uploaded fonts. Each role has its own size and heading outline strokes. Uploaded fonts show in the live preview and in print, and travel with the book in backups.",
        "Backup & Portability: Export a complete book backup ZIP (settings, persona, every page and its status, all image takes and media files, comments, and page history, plus a print.html that opens offline). Restore it on this or another machine with Import Backup on a project page. Export JSON is the same data without the image files.",
      ],
      keyControls: [
        { label: "Save Settings", description: "Persists book metadata, margins, and typography immediately for both live preview and print HTML." },
        { label: "Upload Custom Font", description: "Uploads a font file to this project's library. Pick it in any font list (Your uploaded fonts), then Save Settings; the preview and print HTML load it automatically." },
        { label: "Export Backup (ZIP)", description: "Downloads a complete portable backup: book.json, print.html and every media file the book uses. Restore it with Import Backup on any project page." },
      ],
      apiEndpoints: [
        "PATCH /api/books/:bookId",
        "GET /api/books/:bookId/export",
        "POST /api/projects/:projectId/books/import",
        "GET /api/openapi.json",
      ],
    },
    {
      id: "print-assembly",
      pageName: "Full Book Assembly & Print-Ready HTML",
      route: "/books/[bookId]/print",
      summary: "Review the complete assembled book, run the KDP checks, make images print-ready, and open the print interior and the KDP cover as PDF-ready pages.",
      howItWorks: [
        "KDP Checks lists what Amazon KDP would reject or print badly in a black & white paperback: page count (KDP adds a blank page to odd counts), margins against KDP's minimums, each image's resolution at the size it actually prints (300 DPI target, under 200 DPI = blurry), colour images, faint grey boxes behind art, answers printed next to their puzzles, leftover placeholder text, and pages not yet approved.",
        "Print Prep Images makes a print-ready copy of every image that needs it: enlarged toward 300 DPI, converted to greyscale, and near-white backgrounds turned pure white. Each copy becomes the new active take; the original stays as an earlier take you can switch back to. For the sharpest result on big chapter art, upscale in ComfyUI instead.",
        "The KDP cover (Cover page → Open KDP Cover) is the full wrap KDP asks for: back cover, spine and front on one sheet at KDP's exact size for your page count, with 0.125in bleed and the barcode corner kept clear. Write the back-cover blurb on the Cover page (blank line = new paragraph, the first paragraph is the bold lead, lines starting with \"•\" or \"-\" become a bullet list), plus a tagline and the cover and ink colours (e.g. #22342b and #f4ecd8). An image in the Cover page's character slot prints as a small vignette on the back. Spine text appears only when the book is thick enough.",
        "For a copyright page, add a Page (front matter) after the cover: give it a title, type the copyright text (press Enter for blank lines to push it down the page), set a small Body font size, and add a picture and accents if you like. Old Copyright Pages became Pages automatically, text kept.",
        "Page numbers and the running footer sit on the outside edge of every page, at least 0.35in from the trim. Two-page activities (Draw by Grid) always face each other; a Notes page is added before them when needed.",
        "Click 'Open Print-Ready HTML / Save PDF' to open the clean standalone HTML print sheet (`GET /api/books/:bookId/print`) with exact `@page` CSS dimensions and alternating gutters, then use your browser's Print → Save as PDF.",
      ],
      keyControls: [
        { label: "Open Print-Ready HTML / Save PDF", description: "Opens the pixel-perfect print HTML document ready for Chrome/Edge Print to PDF." },
        { label: "Print Prep Images", description: "Upscale, greyscale and whiten every image that needs it, as new active takes (originals kept)." },
        { label: "Open KDP Cover", description: "The full-wrap cover at KDP's exact size. Browsers round PDF sizes to 1/60in; Henry David's `studio.py pdf <bookId> --cover` saves it at the exact size." },
        { label: "Toggle Page Visibility", description: "Include or exclude individual pages from the final print output without deleting them." },
      ],
      apiEndpoints: ["GET /api/books/:bookId/print", "GET /api/books/:bookId/preflight", "POST /api/books/:bookId/print-prep", "GET /api/books/:bookId/cover", "GET /api/books/:bookId/export"],
    },
  ],
};

