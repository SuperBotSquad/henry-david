/**
 * KDP pre-flight for a book's print interior (black & white, no bleed).
 * Rules: kdp.amazon.com/help - trim/margins (GVBQ3CMEQW3W2VL6), submission (G201857950), images (G202169030).
 */
import sharp from "sharp";
import { getBookSizeSpec, getPrintingSlotIds, IMAGE_SLOTS, normalizePageType, parseBookFonts } from "@/lib/constants";
import { renderBookPrintHtml, type PrintBookRecord, type PrintPageRecord } from "./printHtml";
import { readStorageFile } from "./storage";

export type CheckLevel = "error" | "warning" | "ok";
export interface PreflightCheck {
  id: string;
  level: CheckLevel;
  title: string;
  message: string;
  items?: string[];
}

export interface PreflightImage {
  pageId: string;
  pageTitle: string;
  slot: string;
  assetId: string;
  assetName: string;
  widthPx: number | null;
  heightPx: number | null;
  /** Printed length (inches) of the image's long edge. */
  printInches: number;
  /** Pixels needed on the long edge for the target DPI. */
  neededPx: number;
  dpi: number | null;
  colour: boolean;
  greyBackground: boolean;
}

export interface PreflightResult {
  ok: boolean;
  trim: string;
  pageCount: number;
  checks: PreflightCheck[];
  images: PreflightImage[];
  counts: { errors: number; warnings: number };
}

export interface PreflightAsset {
  id: string;
  name: string;
  fileUrl: string;
  filePath: string;
  width: number | null;
  height: number | null;
  mediaType?: string;
}
export interface PreflightPage extends Omit<PrintPageRecord, "takes"> {
  status: string;
  takes: { id: string; slot: string; isActive: boolean; asset: PreflightAsset }[];
}
export interface PreflightBook extends Omit<PrintBookRecord, "pages"> {
  pages: PreflightPage[];
}

export const KDP_TARGET_DPI = 300;
export const KDP_LOW_DPI = 200;

/** KDP minimum inside (gutter) margin for a page count. */
export function kdpMinGutter(pages: number): number {
  if (pages <= 150) return 0.375;
  if (pages <= 300) return 0.5;
  if (pages <= 500) return 0.625;
  if (pages <= 700) return 0.75;
  return 0.875;
}

/**
 * The box (inches) a slot's image prints in, mirroring the CSS in printHtml.ts.
 * `box` is the area inside the margins. Images are scaled to fit ("contain"), see printedLongEdge().
 */
export function slotPrintBox(page: { pageType: string; section: string }, slot: string, box: { w: number; h: number }, compact: boolean): { w: number; h: number } {
  const sq = (n: number) => ({ w: n, h: n });
  switch (slot) {
    case "main":
    case "cover":
      if (page.pageType === "cover") return { w: box.w, h: 3.4 };
      if (page.pageType === "epigraph") return { w: box.w - 1, h: 1.8 };
      if (page.pageType === "draw_by_grid") return sq(Math.min(box.w - 0.3, 6.4));
      if (page.section === "chapter") return { w: box.w - 0.15, h: box.h - 0.9 }; // framed art under the title
      if (page.pageType === "wish_you_were_here") return { w: box.w - 0.15, h: box.h - 2.4 };
      return { w: box.w, h: compact ? 1.65 : 2.4 }; // inline art on front/back matter
    case "award":
      return { w: box.w * 0.85, h: compact ? 2.8 : 3.6 };
    case "solutionArt":
      return { w: box.w, h: compact ? 1.65 : 2.4 };
    case "character":
      if (page.pageType === "epigraph") return { w: box.w - 1, h: 1.8 };
      if (page.pageType === "wish_you_were_here") return { w: 1.4, h: 1.25 };
      return { w: compact ? 1.5 : 2.2, h: compact ? 1.05 : 1.7 };
    case "instructionCharacter":
      return { w: compact ? 1.5 : 2.2, h: compact ? 1.05 : 1.7 };
    case "decor1":
    case "decor2":
    case "decor3":
    case "decor4":
      return sq(1.65);
    case "footer":
      return { w: box.w, h: 1 };
    default:
      // chibiLeft/Right, instruction/solution/yourTurn accents: title-row icons
      return sq(compact ? 0.62 : 0.95);
  }
}

/** Printed size (inches) of the image's long edge when fitted into `frame`. */
export function printedLongEdge(frame: { w: number; h: number }, widthPx: number | null, heightPx: number | null): number {
  const w = widthPx || 1;
  const h = heightPx || 1;
  const scale = Math.min(frame.w / w, frame.h / h);
  return Math.max(w, h) * scale;
}

/** Colour + faint-grey-box detection on a small thumbnail. */
async function inspectImage(buf: Buffer): Promise<{ colour: boolean; greyBackground: boolean }> {
  const N = 96;
  const { data, info } = await sharp(buf).flatten({ background: { r: 255, g: 255, b: 255 } }).resize(N, N, { fit: "fill" }).removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  const ch = info.channels;
  let coloured = 0;
  let borderSum = 0;
  let borderN = 0;
  let borderPure = 0;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * ch;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (Math.max(r, g, b) - Math.min(r, g, b) > 40) coloured++;
      if (x < 3 || y < 3 || x >= N - 3 || y >= N - 3) {
        const v = (r + g + b) / 3;
        borderSum += v;
        borderN++;
        if (v >= 254.5) borderPure++;
      }
    }
  }
  const borderMean = borderSum / Math.max(1, borderN);
  return {
    colour: coloured > N * N * 0.005,
    // background is light but not paper white: prints as a faint grey rectangle
    greyBackground: borderMean > 228 && borderPure / Math.max(1, borderN) < 0.9,
  };
}

function activeTake(page: PreflightBook["pages"][number], slot: string) {
  return page.takes.find((t) => t.slot === slot && t.isActive) ?? page.takes.find((t) => t.slot === slot) ?? null;
}

// Whole field is junk ("test", "asdf"), or contains a classic placeholder marker.
const PLACEHOLDER = /^\s*(test|testing|test me( too)?|asdf\w*|xxx+|tbd|todo)\s*[.!]?\s*$|lorem ipsum|\[(insert|placeholder|todo)[^\]]*\]/i;

export async function runPreflight(book: PreflightBook, opts: { dpi?: number } = {}): Promise<PreflightResult> {
  const dpi = opts.dpi ?? KDP_TARGET_DPI;
  const size = getBookSizeSpec(book.bookSize);
  const compact = size.widthIn <= 6.5;
  const fonts = parseBookFonts(book.fontsJson);
  const html = renderBookPrintHtml(book);
  const pageCount = (html.match(/<section class="print-sheet /g) || []).length;
  const visible = book.pages.filter((p) => p.visible);
  const inside = book.alternatingGutters ? book.insideGutterIn : book.outsideMarginIn;
  const box = {
    w: size.widthIn - book.outsideMarginIn - inside,
    h: size.heightIn - book.topMarginIn - book.bottomMarginIn - 0.25,
  };
  const checks: PreflightCheck[] = [];

  // Page count
  if (pageCount < 24) checks.push({ id: "page_count", level: "error", title: "Page count", message: `${pageCount} pages: KDP paperbacks need at least 24.` });
  else if (pageCount % 2 === 1)
    checks.push({ id: "page_count", level: "warning", title: "Page count", message: `${pageCount} pages (odd). KDP adds a blank page at the end; add a Notes or closing page to choose what goes there.` });
  else checks.push({ id: "page_count", level: "ok", title: "Page count", message: `${pageCount} pages.` });

  // Margins (no bleed)
  const minGutter = kdpMinGutter(pageCount);
  const marginIssues: string[] = [];
  if (inside < minGutter) marginIssues.push(`Inside/gutter ${inside}in is under KDP's ${minGutter}in for ${pageCount} pages.`);
  for (const [name, v] of [["Outside", book.outsideMarginIn], ["Top", book.topMarginIn], ["Bottom", book.bottomMarginIn]] as const) {
    if (v < 0.25) marginIssues.push(`${name} ${v}in is under KDP's 0.25in minimum.`);
  }
  checks.push(
    marginIssues.length
      ? { id: "margins", level: "error", title: "Margins", message: "Text or art would be too close to the trim.", items: marginIssues }
      : { id: "margins", level: "ok", title: "Margins", message: `Inside ${inside}in (KDP min ${minGutter}in), outside ${book.outsideMarginIn}in, top ${book.topMarginIn}in, bottom ${book.bottomMarginIn}in.` }
  );

  // Images: only those that print. Images left in a slot the page does not print are listed separately.
  const images: PreflightImage[] = [];
  const notPrinted: string[] = [];
  const inspected = new Map<string, { colour: boolean; greyBackground: boolean }>();
  for (const page of visible) {
    let data: Record<string, unknown> = {};
    try {
      data = page.dataJson ? (JSON.parse(page.dataJson) as Record<string, unknown>) : {};
    } catch {
      data = {};
    }
    const printing = getPrintingSlotIds(page, data, fonts.solutionPlacement);
    const slots = [...new Set(page.takes.map((t) => t.slot))];
    for (const slot of slots) {
      if (!printing.has(slot)) {
        notPrinted.push(`${page.title} / ${IMAGE_SLOTS.find((x) => x.id === slot)?.label ?? slot}`);
        continue;
      }
      const take = activeTake(page, slot);
      if (!take || take.asset.mediaType === "font") continue;
      const a = take.asset;
      if (!inspected.has(a.id)) {
        const buf = readStorageFile(a.filePath);
        inspected.set(a.id, buf ? await inspectImage(buf).catch(() => ({ colour: false, greyBackground: false })) : { colour: false, greyBackground: false });
      }
      const inches = printedLongEdge(slotPrintBox(page, slot, box, compact), a.width, a.height);
      const longPx = Math.max(a.width ?? 0, a.height ?? 0) || null;
      images.push({
        pageId: page.id,
        pageTitle: page.title,
        slot,
        assetId: a.id,
        assetName: a.name,
        widthPx: a.width,
        heightPx: a.height,
        printInches: Math.round(inches * 100) / 100,
        neededPx: Math.ceil(inches * dpi),
        dpi: longPx ? Math.round(longPx / inches) : null,
        ...inspected.get(a.id)!,
      });
    }
  }
  const low = images.filter((i) => i.dpi !== null && i.dpi < KDP_LOW_DPI);
  const soft = images.filter((i) => i.dpi !== null && i.dpi >= KDP_LOW_DPI && i.dpi < dpi);
  const line = (i: PreflightImage) => `${i.pageTitle} / ${i.slot}: ${i.dpi} DPI (${i.widthPx}x${i.heightPx}px over ${i.printInches}in; needs ${i.neededPx}px)`;
  if (low.length) checks.push({ id: "image_dpi", level: "error", title: "Image resolution", message: `${low.length} image(s) under ${KDP_LOW_DPI} DPI (KDP: low resolution, prints blurry). Use Print Prep or a ComfyUI upscale.`, items: low.map(line) });
  if (soft.length) checks.push({ id: "image_dpi_soft", level: "warning", title: "Image resolution", message: `${soft.length} image(s) under ${dpi} DPI.`, items: soft.map(line) });
  if (!low.length && !soft.length) checks.push({ id: "image_dpi", level: "ok", title: "Image resolution", message: images.length ? `All ${images.length} images at ${dpi}+ DPI.` : "No images." });

  const colour = images.filter((i) => i.colour);
  checks.push(
    colour.length
      ? { id: "image_colour", level: "warning", title: "Colour images", message: `${colour.length} image(s) in colour. This is a black & white interior: KDP prints them in grey, which can turn light colours into faint, muddy tones.`, items: colour.map((i) => `${i.pageTitle} / ${i.slot}`) }
      : { id: "image_colour", level: "ok", title: "Colour images", message: "No colour images." }
  );
  const grey = images.filter((i) => i.greyBackground && !i.colour);
  if (grey.length) checks.push({ id: "image_grey_box", level: "warning", title: "Faint grey boxes", message: `${grey.length} image(s) sit on an off-white background that prints as a faint grey rectangle. Print Prep (whiten) fixes this.`, items: grey.map((i) => `${i.pageTitle} / ${i.slot}`) });

  if (notPrinted.length)
    checks.push({
      id: "image_not_printed",
      level: "warning",
      title: "Images that will not print",
      message: `${notPrinted.length} image(s) sit in a slot their page does not print (left over from another page type or layout, or on an extra page that is switched off). Remove them in Image Takes, or switch the page or extra page back on.`,
      items: notPrinted,
    });

  // List content kept on a page type that does not print it (e.g. a glossary set through the API on a Welcome page).
  const LIST_HOME: Record<string, string> = { glossary: "how_to", signOff: "welcome", facts: "fun_facts", closingHeading: "fun_facts", closingBody: "fun_facts", books: "other_books", websiteNote: "other_books" };
  const contentNotPrinted: string[] = [];
  for (const page of visible) {
    if (page.section !== "front_matter" && page.section !== "back_matter") continue;
    let data: Record<string, unknown> = {};
    try {
      const parsed: unknown = page.dataJson ? JSON.parse(page.dataJson) : {};
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) data = parsed as Record<string, unknown>;
    } catch {
      data = {};
    }
    const type = normalizePageType(page.pageType);
    for (const [key, home] of Object.entries(LIST_HOME)) {
      const v = data[key];
      const filled = Array.isArray(v) ? v.length > 0 : typeof v === "string" && v.trim() !== "";
      if (filled && type !== home) contentNotPrinted.push(`${page.title} / ${key} (prints only on ${home} pages)`);
    }
  }
  if (contentNotPrinted.length)
    checks.push({
      id: "content_not_printed",
      level: "warning",
      title: "Content that will not print",
      message: `${contentNotPrinted.length} setting(s) hold content their page type does not print. Change the page type, or move the content.`,
      items: contentNotPrinted,
    });

  // Puzzle answers facing their puzzles
  const placement = fonts.solutionPlacement || "after_each";
  const hasSolutions = visible.some((p) => p.section === "activity" && ["crossword", "word_search", "word_scramble", "maze", "quiz"].includes(p.pageType));
  if (hasSolutions && placement !== "grouped_at_back" && placement !== "hidden")
    checks.push({ id: "solutions", level: "warning", title: "Puzzle answers", message: "Answers print next to their puzzles, often on the facing page. Set Solution Placement to 'Grouped at back' so readers can't see them while solving." });

  // Placeholder / test text
  const placeholders = visible.flatMap((p) =>
    (["title", "subTitle", "bodyText", "characterQuote"] as const).filter((k) => p[k] && PLACEHOLDER.test(p[k]!)).map((k) => `${p.title}: ${k} = "${String(p[k]).slice(0, 40)}"`)
  );
  if (placeholders.length) checks.push({ id: "placeholder", level: "warning", title: "Placeholder text", message: "Text that looks unfinished (KDP rejects placeholder text).", items: placeholders });

  // Approval
  const notApproved = visible.filter((p) => p.status !== "approved");
  checks.push(
    notApproved.length
      ? { id: "approval", level: "warning", title: "Approval", message: `${notApproved.length} of ${visible.length} pages are not approved yet.` }
      : { id: "approval", level: "ok", title: "Approval", message: "Every page is approved." }
  );

  const errors = checks.filter((c) => c.level === "error").length;
  const warnings = checks.filter((c) => c.level === "warning").length;
  return { ok: errors === 0, trim: size.label, pageCount, checks, images, counts: { errors, warnings } };
}
