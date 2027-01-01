import { getPageSpec, normalizePageType, QUOTE_PUZZLE_TYPES, type SubPageView } from "./pageSpecs";

export {
  genericBlocks,
  getAllowedSlots,
  getPageSpec,
  getPrintingSlotIds,
  getSubPageSlots,
  isValidPageType,
  migrateRetiredPage,
  RETIRED_PAGE_TYPE_IDS,
  normalizePageType,
  PAGE_LAYOUT_IDS,
  PAGE_LAYOUTS,
  PAGE_SECTIONS,
  PAGE_TYPES_BY_SECTION,
  QUOTE_PUZZLE_TYPES,
  slotProblem,
  type ExtraEditor,
  type PageSpec,
  type SlotSpec,
  type SubPageView,
} from "./pageSpecs";

export interface BookSizeSpec {
  id: string;
  label: string;
  widthIn: number;
  heightIn: number;
  description: string;
}

export const BOOK_SIZES: BookSizeSpec[] = [
  { id: "letter", label: 'Letter (8.5" × 11")', widthIn: 8.5, heightIn: 11, description: "Coloring books & illustrated guides" },
  { id: "trade", label: 'Trade (6" × 9")', widthIn: 6, heightIn: 9, description: "Standard activity, puzzle & non-fiction books" },
  { id: "novel", label: 'Novel (5" × 8")', widthIn: 5, heightIn: 8, description: "Compact pocket & text-focused books" },
  { id: "digest", label: 'Digest (5.5" × 8.5")', widthIn: 5.5, heightIn: 8.5, description: "Half-letter guides & puzzle books" },
  { id: "a4", label: 'A4 (8.27" × 11.69")', widthIn: 8.27, heightIn: 11.69, description: "International standard print format" },
  { id: "landscape", label: 'Landscape (8.25" × 6")', widthIn: 8.25, heightIn: 6, description: "Wide illustrated scenes & picture books" },
  { id: "square", label: 'Square (8.25" × 8.25")', widthIn: 8.25, heightIn: 8.25, description: "Square coloring & children's books" },
];

export function getBookSizeSpec(id?: string | null): BookSizeSpec {
  return BOOK_SIZES.find((s) => s.id === id) ?? BOOK_SIZES[0];
}

export const GOOGLE_FONTS: string[] = [
  "Londrina Outline",
  "Caveat",
  "Comfortaa",
  "Bangers",
  "Fredoka",
  "Inter",
  "Merriweather",
  "Playfair Display",
  "Comic Neue",
  "Nunito",
  "Quicksand",
  "Poppins",
  "Lora",
  "Open Sans",
  "Roboto",
  "Montserrat",
  "Oswald",
  "Raleway",
  "Pacifico",
  "Patrick Hand",
  "Shadows Into Light",
  "Indie Flower",
  "Kalam",
  "Architects Daughter",
  "Amatic SC",
  "Permanent Marker",
  "Bungee Outline",
  "Creepster",
  "Cinzel",
  "Bitter",
  "JetBrains Mono",
];

export interface FontStyleConfig {
  family: string;
  source: "google" | "local";
  assetId?: string;
  sizePt: number;
  weight: number;
  strokeWidthPx?: number;
  strokeColor?: string;
  hollowFill?: boolean; // white fill + outline stroke for coloring-book style titles
}

export interface BookFontsConfig {
  coverTitle: FontStyleConfig;
  coverSubTitle: FontStyleConfig;
  coverBylines: FontStyleConfig;
  frontMatterTitle: FontStyleConfig;
  heading: FontStyleConfig; // Chapter text page title
  chapterImageTitle: FontStyleConfig; // Chapter illustration/coloring page title
  backMatterTitle: FontStyleConfig;
  body: FontStyleConfig;
  quote: FontStyleConfig;
  footer: FontStyleConfig;
  activityTitle: FontStyleConfig;
  puzzleGrid: FontStyleConfig;
  tocTitle: FontStyleConfig;
  tocEntry: FontStyleConfig;
  // Book-wide configurable layout & print preferences
  solutionPlacement?: "after_each" | "grouped_by_suite" | "grouped_at_back" | "hidden";
  bodyAlignment?: "left" | "center";
  quoteStyle?: "borderless" | "boxed";
  showTitleDivider?: boolean;
  runningFooterEnabled?: boolean;
  runningFooterText?: string;
  tocLeaderStyle?: "dashed" | "dotted" | "none";
}

export const DEFAULT_BOOK_FONTS: BookFontsConfig = {
  coverTitle: { family: "Bangers", source: "google", sizePt: 54, weight: 700, strokeWidthPx: 1.5, strokeColor: "#111827", hollowFill: false },
  coverSubTitle: { family: "Montserrat", source: "google", sizePt: 20, weight: 600 },
  coverBylines: { family: "Merriweather", source: "google", sizePt: 15, weight: 400 },
  frontMatterTitle: { family: "Playfair Display", source: "google", sizePt: 28, weight: 700, strokeWidthPx: 0, strokeColor: "#111827", hollowFill: false },
  heading: { family: "Playfair Display", source: "google", sizePt: 22, weight: 700, strokeWidthPx: 0, strokeColor: "#111827", hollowFill: false },
  chapterImageTitle: { family: "Londrina Outline", source: "google", sizePt: 34, weight: 700, strokeWidthPx: 1.5, strokeColor: "#000000", hollowFill: false },
  backMatterTitle: { family: "Playfair Display", source: "google", sizePt: 28, weight: 700, strokeWidthPx: 0, strokeColor: "#111827", hollowFill: false },
  body: { family: "Merriweather", source: "google", sizePt: 11.5, weight: 400 },
  quote: { family: "Lora", source: "google", sizePt: 14, weight: 600 },
  footer: { family: "Inter", source: "google", sizePt: 9, weight: 400 },
  activityTitle: { family: "Fredoka", source: "google", sizePt: 26, weight: 700, strokeWidthPx: 0, strokeColor: "#111827", hollowFill: false },
  puzzleGrid: { family: "Inter", source: "google", sizePt: 12, weight: 700 },
  tocTitle: { family: "Playfair Display", source: "google", sizePt: 26, weight: 700 },
  tocEntry: { family: "Merriweather", source: "google", sizePt: 10.5, weight: 400 },
  solutionPlacement: "after_each",
  bodyAlignment: "left",
  quoteStyle: "boxed",
  showTitleDivider: true,
  runningFooterEnabled: false,
  runningFooterText: "",
  tocLeaderStyle: "dotted",
};

export function parseBookFonts(raw?: string | null): BookFontsConfig {
  if (!raw) return DEFAULT_BOOK_FONTS;
  try {
    const parsed = JSON.parse(raw) as Partial<BookFontsConfig>;
    return {
      ...DEFAULT_BOOK_FONTS,
      ...parsed,
      // Fallbacks for books saved before separate roles existed
      coverBylines: parsed.coverBylines ?? DEFAULT_BOOK_FONTS.coverBylines,
      frontMatterTitle: parsed.frontMatterTitle ?? parsed.heading ?? DEFAULT_BOOK_FONTS.frontMatterTitle,
      chapterImageTitle: parsed.chapterImageTitle ?? parsed.heading ?? DEFAULT_BOOK_FONTS.chapterImageTitle,
      backMatterTitle: parsed.backMatterTitle ?? parsed.heading ?? DEFAULT_BOOK_FONTS.backMatterTitle,
      footer: parsed.footer ?? DEFAULT_BOOK_FONTS.footer,
    };
  } catch {
    return DEFAULT_BOOK_FONTS;
  }
}

/** Every text role a book can style (also the keys of BookFontsConfig that hold a FontStyleConfig). */
export const FONT_ROLE_KEYS = [
  "coverTitle",
  "coverSubTitle",
  "coverBylines",
  "frontMatterTitle",
  "heading",
  "chapterImageTitle",
  "backMatterTitle",
  "body",
  "quote",
  "footer",
  "activityTitle",
  "puzzleGrid",
  "tocTitle",
  "tocEntry",
] as const satisfies readonly (keyof BookFontsConfig)[];

export type FontRoleKey = (typeof FONT_ROLE_KEYS)[number];

export function buildGoogleFontsHref(fonts: BookFontsConfig): string | null {
  const families = new Set<string>();
  for (const key of FONT_ROLE_KEYS) {
    const cfg = fonts[key] as FontStyleConfig | undefined;
    if (cfg && cfg.source === "google" && cfg.family) {
      families.add(cfg.family);
    }
  }
  if (families.size === 0) return null;
  const query = [...families]
    .map((f) => `family=${encodeURIComponent(f)}:wght@400;600;700`)
    .join("&");
  return `https://fonts.googleapis.com/css2?${query}&display=swap`;
}

/** Uploaded (local) font files used by this book: one entry per asset. */
export function localFontsInUse(fonts: BookFontsConfig): { assetId: string; family: string }[] {
  const seen = new Map<string, string>();
  for (const key of FONT_ROLE_KEYS) {
    const cfg = fonts[key] as FontStyleConfig | undefined;
    if (cfg && cfg.source === "local" && cfg.assetId && cfg.family && !seen.has(cfg.assetId)) {
      seen.set(cfg.assetId, cfg.family);
    }
  }
  return [...seen].map(([assetId, family]) => ({ assetId, family }));
}

/** @font-face rules for a list of uploaded fonts. */
export function fontFaceCss(list: { assetId: string; family: string }[], urlFor: (assetId: string) => string = (id) => `/api/media/${id}/file`): string {
  return list
    .map(({ assetId, family }) => `@font-face { font-family: "${family.replace(/["\\]/g, "")}"; src: url("${urlFor(assetId)}"); font-display: swap; }`)
    .join("\n");
}

/** @font-face rules for every uploaded font the book uses (the preview and print HTML both use this). */
export function buildLocalFontFaceCss(fonts: BookFontsConfig, urlFor?: (assetId: string) => string): string {
  return fontFaceCss(localFontsInUse(fonts), urlFor);
}

/** A font family name from an uploaded file name: "My-Font_Bold.ttf" -> "My Font Bold". */
export function fontFamilyFromFileName(name: string): string {
  return name.replace(/\.(ttf|otf|woff2?|eot)$/i, "").replace(/[-_]+/g, " ").replace(/["\\]/g, "").trim() || "Custom Font";
}

/** Every image slot that exists, for labels in History and pickers. Which slots a page type actually prints: getPageSpec() in pageSpecs.ts. */
export const IMAGE_SLOTS = [
  { id: "main", label: "Main Illustration" },
  { id: "chibiLeft", label: "Left Accent" },
  { id: "chibiRight", label: "Right Accent" },
  { id: "character", label: "Character / Quote Art" },
  { id: "decor1", label: "Decor 1" },
  { id: "decor2", label: "Decor 2" },
  { id: "decor3", label: "Decor 3" },
  { id: "decor4", label: "Decor 4" },
  { id: "award", label: "Award Badge" },
  { id: "instructionLeft", label: "Instruction Left Accent" },
  { id: "instructionRight", label: "Instruction Right Accent" },
  { id: "instructionCharacter", label: "Instruction Character Art" },
  { id: "yourTurnLeft", label: "Your Turn Left Accent" },
  { id: "yourTurnRight", label: "Your Turn Right Accent" },
  { id: "solutionLeft", label: "Solution Left Accent" },
  { id: "solutionRight", label: "Solution Right Accent" },
  { id: "solutionArt", label: "Solution Art" },
  { id: "footer", label: "Footer Icon" },
] as const;

/** Returns `value` if it is a non-blank string, otherwise `fallback`. Used for every editable template text. */
export function textOr(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value : fallback;
}

export interface PageTextField {
  key: string;
  label: string;
  kind: "text" | "textarea";
  placeholder: string;
}

/** Every editable piece of template text stored in the page's `data` (UI + PATCH /api/pages/:id {data}). */
export const PAGE_TEXT_FIELDS: Record<string, PageTextField> = {
  instructionTitle: { key: "instructionTitle", label: "Instruction Page Title", kind: "text", placeholder: "Blank = the page title" },
  instructionText: { key: "instructionText", label: "Instruction Page Text", kind: "textarea", placeholder: "How to play. Blank = falls back to Body Text" },
  instructionQuote: { key: "instructionQuote", label: "Instruction Page Quote", kind: "textarea", placeholder: "Blank = the page's character quote" },
  awardTitle: { key: "awardTitle", label: "Award Title", kind: "text", placeholder: "CERTIFICATE OF ACHIEVEMENT" },
  awardText: { key: "awardText", label: "Award Text", kind: "textarea", placeholder: "Awarded for completing <page title>" },
  awardLine: { key: "awardLine", label: "Award Signature Line", kind: "text", placeholder: "Presented to: _____________________________" },
  solutionText: { key: "solutionText", label: "Solution Page Note", kind: "textarea", placeholder: "Optional line of text under the solution heading" },
  solutionTitle: { key: "solutionTitle", label: "Solution Page Heading", kind: "text", placeholder: "<page title> — Solution" },
  acrossLabel: { key: "acrossLabel", label: "Crossword 'Across' Heading", kind: "text", placeholder: "ACROSS" },
  downLabel: { key: "downLabel", label: "Crossword 'Down' Heading", kind: "text", placeholder: "DOWN" },
  yourTurnTitle: { key: "yourTurnTitle", label: "'Your Turn' Page Title", kind: "text", placeholder: "<page title> — Your Turn!" },
  yourTurnText: { key: "yourTurnText", label: "'Your Turn' Page Instructions", kind: "textarea", placeholder: "Copy one square at a time to recreate the full illustration!" },
  glossaryTitle: { key: "glossaryTitle", label: "Glossary Heading", kind: "text", placeholder: "Glossary" },
  signOff: { key: "signOff", label: "Sign-off Line", kind: "text", placeholder: "e.g. Happy coloring! (prints between the sign-off art)" },
  closingHeading: { key: "closingHeading", label: "Closing Heading", kind: "text", placeholder: "Optional heading after the facts" },
  closingBody: { key: "closingBody", label: "Closing Note", kind: "textarea", placeholder: "Optional note under the closing heading" },
  websiteNote: { key: "websiteNote", label: "Closing Line", kind: "text", placeholder: "Optional line under the book list, e.g. a website" },
  // KDP full-wrap cover (cover page only): GET /api/books/:bookId/cover
  backCoverText: { key: "backCoverText", label: "Back Cover Text (KDP cover)", kind: "textarea", placeholder: "The blurb readers see on the back. **Bold** works; blank lines start new paragraphs." },
  backCoverTagline: { key: "backCoverTagline", label: "Back Cover Tagline", kind: "text", placeholder: "Optional short line under the blurb, e.g. a website" },
  spineText: { key: "spineText", label: "Spine Text", kind: "text", placeholder: "Blank = book title (only printed when the spine is wide enough)" },
  coverBackground: { key: "coverBackground", label: "Cover Background Colour", kind: "text", placeholder: "#ffffff" },
  coverInk: { key: "coverInk", label: "Cover Text Colour", kind: "text", placeholder: "#000000" },
};
export const COVER_TEXT_KEYS = ["backCoverText", "backCoverTagline", "spineText", "coverBackground", "coverInk"] as const;
export const PAGE_TEXT_KEYS = Object.keys(PAGE_TEXT_FIELDS);

/** Default 'Solution' heading suffix, which differs per puzzle type. */
export function solutionSuffix(pageType: string): string {
  return pageType === "word_scramble" ? "Answers" : pageType === "quiz" ? "Answer Key" : "Solution";
}

export const SUBPAGE_VIEWS: SubPageView[] = ["instruction", "solution", "award", "grid_draw"];
export const SUBPAGE_LABELS: Record<SubPageView, string> = {
  instruction: "Instruction Page",
  solution: "Solution Page",
  award: "Award Page",
  grid_draw: "Your Turn (Blank Grid)",
};

export interface FontSizeField {
  key: string;
  label: string;
}

/** Every per-page font-size override stored in the page's `data` (value = points, 6-120; blank/absent = book default). */
export const FONT_SIZE_KEYS = [
  "titleSizePt", "subTitleSizePt", "bodySizePt", "quoteSizePt", "headingSizePt", "puzzleTextSizePt", "tocEntrySizePt",
  "attributionSizePt", "dedicationSizePt",
  "coverSubTitleSizePt", "coverBylineSizePt", "coverFooterSizePt",
  "instructionTitleSizePt", "instructionTextSizePt", "instructionQuoteSizePt",
  "solutionTitleSizePt", "solutionTextSizePt", "solutionAnswerSizePt",
  "awardTitleSizePt", "awardTextSizePt", "awardLineSizePt",
  "yourTurnTitleSizePt", "yourTurnTextSizePt",
] as const;

/**
 * The text areas of a page (or one of its sub-pages) that can have their own font size: only areas
 * the page type prints (see getPageSpec). The editor builds its "Font Sizes" box from this list;
 * print + preview read the same keys.
 */
export function getFontSizeFields(
  pageTypeIn: string,
  section: string,
  sub: SubPageView | null,
  data: Record<string, unknown> = {},
  layout?: string | null
): FontSizeField[] {
  const pageType = normalizePageType(pageTypeIn);
  const f = (key: string, label: string): FontSizeField => ({ key, label });
  if (sub === "instruction")
    return [f("instructionTitleSizePt", "Title"), f("instructionTextSizePt", "Instruction Text"), f("instructionQuoteSizePt", "Quote")];
  if (sub === "solution") {
    const l = [f("solutionTitleSizePt", "Title"), f("solutionTextSizePt", "Note")];
    if (pageType === "word_scramble" || pageType === "quiz") l.push(f("solutionAnswerSizePt", "Answers"));
    return l;
  }
  if (sub === "award") return [f("awardTitleSizePt", "Title"), f("awardTextSizePt", "Text"), f("awardLineSizePt", "Signature Line")];
  if (sub === "grid_draw") return [f("yourTurnTitleSizePt", "Title"), f("yourTurnTextSizePt", "Instructions")];

  if (pageType === "cover")
    return [f("titleSizePt", "Book Title"), f("coverSubTitleSizePt", "Subtitle"), f("coverBylineSizePt", "Bylines"), f("coverFooterSizePt", "Publisher / Copyright")];
  if (pageType === "toc") return [f("titleSizePt", "Title"), f("tocEntrySizePt", "Entries + Page Nos.")];
  if (pageType === "epigraph")
    return [f("quoteSizePt", "Quote (default 22)"), f("attributionSizePt", "Attribution"), f("dedicationSizePt", "Dedication")];
  if (pageType === "wish_you_were_here") return [f("titleSizePt", "Title"), f("quoteSizePt", "Quote")];
  if (section === "chapter") {
    if (layout === "single_image") return [f("titleSizePt", "Title")];
    return [f("titleSizePt", "Title"), f("subTitleSizePt", "Subtitle"), f("bodySizePt", "Body"), f("quoteSizePt", "Quote")];
  }
  if (section === "front_matter" || section === "back_matter") {
    const l = [f("titleSizePt", "Title"), f("subTitleSizePt", "Subtitle"), f("bodySizePt", "Body"), f("quoteSizePt", "Quote")];
    const spec = getPageSpec(pageType, section);
    if (pageType === "welcome" || pageType === "how_to" || spec.extras.includes("closing"))
      l.push(f("headingSizePt", pageType === "welcome" ? "Sign-off" : pageType === "how_to" ? "Glossary Heading" : "Closing Heading"));
    return l;
  }
  if (section === "activity") {
    const l = [f("titleSizePt", "Title")];
    if (getPageSpec(pageType, section).body) l.push(f("bodySizePt", pageType === "draw_by_grid" ? "Reference Page Text" : "Intro Text"));
    if (["crossword", "word_search", "word_scramble", "quiz"].includes(pageType))
      l.push(f("puzzleTextSizePt", pageType === "crossword" ? "Clues" : pageType === "word_search" ? "Word Bank" : pageType === "word_scramble" ? "Scramble List" : "Questions + Options"));
    if (QUOTE_PUZZLE_TYPES.includes(pageType)) l.push(f("quoteSizePt", "Quote"));
    return l;
  }
  void data;
  return [];
}

export const PAGE_STATUSES = [
  { id: "draft", label: "Draft" },
  { id: "ready_for_review", label: "Ready for Review" },
  { id: "approved", label: "Approved" },
  { id: "needs_revision", label: "Needs Revision" },
] as const;
