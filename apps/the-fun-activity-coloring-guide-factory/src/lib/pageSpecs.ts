/**
 * What every page type prints: the ONE list the editor, the REST API, the preview, the print and the
 * KDP checks all read. If a setting is offered here, it shows up in the printed book; if it would not
 * print, it is not offered. `tests/page-specs.test.ts` fills every offered setting of every page type
 * and checks that each one reaches both the preview and the print (and that nothing else does).
 *
 * Change a template in PagePreview.tsx / server/printHtml.ts -> change its entry here, and the other way round.
 */

export type SubPageView = "instruction" | "solution" | "award" | "grid_draw";

export interface SlotSpec {
  id: string;
  label: string;
  hint: string;
}

/** Extra editors a page type has (each stores its values in the page's `data`). */
export type ExtraEditor =
  | "coverKdp" // backCoverText, backCoverTagline, spineText, coverBackground, coverInk
  | "epigraph" // attribution, dedication
  | "signOff" // welcome sign-off line
  | "glossary" // glossaryTitle + glossary [{term, definition}]
  | "facts" // facts [{heading, body}]
  | "closing" // closingHeading, closingBody
  | "books" // books [{title, description}], websiteNote
  | "crossword" // entries + generator, acrossLabel, downLabel
  | "wordSearch" // words + gridSize + generator
  | "wordScramble" // words + wordCount + generator
  | "maze" // width, height + generator
  | "quiz" // questions [{question, options[], answerIndex, explanation}]
  | "drawByGrid" // gridSize
  | "dotsAndBoxes" // rows, cols
  | "notebook"; // notebookStyle, lineColor

export interface PageSpec {
  pageType: string;
  section: string;
  /** printed: the title prints on the page. sidebar: the title only names the page in the outline. book: the cover prints the book title instead. */
  title: "printed" | "sidebar" | "book";
  titleLabel: string;
  subtitle: boolean;
  body: boolean;
  bodyLabel: string;
  bodyHint: string;
  /** Character quote text */
  quote: boolean;
  /** "Show Character Quote Box" checkbox (false = the quote always prints when filled) */
  quoteToggle: boolean;
  includeInToc: boolean;
  /** Chapter layout select */
  layout: boolean;
  /** "Show empty accent placeholders in preview" (only where accent slots exist) */
  accentPlaceholders: boolean;
  /** The page's own image slots (sub-page slots are listed by getSubPageSlots). */
  slots: SlotSpec[];
  extras: ExtraEditor[];
  /** Extra printed sheets this page type can add. */
  subPages: SubPageView[];
}

export const PAGE_LAYOUTS = [
  { id: "spread_text_left", label: "2-Page Spread (Text Left / Image Right)" },
  { id: "spread_image_left", label: "2-Page Spread (Image Left / Text Right)" },
  { id: "coloring_spread", label: "Classic Coloring Spread (Entry + Quote + Line Art)" },
  { id: "single_image", label: "Single Page — Full Illustration" },
  { id: "single_text", label: "Single Page — Text Only" },
] as const;
export const PAGE_LAYOUT_IDS: string[] = PAGE_LAYOUTS.map((l) => l.id);

export const PAGE_SECTIONS = [
  { id: "front_matter", label: "Front Matter" },
  { id: "chapter", label: "Chapters / Topics" },
  { id: "activity", label: "Activities & Games" },
  { id: "back_matter", label: "Back Matter" },
] as const;

export const PAGE_TYPES_BY_SECTION: Record<string, { id: string; label: string }[]> = {
  front_matter: [
    { id: "cover", label: "Cover Page" },
    { id: "plain", label: "Page (title, pictures + text, e.g. copyright)" },
    { id: "welcome", label: "Welcome Page" },
    { id: "how_to", label: "How To Use & Glossary" },
    { id: "toc", label: "Table of Contents (Auto)" },
    { id: "epigraph", label: "Epigraph / Dedication" },
  ],
  chapter: [{ id: "chapter", label: "Chapter / Topic Spread" }],
  activity: [
    { id: "crossword", label: "Crossword Puzzle Suite" },
    { id: "word_scramble", label: "Word Scramble Suite" },
    { id: "word_search", label: "Word Search Suite" },
    { id: "maze", label: "Maze Suite" },
    { id: "quiz", label: "Quiz Suite" },
    { id: "draw_by_grid", label: "Draw by Grid Suite" },
    { id: "dots_and_boxes", label: "Dots & Boxes Suite" },
    { id: "notebook", label: "Notebook Pages (Lined / Graph / Blank)" },
  ],
  back_matter: [
    { id: "plain", label: "Page (title, pictures + text)" },
    { id: "congratulations", label: "Congratulations" },
    { id: "acknowledgments", label: "Acknowledgments" },
    { id: "wish_you_were_here", label: "Wish You Were Here" },
    { id: "about", label: "About the Author / Character" },
    { id: "fun_facts", label: "Fun Facts" },
    { id: "other_books", label: "Other Books" },
    { id: "solutions_divider", label: "Solutions Divider (grouped solutions follow it)" },
  ],
};

/** Page types that no longer exist, and what they became. */
export const RETIRED_PAGE_TYPES: Record<string, string> = { copyright: "plain" };
export const RETIRED_PAGE_TYPE_IDS = Object.keys(RETIRED_PAGE_TYPES);

export function normalizePageType(pageType: string): string {
  return RETIRED_PAGE_TYPES[pageType] ?? pageType;
}

/**
 * Turns a page of a retired type into its replacement, keeping its text size:
 * an old Copyright Page printed its text at 8.5pt, so the new Page keeps that size.
 * Returns null when the page is not of a retired type.
 */
export function migrateRetiredPage(page: { pageType: string; dataJson: string | null }): { pageType: string; dataJson: string | null } | null {
  if (!(page.pageType in RETIRED_PAGE_TYPES)) return null;
  let data: Record<string, unknown> = {};
  try {
    const parsed: unknown = page.dataJson ? JSON.parse(page.dataJson) : {};
    data = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    data = {};
  }
  if (page.pageType === "copyright") {
    // The old Copyright Page printed small text; the Page keeps that size (a normal per-page font setting).
    if (typeof data.bodySizePt !== "number") data.bodySizePt = 8.5;
  }
  return { pageType: normalizePageType(page.pageType), dataJson: JSON.stringify(data) };
}

/** Is this page type offered in this section? (Retired names count as their replacement.) */
export function isValidPageType(section: string, pageType: string): boolean {
  const t = normalizePageType(pageType);
  return (PAGE_TYPES_BY_SECTION[section] ?? []).some((x) => x.id === t);
}

/** Puzzle suites whose pages print the character quote (and its character art). */
export const QUOTE_PUZZLE_TYPES = ["crossword", "word_search", "word_scramble", "maze", "quiz"];
/** Puzzle suites that have answers (and so a Solution page). */
export const SOLUTION_PUZZLE_TYPES = QUOTE_PUZZLE_TYPES;

const slot = (id: string, label: string, hint: string): SlotSpec => ({ id, label, hint });
const ACCENTS = (where: string) => [
  slot("chibiLeft", "Left Accent", `Small art left of ${where}`),
  slot("chibiRight", "Right Accent", `Small art right of ${where}`),
];

const SUBPAGE_SLOTS: Record<SubPageView, SlotSpec[]> = {
  instruction: [
    slot("instructionLeft", "Instruction Left Accent", "Left of the Instruction page title"),
    slot("instructionRight", "Instruction Right Accent", "Right of the Instruction page title"),
    slot("instructionCharacter", "Instruction Character Art", "Under the Instruction page quote (prints when the quote has text)"),
  ],
  solution: [
    slot("solutionLeft", "Solution Left Accent", "Left of the Solution page title"),
    slot("solutionRight", "Solution Right Accent", "Right of the Solution page title"),
    slot("solutionArt", "Solution Art", "Picture under the Solution page title"),
  ],
  award: [slot("award", "Award Badge", "Trophy or badge art in the middle of the certificate")],
  grid_draw: [
    slot("yourTurnLeft", "Your Turn Left Accent", "Left of the 'Your Turn' (blank grid) page title"),
    slot("yourTurnRight", "Your Turn Right Accent", "Right of the 'Your Turn' (blank grid) page title"),
  ],
};

export function getSubPageSlots(view: SubPageView): SlotSpec[] {
  return SUBPAGE_SLOTS[view];
}

const BASE: Omit<PageSpec, "pageType" | "section"> = {
  title: "printed",
  titleLabel: "Page Title",
  subtitle: false,
  body: false,
  bodyLabel: "Body Text",
  bodyHint: "Blank lines and spaces are kept as typed (each extra blank line adds a line of space). Wrap text in **double asterisks** to make it bold.",
  quote: false,
  quoteToggle: false,
  includeInToc: false,
  layout: false,
  accentPlaceholders: false,
  slots: [],
  extras: [],
  subPages: [],
};

const QUOTE_CHARACTER = slot("character", "Character / Quote Art", "Beside (boxed) or under (borderless) the character quote; prints when the quote box is on and has text");

/**
 * The spec for one page. `layout` only matters for chapters (each layout prints different parts).
 * Unknown page types get an empty spec: nothing extra is offered for them.
 */
export function getPageSpec(pageTypeIn: string, section: string, layout?: string | null): PageSpec {
  const pageType = normalizePageType(pageTypeIn);
  const s = (o: Partial<PageSpec>): PageSpec => ({ ...BASE, pageType, section, ...o });

  if (pageType === "cover") {
    return s({
      title: "book",
      titleLabel: "Page Name (sidebar only — the cover prints the book title)",
      accentPlaceholders: true,
      slots: [
        slot("main", "Cover Art", "The big picture in the middle of the cover (also the front of the KDP cover)"),
        ...ACCENTS("the book title"),
        slot("decor1", "Decor 1", "Left of the cover art, top"),
        slot("decor2", "Decor 2", "Right of the cover art, top"),
        slot("decor3", "Decor 3", "Left of the cover art, bottom"),
        slot("decor4", "Decor 4", "Right of the cover art, bottom"),
        slot("character", "Back Cover Art (KDP cover)", "Small picture on the back of the KDP full-wrap cover"),
      ],
      extras: ["coverKdp"],
    });
  }

  if (pageType === "toc") {
    return s({
      accentPlaceholders: true,
      slots: [...ACCENTS("the page title"), slot("footer", "Footer Icon", "Small picture centred under the list")],
    });
  }

  if (pageType === "epigraph") {
    return s({
      title: "sidebar",
      titleLabel: "Page Name (sidebar only — not printed)",
      quote: true,
      extras: ["epigraph"],
      slots: [
        slot("main", "Epigraph Picture", "Picture under the quote and dedication"),
        slot("character", "Character Art", "Character under the epigraph picture"),
      ],
    });
  }

  if (pageType === "wish_you_were_here") {
    return s({
      quote: true,
      slots: [
        slot("main", "Group Scene", "The big framed picture"),
        slot("decor1", "Stamp 1", "Bottom row, first stamp"),
        slot("decor2", "Stamp 2", "Bottom row, second stamp"),
        slot("decor3", "Stamp 3", "Bottom row, third stamp"),
        slot("decor4", "Stamp 4", "Bottom row, fourth stamp"),
        slot("character", "Character", "Bottom right corner"),
      ],
    });
  }

  if (section === "chapter") {
    const l = layout || "spread_text_left";
    const imageOnly = l === "single_image";
    const textOnly = l === "single_text";
    return s({
      subtitle: !imageOnly,
      body: !imageOnly,
      quote: !imageOnly,
      quoteToggle: !imageOnly,
      includeInToc: true,
      layout: true,
      accentPlaceholders: true,
      slots: [
        ...(textOnly ? [] : [slot("main", "Main Illustration", "The framed picture on the illustration page")]),
        ...ACCENTS(textOnly ? "the page title" : "the illustration page title"),
        ...(imageOnly ? [] : [QUOTE_CHARACTER]),
      ],
    });
  }

  if (section === "activity") {
    const quote = QUOTE_PUZZLE_TYPES.includes(pageType);
    const intro = ["crossword", "word_search", "word_scramble", "maze"].includes(pageType);
    const extras: Record<string, ExtraEditor[]> = {
      crossword: ["crossword"],
      word_search: ["wordSearch"],
      word_scramble: ["wordScramble"],
      maze: ["maze"],
      quiz: ["quiz"],
      draw_by_grid: ["drawByGrid"],
      dots_and_boxes: ["dotsAndBoxes"],
      notebook: ["notebook"],
    };
    const subPages: SubPageView[] = ["instruction"];
    if (SOLUTION_PUZZLE_TYPES.includes(pageType)) subPages.push("solution");
    if (pageType === "draw_by_grid") subPages.push("grid_draw");
    subPages.push("award");
    return s({
      body: intro || pageType === "draw_by_grid" || pageType === "dots_and_boxes",
      bodyLabel: intro ? "Intro Text" : pageType === "draw_by_grid" ? "Reference Page Text" : "Intro Text",
      bodyHint: intro || pageType === "draw_by_grid"
        ? "One line under the title. Blank = the standard instructions."
        : "Optional line under the title.",
      quote,
      quoteToggle: quote,
      includeInToc: true,
      accentPlaceholders: true,
      slots: [
        ...(pageType === "draw_by_grid" ? [slot("main", "Reference Picture", "The picture under the reference grid")] : []),
        ...ACCENTS("the page title"),
        ...(quote ? [QUOTE_CHARACTER] : []),
      ],
      extras: extras[pageType] ?? [],
      subPages,
    });
  }

  // Standard front / back matter pages
  if (section === "front_matter" || section === "back_matter") {
    const known = (PAGE_TYPES_BY_SECTION[section] ?? []).some((t) => t.id === pageType);
    if (!known) return s({});
    const welcome = pageType === "welcome";
    const howTo = pageType === "how_to";
    const extras: ExtraEditor[] = welcome
      ? ["signOff"]
      : howTo
        ? ["glossary"]
        : pageType === "fun_facts"
          ? ["facts", "closing"]
          : pageType === "other_books"
            ? ["books"]
            : [];
    return s({
      subtitle: true,
      body: true,
      quote: true,
      quoteToggle: true,
      includeInToc: section === "back_matter",
      accentPlaceholders: !welcome,
      slots: [
        slot("main", "Illustration", "Picture under the title, above the text"),
        ...(welcome
          ? [
              slot("chibiLeft", "Sign-off Left Art", "Left of the sign-off line at the bottom"),
              slot("chibiRight", "Sign-off Right Art", "Right of the sign-off line at the bottom"),
            ]
          : howTo
            ? [
                slot("chibiLeft", "Left Accent", "Left of the Glossary heading (left of the page title when there is no glossary)"),
                slot("chibiRight", "Right Accent", "Right of the Glossary heading (right of the page title when there is no glossary)"),
              ]
            : ACCENTS("the page title")),
        ...(welcome || howTo
          ? []
          : [
              pageType === "fun_facts"
                ? slot("character", "Character Art", "Under the closing note (or with the character quote when there is no closing note)")
                : QUOTE_CHARACTER,
            ]),
      ],
      extras,
    });
  }

  return s({});
}

/** Every slot a page can print: its own, plus those of the extra sheets its type can add. */
export function getAllowedSlots(pageType: string, section: string, layout?: string | null): SlotSpec[] {
  const spec = getPageSpec(pageType, section, layout);
  return [...spec.slots, ...spec.subPages.flatMap((v) => SUBPAGE_SLOTS[v])];
}

/** Why an image cannot go in this slot of this page (null = it prints there). */
export function slotProblem(page: { pageType: string; section: string; layout?: string | null }, slotId: string): string | null {
  const allowed = getAllowedSlots(page.pageType, page.section, page.layout);
  if (allowed.some((s) => s.id === slotId)) return null;
  const list = allowed.map((s) => s.id).join(", ") || "none";
  const where = page.section === "chapter" && page.layout ? `${page.pageType} page (${page.layout} layout)` : `${normalizePageType(page.pageType)} page`;
  return `Slot "${slotId}" does not print on a ${where}. Slots that print here: ${list}.`;
}

/** The extra content blocks of a standard front/back matter page, only for the page type that offers each one. */
export function genericBlocks(pageType: string, data: Record<string, unknown>) {
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);
  const howTo = pageType === "how_to";
  const funFacts = pageType === "fun_facts";
  const otherBooksPage = pageType === "other_books";
  return {
    glossary: howTo && Array.isArray(data.glossary) ? (data.glossary as { term: string; definition: string }[]) : [],
    signOff: pageType === "welcome" ? str(data.signOff) : null,
    facts: funFacts && Array.isArray(data.facts)
      ? (data.facts as { heading?: string; body?: string; title?: string; text?: string }[]).map((f) => ({ heading: f.heading ?? f.title ?? "", body: f.body ?? f.text ?? "" }))
      : [],
    otherBooks: otherBooksPage && Array.isArray(data.books) ? (data.books as { title: string; description: string }[]) : [],
    closingHeading: funFacts ? str(data.closingHeading) : null,
    closingBody: funFacts ? str(data.closingBody) : null,
    websiteNote: otherBooksPage ? str(data.websiteNote) : null,
  };
}

/**
 * The slots whose images actually print for this page right now: its own slots, plus the slots of
 * the extra sheets that are switched on (Instruction / Solution / Award / Your Turn).
 */
export function getPrintingSlotIds(
  page: { pageType: string; section: string; layout?: string | null },
  data: Record<string, unknown>,
  solutionPlacement?: string
): Set<string> {
  const spec = getPageSpec(page.pageType, page.section, page.layout);
  const on: Record<SubPageView, boolean> = {
    instruction: data.includeInstruction === true,
    solution: data.includeSolution !== false && solutionPlacement !== "hidden",
    award: data.includeAward === true,
    grid_draw: true,
  };
  const ids = new Set([...spec.slots, ...spec.subPages.filter((v) => on[v]).flatMap((v) => SUBPAGE_SLOTS[v])].map((x) => x.id));
  if (ids.has("main")) ids.add("cover"); // old books: an image in "cover" prints as the main picture when there is no "main"
  return ids;
}
