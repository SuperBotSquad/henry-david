import { APP_VERSION } from "@/lib/version";

export const OPENAPI_SPEC = {
  openapi: "3.1.0",
  info: {
    title: "The Fun Activity Coloring Guide Factory API",
    version: APP_VERSION,
    description:
      "Symmetric REST API for Book Factory Studio. Follows the Parity Law: every UI action is exposed via REST and vice versa.",
  },
  servers: [{ url: "http://127.0.0.1:3150", description: "Local Studio Server" }],
  paths: {
    "/api/health": { get: { summary: "Health check and version info" } },
    "/api/help": { get: { summary: "Structured Help Center documentation (shared by UI and agents)" } },
    "/api/openapi.json": { get: { summary: "OpenAPI 3.1 discovery document" } },
    "/api/events/stream": { get: { summary: "Server-Sent Events stream for live UI updates" } },
    "/api/inbox": { get: { summary: "Open comments and pages needing revision (filterable by projectId/bookId)" } },
    "/api/projects": {
      get: { summary: "List all projects" },
      post: { summary: "Create a project" },
    },
    "/api/projects/{projectId}": {
      get: { summary: "Get project with personas, books, and comments" },
      patch: { summary: "Update project" },
      delete: { summary: "Delete project" },
    },
    "/api/projects/{projectId}/personas": {
      get: { summary: "List personas in a project" },
      post: { summary: "Create a persona in a project" },
    },
    "/api/personas/{personaId}": {
      patch: { summary: "Update persona" },
      delete: { summary: "Delete persona" },
    },
    "/api/projects/{projectId}/books": {
      get: { summary: "List books in a project" },
      post: { summary: "Create a book in a project (optionally with starter front/back matter)" },
    },
    "/api/projects/{projectId}/books/import": {
      post: { summary: "Restore a book backup into a project: multipart 'file' (.zip or .json), raw application/zip, or a JSON manifest body. A ZIP restores settings, persona, pages, takes, media, comments and page history." },
    },
    "/api/books/{bookId}": {
      get: { summary: "Get full book with ordered pages, takes, assets, and comments" },
      patch: { summary: "Update book settings, trim size, margins, and typography (fonts = whole object; fontRoles = { role: { assetId | family, sizePt, ... } } to change single text roles, e.g. use an uploaded font)" },
      delete: { summary: "Delete book" },
    },
    "/api/books/{bookId}/pages": {
      get: { summary: "List ordered pages in a book" },
      post: { summary: "Add a page/section/activity to a book. pageType must belong to the section (front_matter: cover, plain, welcome, how_to, toc, epigraph; chapter: chapter; activity: crossword, word_scramble, word_search, maze, quiz, draw_by_grid, dots_and_boxes, notebook; back_matter: plain, congratulations, acknowledgments, wish_you_were_here, about, fun_facts, other_books, solutions_divider)" },
    },
    "/api/books/{bookId}/pages/reorder": {
      post: { summary: "Reorder pages in a book by ordered array of pageIds" },
    },
    "/api/books/{bookId}/print": {
      get: { summary: "Render pixel-perfect print-ready HTML document for Print to PDF" },
    },
    "/api/books/{bookId}/preflight": {
      get: { summary: "KDP pre-flight (B&W paperback): page count, margins vs KDP minimums, image DPI at printed size, colour images, faint grey boxes, answer placement, placeholder text, approval (?dpi=300)" },
    },
    "/api/books/{bookId}/print-prep": {
      post: { summary: "Make images print-ready: upscale toward the DPI target, greyscale, whiten near-white backgrounds; each becomes the new active take (originals kept). Body: { dpi?, whiten?, grayscale?, pageIds?, dryRun? }" },
    },
    "/api/books/{bookId}/cover": {
      get: { summary: "KDP full-wrap cover (back + spine + front, 0.125in bleed, barcode area kept clear) as print HTML. ?pages=N, ?guides=1, ?format=json for dimensions" },
    },
    "/api/books/{bookId}/export": {
      get: { summary: "Export a complete book backup: ?format=zip (book.json + print.html + media files) or ?format=json (manifest only)" },
    },
    "/api/pages/{pageId}": {
      get: { summary: "Get a single page with takes and comments" },
      patch: { summary: "Update page text, section/pageType (must belong together; 400 lists the valid types), layout (one of the 5 layouts), status, visibility, and data (merge-style JSON object of template text/options; see GET /api/help → Book Studio → Editable page text). Retired type \"copyright\" is stored as \"plain\"." },
      delete: { summary: "Delete page (a full copy is kept — response includes revisionId; restore with POST /api/history/{revisionId}/restore)" },
    },
    "/api/pages/{pageId}/undo": {
      post: { summary: "Undo the most recent recorded change to this page (call again to redo)" },
    },
    "/api/books/{bookId}/history": {
      get: { summary: "Page history, newest first: each entry is a page as it was BEFORE a change. ?deleted=true = Trash (deleted pages that can be restored); ?pageId= one page; ?limit=1-200" },
    },
    "/api/history/{revisionId}": {
      get: { summary: "One history entry: the saved snapshot, the page as it is now, and which fields differ" },
    },
    "/api/history/{revisionId}/restore": {
      post: { summary: "Restore an entry: re-creates a deleted page (same id, position, text, settings, images), reverts an edited page to that earlier version (itself undoable), or re-applies an earlier page order" },
    },
    "/api/pages/{pageId}/takes": {
      get: { summary: "List candidate takes for a page" },
      post: { summary: "Stage an existing asset as a candidate take on a page slot. Only slots the page prints are accepted (400 names the ones that do; see GET /api/help → Image slots)" },
    },
    "/api/pages/{pageId}/puzzle/generate": {
      post: { summary: "Run deterministic puzzle generator (crossword: entries; word_search: words, gridSize; word_scramble: words, wordCount; maze: width, height). Merged into the page data; other settings (e.g. includeSolution) are left as they are" },
    },
    "/api/takes/{takeId}": {
      patch: { summary: "Update take (set active ★, rating, feedback, label)" },
      delete: { summary: "Delete take" },
    },
    "/api/media": {
      get: { summary: "List media/font assets (?scope=all|project|shared|project_and_shared&projectId=...&mediaType=image|font)" },
      post: { summary: "Upload an image or font (multipart/form-data; mediaType=font for .ttf/.otf/.woff/.woff2) with optional provenance recipe" },
    },
    "/api/media/cleanup": {
      post: { summary: "Remove images not used by any take, persona default image or page data (fonts are kept), and delete stray files on disk no asset refers to" },
    },
    "/api/media/{assetId}": {
      get: { summary: "Get asset metadata and recipe" },
      patch: { summary: "Update asset tags, notes, or archive state" },
      delete: { summary: "Delete asset" },
    },
    "/api/media/{assetId}/file": {
      get: { summary: "Serve raw image or font file bytes" },
    },
    "/api/media/{assetId}/edit": {
      post: { summary: "Apply non-destructive image edits (crop, rotate, flip, adjust, cleanEdges, trimAndSquare, grayscale, whiten, upscaleTo) and save as new asset/take" },
    },
    "/api/comments": {
      get: { summary: "List comments (?projectId=...&bookId=...&pageId=...&resolved=true|false)" },
      post: { summary: "Create a comment at Project, Book, or Page level with full UI/API attribution" },
    },
    "/api/comments/{commentId}": {
      patch: { summary: "Edit, resolve, or reopen a comment (records resolvedBy, resolvedVia, resolvedAt)" },
      delete: { summary: "Delete comment" },
    },
  },
};

