import { buildGoogleFontsHref, buildLocalFontFaceCss, genericBlocks, getBookSizeSpec, getPageSpec, normalizePageType, parseBookFonts, solutionSuffix, textOr, type FontStyleConfig } from "@/lib/constants";
import { splitBodyBlocks, splitInline } from "@/lib/bodyText";
import type { CrosswordGenerated, MazeGenerated, WordScrambleItem, WordSearchGenerated } from "./puzzles";
import { crosswordSvg, DEFAULT_PUZZLE_INSTRUCTIONS, mazeSvg, notebookLineColor, smartQuotes, solutionReserveIn, wordSearchSvg } from "@/lib/printArt";

export interface PrintPageTake {
  id: string;
  slot: string;
  isActive: boolean;
  asset: {
    id: string;
    name: string;
    fileUrl: string;
    width?: number | null;
    height?: number | null;
  };
}

export interface PrintPageRecord {
  id: string;
  section: string;
  pageType: string;
  order: number;
  title: string;
  subTitle: string | null;
  bodyText: string | null;
  characterQuote: string | null;
  layout: string;
  showQuote: boolean;
  showChibis: boolean;
  includeInToc: boolean;
  visible: boolean;
  dataJson: string | null;
  takes: PrintPageTake[];
}

export interface PrintBookRecord {
  id: string;
  title: string;
  subTitle: string | null;
  theme: string | null;
  bookSize: string;
  bylineLabel: string;
  bylines: string | null;
  publisher: string | null;
  copyright: string | null;
  insideGutterIn: number;
  outsideMarginIn: number;
  topMarginIn: number;
  bottomMarginIn: number;
  alternatingGutters: boolean;
  showPageNumbers: boolean;
  includeToc: boolean;
  fontsJson: string | null;
  pages: PrintPageRecord[];
}

export function esc(str: string | null | undefined): string {
  if (!str) return "";
  return smartQuotes(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function getActiveImageUrl(page: PrintPageRecord, slot: string): string | null {
  const active = page.takes.find((t) => t.slot === slot && t.isActive);
  if (active) return active.asset.fileUrl;
  const fallback = page.takes.find((t) => t.slot === slot);
  return fallback ? fallback.asset.fileUrl : null;
}

function parseData(raw: string | null): Record<string, unknown> {
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function fontRule(cfg: FontStyleConfig): string {
  const stroke = cfg.strokeWidthPx ?? 0;
  return [
    `font-family: "${cfg.family}", sans-serif`,
    `font-size: ${cfg.sizePt}pt`,
    `font-weight: ${cfg.weight}`,
    `color: ${cfg.hollowFill ? "#ffffff" : "#000000"}`,
    stroke > 0 ? `-webkit-text-stroke: ${stroke}px ${cfg.strokeColor || "#000000"}` : "",
  ]
    .filter(Boolean)
    .join("; ");
}

/** Room for puzzle art on a page (inches). */
interface ContentBox {
  w: number;
  h: number;
  gridFont: string;
  labelFont: string;
}

function renderCrosswordHtml(cw: CrosswordGenerated, showAnswers: boolean, box: ContentBox, labels = { across: "ACROSS", down: "DOWN" }, cluePt: unknown = null, reserveIn = 0): string {
  // Big enough to write in: up to 0.45in squares, limited by the page width and half the page height
  // (less whatever a Solution sheet puts above the grid).
  const cellIn = Math.min(0.45, box.w / Math.max(1, cw.width), Math.max(1.5, box.h * (showAnswers ? 0.7 : 0.5) - reserveIn) / Math.max(1, cw.height));

  const across = cw.clues
    .filter((c) => c.direction === "across")
    .map((c) => `<li><strong>${c.number}.</strong> ${esc(c.clue)}</li>`)
    .join("");
  const down = cw.clues
    .filter((c) => c.direction === "down")
    .map((c) => `<li><strong>${c.number}.</strong> ${esc(c.clue)}</li>`)
    .join("");

  return `
    <div class="pz-grid">${crosswordSvg(cw, showAnswers, { width: `${(cw.width * cellIn).toFixed(2)}in`, font: box.gridFont })}</div>
    ${showAnswers
      ? ""
      : `<div class="cw-clues"${ptStyle(cluePt)}>
             <div><h4>${esc(labels.across)}</h4><ul>${across}</ul></div>
             <div><h4>${esc(labels.down)}</h4><ul>${down}</ul></div>
           </div>`
    }
  `;
}

function renderWordSearchHtml(ws: WordSearchGenerated, showAnswers: boolean, box: ContentBox, bankPt: unknown = null, reserveIn = 0): string {
  const n = Math.max(1, ws.size || ws.grid.length);
  const cellIn = Math.min(0.42, box.w / n, Math.max(1.5, box.h * 0.62 - reserveIn) / n);
  const wordBank = ws.words.map((w) => `<span>${esc(w.word)}</span>`).join("");
  return `
    <div class="pz-grid">${wordSearchSvg(ws, showAnswers, { width: `${(n * cellIn + 0.06).toFixed(2)}in`, font: box.gridFont })}</div>
    ${showAnswers ? "" : `<div class="ws-bank"${ptStyle(bankPt)}>${wordBank}</div>`}
  `;
}

/** Line spacing of lined and graph notebook paper, in inches. */
export const NOTEBOOK_STEP_IN = { lined: 0.32, graph: 0.25 } as const;

/**
 * A notebook page's writing area: lined or graph paper drawn as real lines (CSS gradients can drop
 * lines in PDF output). The box is cut to a whole number of rows (and, for graph paper, columns), so the
 * last row is never a sliver.
 */
function renderNotebookArea(style: string, color: string, box: { w: number; h: number }): string {
  const ruled = style === "lined" || style === "graph";
  const step = style === "graph" ? NOTEBOOK_STEP_IN.graph : NOTEBOOK_STEP_IN.lined;
  const snap = ruled ? `height:round(down, 100%, ${step}in);${style === "graph" ? `width:round(down, 100%, ${step}in);` : ""}` : "";
  return `<div class="notebook-slot"><div class="notebook-area" style="${snap}border-color:${color};">${renderNotebookLines(style, color, box)}</div></div>`;
}

function renderNotebookLines(style: string, color: string, box: { w: number; h: number }): string {
  const stroke = `0.75pt solid ${color}`;
  const out: string[] = [];
  if (style === "lined" || style === "graph") {
    const step = style === "graph" ? NOTEBOOK_STEP_IN.graph : NOTEBOOK_STEP_IN.lined;
    for (let y = step; y < box.h; y += step) out.push(`<div class="nb-h" style="top:${y.toFixed(3)}in;border-top:${stroke};"></div>`);
    if (style === "graph") {
      for (let x = step; x < box.w; x += step) out.push(`<div class="nb-v" style="left:${x.toFixed(3)}in;border-left:${stroke};"></div>`);
    }
  }
  return out.join("");
}

function renderDotsAndBoxesSvg(rows = 7, cols = 7): string {
  const step = 36;
  const pad = 24;
  const w = (cols - 1) * step + pad * 2;
  const h = (rows - 1) * step + pad * 2;
  const dots: string[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      dots.push(`<circle cx="${pad + c * step}" cy="${pad + r * step}" r="4" fill="#000000" />`);
    }
  }
  return `<svg viewBox="0 0 ${w} ${h}" style="width:100%;max-width:5.8in;display:block;margin:16px auto;">${dots.join("")}</svg>`;
}

function renderBodyLine(rawLine: string): string {
  const line = rawLine.replace(/\[\s\]/g, "☐");
  const trimmed = line.trim();
  if (/^_{3,}$/.test(trimmed)) {
    return `<div class="form-rule-line"></div>`;
  }
  if (/_{3,}/.test(line)) {
    const parts = line.split(/(_{3,})/);
    const inner = parts
      .map((part) => {
        if (/^_{3,}$/.test(part)) return `<span class="form-fill"></span>`;
        const clean = part.trim();
        return clean ? `<span class="form-label">${esc(clean)}</span>` : "";
      })
      .filter(Boolean)
      .join("");
    return `<div class="form-row">${inner}</div>`;
  }
  // A checkbox item hangs its wrapped lines under the text, not under the box.
  if (trimmed.startsWith("☐")) return `<div class="body-line cb-line">${esc(trimmed)}</div>`;
  return `<div class="body-line">${esc(line)}</div>`;
}

/** Checkboxes ("[ ]" or "☐") print as drawn boxes, not a glyph that needs a system fallback font. */
const drawCheckboxes = (html: string) => html.replace(/\u2610/g, '<span class="cb"></span>');

export function renderBodyParagraphs(text: string | null): string {
  if (!text) return "";
  return drawCheckboxes(splitBodyBlocks(text)
    .map((b) => {
      if (b.kind === "gap") return `<div class="body-gap"></div>`;
      const hasForm = b.lines.some((l) => /_{3,}/.test(l) || /\[\s\]/.test(l));
      if (hasForm) {
        return `<div class="form-block">${b.lines.map(renderBodyLine).join("")}</div>`;
      }
      const inner = splitInline(b.lines.join("\n"))
        .map((r) => (r.bold ? `<strong>${esc(r.text)}</strong>` : esc(r.text)))
        .join("")
        .replace(/\n/g, "<br/>");
      return `<p>${inner}</p>`;
    })
    .join(""));
}

function parsePositivePt(val: unknown): number | null {
  const n = Number(val);
  return Number.isFinite(n) && n >= 6 && n <= 120 ? n : null;
}

/** ` style="font-size:Npt;"` when `v` is a valid per-page font-size override, else "". */
function ptStyle(v: unknown, extra = ""): string {
  const n = parsePositivePt(v);
  return n || extra ? ` style="${n ? `font-size:${n}pt;` : ""}${extra}"` : "";
}

function renderTitleHeaderHtml(
  title: string,
  page: PrintPageRecord,
  headingClass: string,
  withDivider: boolean,
  slots: { left: string; right: string } = { left: "chibiLeft", right: "chibiRight" },
  sizeKey = "titleSizePt"
): string {
  const left = getActiveImageUrl(page, slots.left);
  const right = getActiveImageUrl(page, slots.right);
  const data = parseData(page.dataJson);
  const titlePt = parsePositivePt(data[sizeKey]);
  const sizeAttr = titlePt ? ` style="font-size:${titlePt}pt;"` : "";
  const divClass = withDivider ? "has-divider" : "";
  // Keep " — Solution" / " — Your Turn!" with the word before the dash when a long title wraps.
  const titleHtml = esc(title).replace(/ \u2014 /g, "\u00a0\u2014 ");
  if (!left && !right) {
    return `<h2 class="${headingClass} ${divClass}"${sizeAttr}>${titleHtml}</h2>`;
  }
  return `
    <div class="title-row ${divClass}">
      <div class="title-chibi">${left ? `<img src="${esc(left)}" alt="" />` : ""}</div>
      <h2 class="${headingClass} title-row-text"${sizeAttr}>${titleHtml}</h2>
      <div class="title-chibi">${right ? `<img src="${esc(right)}" alt="" />` : ""}</div>
    </div>
  `;
}

function renderQuoteHtml(page: PrintPageRecord, quoteStyle: "borderless" | "boxed", includeCharacter = true): string {
  if (!page.showQuote || !page.characterQuote) return "";
  const charImg = includeCharacter ? getActiveImageUrl(page, "character") : null;
  const data = parseData(page.dataJson);
  const quotePt = parsePositivePt(data.quoteSizePt);
  const sizeAttr = quotePt ? ` style="font-size:${quotePt}pt;"` : "";
  if (quoteStyle === "borderless") {
    return `
      <div class="quote-borderless">
        <div class="quote-text"${sizeAttr}>${esc(page.characterQuote)}</div>
        ${charImg ? `<img class="quote-char-below" src="${esc(charImg)}" alt="" />` : ""}
      </div>
    `;
  }
  return `
    <blockquote class="quote-box"${sizeAttr}>
      ${charImg ? `<img class="quote-char" src="${esc(charImg)}" alt="" />` : ""}
      <span>${esc(page.characterQuote)}</span>
    </blockquote>
  `;
}

export function renderBookPrintHtml(book: PrintBookRecord): string {
  const size = getBookSizeSpec(book.bookSize);
  const isCompact = size.widthIn <= 6.5;
  const fonts = parseBookFonts(book.fontsJson);
  const googleHref = buildGoogleFontsHref(fonts);
  const localFontCss = buildLocalFontFaceCss(fonts);
  const solutionPlacement = fonts.solutionPlacement || "after_each";
  const bodyAlign = fonts.bodyAlignment === "center" ? "center" : "left";
  const quoteStyle = fonts.quoteStyle || "boxed";
  const showDivider = fonts.showTitleDivider !== false;
  const runningFooterText = fonts.runningFooterEnabled
    ? fonts.runningFooterText?.trim() || `${book.title} ${book.subTitle || ""}`.trim()
    : null;
  // Retired page types print as their replacement (an old "copyright" page prints as a plain page).
  const visiblePages = [...book.pages]
    .filter((p) => p.visible)
    .sort((a, b) => a.order - b.order)
    .map((p) => ({ ...p, pageType: normalizePageType(p.pageType) }));
  // Usable area inside the margins (the bottom keeps 0.25in extra for the page number / running footer).
  const box: ContentBox = {
    w: size.widthIn - book.outsideMarginIn - (book.alternatingGutters ? book.insideGutterIn : book.outsideMarginIn),
    h: size.heightIn - book.topMarginIn - book.bottomMarginIn - 0.25,
    gridFont: fonts.puzzleGrid.family,
    labelFont: fonts.body.family,
  };
  const intro = (page: PrintPageRecord, data: Record<string, unknown>) => {
    const text = page.bodyText?.trim() ? page.bodyText : DEFAULT_PUZZLE_INSTRUCTIONS[page.pageType];
    return text ? `<p class="activity-intro"${ptStyle(data.bodySizePt)}>${esc(text)}</p>` : "";
  };

  interface PhysicalSheet {
    pageId: string;
    title: string;
    includeInToc: boolean;
    suppressPageNum?: boolean;
    useRunningFooter?: boolean;
    /** Must be a left-hand (even) page so the next sheet faces it; a Notes page is inserted when needed. */
    startOnEven?: boolean;
    html: string;
  }

  const sheets: PhysicalSheet[] = [];
  const deferredSolutions: PhysicalSheet[] = [];
  const suiteDeferredSolutions: PhysicalSheet[] = [];
  let lastActivityType: string | null = null;

  const flushSuiteSolutions = () => {
    while (suiteDeferredSolutions.length > 0) {
      const s = suiteDeferredSolutions.shift();
      if (s) sheets.push(s);
    }
  };

  const pushSolution = (sheet: PhysicalSheet) => {
    if (solutionPlacement === "hidden") return;
    if (solutionPlacement === "grouped_at_back") {
      deferredSolutions.push(sheet);
    } else if (solutionPlacement === "grouped_by_suite") {
      suiteDeferredSolutions.push(sheet);
    } else {
      sheets.push(sheet);
    }
  };

  for (const page of visiblePages) {
    if (solutionPlacement === "grouped_by_suite") {
      const currType = page.section === "activity" ? page.pageType : null;
      if (lastActivityType && currType !== lastActivityType) {
        flushSuiteSolutions();
      }
      lastActivityType = currType;
    }
    const data = parseData(page.dataJson);
    const mainImg = getActiveImageUrl(page, "main") || getActiveImageUrl(page, "cover");
    const chibiLeft = getActiveImageUrl(page, "chibiLeft");
    const chibiRight = getActiveImageUrl(page, "chibiRight");
    const characterImg = getActiveImageUrl(page, "character");
    const decor1 = getActiveImageUrl(page, "decor1");
    const decor2 = getActiveImageUrl(page, "decor2");
    const decor3 = getActiveImageUrl(page, "decor3");
    const decor4 = getActiveImageUrl(page, "decor4");

    if (page.pageType === "cover") {
      const hasDecor = Boolean(decor1 || decor2 || decor3 || decor4);
      sheets.push({
        pageId: page.id,
        title: page.title,
        includeInToc: false,
        suppressPageNum: true,
        html: `
          <div class="cover-page">
            <div class="cover-top">
              ${renderTitleHeaderHtml(book.title, page, "cover-title", false)}
              ${book.subTitle ? `<h2 class="cover-subtitle"${ptStyle(data.coverSubTitleSizePt)}>${esc(book.subTitle)}</h2>` : ""}
              ${book.bylines
            ? `<div class="cover-byline"${ptStyle(data.coverBylineSizePt)}><div>${esc(book.bylineLabel)}</div><div>${esc(book.bylines).replace(/\n/g, "<br/>")}</div></div>`
            : ""
          }
            </div>
            <div class="cover-art-grid ${hasDecor ? "with-decor" : ""}">
              ${hasDecor
            ? `<div class="cover-decor-col">${decor1 ? `<img src="${esc(decor1)}" alt="" />` : ""}${decor3 ? `<img src="${esc(decor3)}" alt="" />` : ""}</div>`
            : ""
          }
              <div class="cover-art">${mainImg ? `<img src="${esc(mainImg)}" alt="Cover Art" />` : `<div class="placeholder">Cover Artwork</div>`}</div>
              ${hasDecor
            ? `<div class="cover-decor-col">${decor2 ? `<img src="${esc(decor2)}" alt="" />` : ""}${decor4 ? `<img src="${esc(decor4)}" alt="" />` : ""}</div>`
            : ""
          }
            </div>
            <div class="cover-footer">
              ${book.publisher ? `<div class="publisher"${ptStyle(data.coverFooterSizePt)}>${esc(book.publisher)}</div>` : ""}
              ${book.copyright ? `<div class="copyright"${ptStyle(data.coverFooterSizePt)}>${esc(book.copyright)}</div>` : ""}
            </div>
          </div>
        `,
      });
      continue;
    }

    if (page.pageType === "toc") {
      if (!book.includeToc) continue;
      sheets.push({
        pageId: page.id,
        title: page.title || "Table of Contents",
        includeInToc: false,
        html: `<!--TOC_PLACEHOLDER:${page.id}-->`,
      });
      continue;
    }

    if (page.pageType === "epigraph") {
      const attribution = typeof data.attribution === "string" ? data.attribution : "";
      const dedication = typeof data.dedication === "string" ? data.dedication : "";
      const epQuotePt = parsePositivePt(data.quoteSizePt) ?? 22;
      const epAttrPt = parsePositivePt(data.attributionSizePt) ?? Math.round(epQuotePt * (18 / 22) * 2) / 2;
      const epDedPt = parsePositivePt(data.dedicationSizePt) ?? Math.round(epQuotePt * (20 / 22) * 2) / 2;
      sheets.push({
        pageId: page.id,
        title: page.title,
        includeInToc: false,
        useRunningFooter: true,
        html: `
          <div class="epigraph-page">
            <div class="epigraph-quote" style="font-size:${epQuotePt}pt;">${esc(page.characterQuote || page.bodyText)}</div>
            ${attribution ? `<div class="epigraph-attr" style="font-size:${epAttrPt}pt;">${esc(attribution)}</div>` : ""}
            ${dedication ? `<div class="epigraph-ded" style="font-size:${epDedPt}pt;">${esc(dedication)}</div>` : ""}
            ${mainImg ? `<img class="epigraph-img" src="${esc(mainImg)}" alt="" />` : ""}
            ${characterImg ? `<img class="epigraph-img" src="${esc(characterImg)}" alt="" />` : ""}
          </div>
        `,
      });
      continue;
    }

    if (page.section === "chapter") {
      const quoteHtml = renderQuoteHtml(page, quoteStyle, true);
      const bodyPt = parsePositivePt(data.bodySizePt);
      const bodySizeAttr = bodyPt ? ` style="font-size:${bodyPt}pt;"` : "";
      const titlePt = parsePositivePt(data.titleSizePt);
      const textHeadingHtml =
        page.layout === "single_text"
          ? renderTitleHeaderHtml(page.title, page, "page-heading", showDivider)
          : `<h2 class="page-heading ${showDivider ? "has-divider" : ""}"${titlePt ? ` style="font-size:${titlePt}pt;"` : ""}>${esc(page.title)}</h2>`;
      const stacked = page.layout !== "single_text";
      const textSheetHtml = `
        <div class="content-page">
          ${textHeadingHtml}
          ${page.subTitle ? `<div class="page-sub"${ptStyle(data.subTitleSizePt)}>${esc(page.subTitle)}</div>` : ""}
          ${stacked ? `<div class="text-stack">` : ""}
          <div class="page-body"${bodySizeAttr}>${renderBodyParagraphs(page.bodyText)}</div>
          ${quoteHtml}
          ${stacked ? `</div>` : ""}
        </div>
      `;

      const imageSheetHtml = `
        <div class="image-page">
          ${renderTitleHeaderHtml(page.title, page, "chapter-image-heading", false)}
          <div class="art-frame">
            ${mainImg ? `<img src="${esc(mainImg)}" alt="${esc(page.title)}" />` : `<div class="art-empty"></div>`}
          </div>
        </div>
      `;

      if (page.layout === "single_text") {
        sheets.push({ pageId: page.id, title: page.title, includeInToc: page.includeInToc, html: textSheetHtml });
      } else if (page.layout === "single_image") {
        sheets.push({ pageId: page.id, title: page.title, includeInToc: page.includeInToc, useRunningFooter: true, html: imageSheetHtml });
      } else if (page.layout === "spread_image_left") {
        sheets.push({ pageId: page.id, title: page.title, includeInToc: page.includeInToc, useRunningFooter: true, html: imageSheetHtml });
        sheets.push({ pageId: page.id, title: page.title, includeInToc: false, html: textSheetHtml });
      } else {
        sheets.push({ pageId: page.id, title: page.title, includeInToc: page.includeInToc, html: textSheetHtml });
        sheets.push({ pageId: page.id, title: page.title, includeInToc: false, useRunningFooter: true, html: imageSheetHtml });
      }
      continue;
    }

    if (page.section === "activity") {
      const includeInstruction = data.includeInstruction === true;
      const puzzleInToc = includeInstruction ? false : page.includeInToc;
      const includeSolution = data.includeSolution !== false;
      const includeAward = data.includeAward === true;
      const awardTitle = textOr(data.awardTitle, "CERTIFICATE OF ACHIEVEMENT");
      const awardText = textOr(data.awardText, `Awarded for completing ${page.title}`);
      const instrCharImg = getActiveImageUrl(page, "instructionCharacter");
      const awardLine = textOr(data.awardLine, "Presented to: _____________________________");
      // Each puzzle's Solution page is its own editable page: heading, note, left/right accents and art.
      const solNote = textOr(data.solutionText, "");
      const solArt = getActiveImageUrl(page, "solutionArt");
      const solReserve = solutionReserveIn({ art: Boolean(solArt), note: Boolean(solNote), compact: isCompact });
      const solHead = (pageType: string) =>
        `${renderTitleHeaderHtml(textOr(data.solutionTitle, `${page.title} — ${solutionSuffix(pageType)}`), page, "activity-heading", false, { left: "solutionLeft", right: "solutionRight" }, "solutionTitleSizePt")}${solNote ? `<p class="activity-intro"${ptStyle(data.solutionTextSizePt)}>${esc(solNote)}</p>` : ""}${solArt ? `<div class="inline-art"><img src="${esc(solArt)}" alt="" /></div>` : ""}`;

      if (includeInstruction) {
        // Fall back to the page's own text / quote only where this type offers them (hidden old text never prints).
        const ownSpec = getPageSpec(page.pageType, page.section, page.layout);
        const instText = typeof data.instructionText === "string" ? data.instructionText : ownSpec.body ? page.bodyText || "" : "";
        const instQuote = typeof data.instructionQuote === "string" ? data.instructionQuote : ownSpec.quote ? page.characterQuote : null;
        sheets.push({
          pageId: page.id,
          title: page.title,
          includeInToc: page.includeInToc,
          useRunningFooter: true,
          html: `<div class="activity-page">${renderTitleHeaderHtml(String(data.instructionTitle || page.title), page, "activity-heading", showDivider, { left: "instructionLeft", right: "instructionRight" }, "instructionTitleSizePt")}<div class="page-body"${ptStyle(data.instructionTextSizePt)}>${renderBodyParagraphs(instText)}</div>${instQuote ? `<div class="quote-borderless"><div class="quote-text"${ptStyle(data.instructionQuoteSizePt)}>${esc(instQuote)}</div>${instrCharImg ? `<img class="quote-char-below" src="${esc(instrCharImg)}" alt="" />` : ""}</div>` : ""}</div>`,
        });
      }

      if (page.pageType === "crossword" && data.generated) {
        const cw = data.generated as CrosswordGenerated;
        sheets.push({
          pageId: page.id,
          title: page.title,
          includeInToc: puzzleInToc,
          useRunningFooter: true,
          html: `<div class="activity-page">${renderTitleHeaderHtml(page.title, page, "activity-heading", showDivider)}${intro(page, data)}${renderCrosswordHtml(cw, false, box, { across: textOr(data.acrossLabel, "ACROSS"), down: textOr(data.downLabel, "DOWN") }, data.puzzleTextSizePt)}${renderQuoteHtml(page, quoteStyle)}</div>`,
        });
        if (includeSolution) {
          pushSolution({
            pageId: page.id,
            title: `${page.title} — Solution`,
            includeInToc: false,
            useRunningFooter: true,
            html: `<div class="activity-page">${solHead("crossword")}${renderCrosswordHtml(cw, true, box, undefined, null, solReserve)}</div>`,
          });
        }
      } else if (page.pageType === "word_search" && data.generated) {
        const ws = data.generated as WordSearchGenerated;
        sheets.push({
          pageId: page.id,
          title: page.title,
          includeInToc: puzzleInToc,
          useRunningFooter: true,
          html: `<div class="activity-page">${renderTitleHeaderHtml(page.title, page, "activity-heading", showDivider)}${intro(page, data)}${renderWordSearchHtml(ws, false, box, data.puzzleTextSizePt)}${renderQuoteHtml(page, quoteStyle)}</div>`,
        });
        if (includeSolution) {
          pushSolution({
            pageId: page.id,
            title: `${page.title} — Solution`,
            includeInToc: false,
            useRunningFooter: true,
            html: `<div class="activity-page">${solHead("word_search")}${renderWordSearchHtml(ws, true, box, null, solReserve)}</div>`,
          });
        }
      } else if (page.pageType === "word_scramble" && Array.isArray(data.generated)) {
        const items = data.generated as WordScrambleItem[];
        sheets.push({
          pageId: page.id,
          title: page.title,
          includeInToc: puzzleInToc,
          useRunningFooter: true,
          html: `<div class="activity-page">${renderTitleHeaderHtml(page.title, page, "activity-heading", showDivider)}${intro(page, data)}<ol class="scramble-list"${ptStyle(data.puzzleTextSizePt)}>${items
            .map((it) => `<li><span class="scr-word">${esc(it.scrambled)}</span><span class="scr-blank">______________________</span></li>`)
            .join("")}</ol>${renderQuoteHtml(page, quoteStyle)}</div>`,
        });
        if (includeSolution) {
          pushSolution({
            pageId: page.id,
            title: `${page.title} — Solution`,
            includeInToc: false,
            useRunningFooter: true,
            html: `<div class="activity-page">${solHead("word_scramble")}<ol class="scramble-list"${ptStyle(data.solutionAnswerSizePt)}>${items
              .map((it) => `<li><strong>${esc(it.solution)}</strong> (${esc(it.scrambled)})</li>`)
              .join("")}</ol></div>`,
          });
        }
      } else if (page.pageType === "maze" && data.generated) {
        const maze = data.generated as MazeGenerated;
        sheets.push({
          pageId: page.id,
          title: page.title,
          includeInToc: puzzleInToc,
          useRunningFooter: true,
          html: `<div class="activity-page">${renderTitleHeaderHtml(page.title, page, "activity-heading", showDivider)}${intro(page, data)}<div class="maze-fit" style="max-height:${(box.h * 0.78).toFixed(2)}in">${mazeSvg(maze, false, { width: "100%", fit: true, font: box.gridFont, labelFont: box.labelFont })}</div>${renderQuoteHtml(page, quoteStyle)}</div>`,
        });
        if (includeSolution) {
          pushSolution({
            pageId: page.id,
            title: `${page.title} — Solution`,
            includeInToc: false,
            useRunningFooter: true,
            html: `<div class="activity-page">${solHead("maze")}<div class="maze-fit" style="max-height:${(box.h * 0.8).toFixed(2)}in">${mazeSvg(maze, true, { width: "100%", fit: true, font: box.gridFont, labelFont: box.labelFont })}</div></div>`,
          });
        }
      } else if (page.pageType === "quiz") {
        const questions = Array.isArray(data.questions)
          ? (data.questions as { question: string; options: string[]; answerIndex: number; explanation?: string }[])
          : [];
        sheets.push({
          pageId: page.id,
          title: page.title,
          includeInToc: puzzleInToc,
          useRunningFooter: true,
          html: `<div class="activity-page">${renderTitleHeaderHtml(page.title, page, "activity-heading", showDivider)}<ol class="quiz-list"${ptStyle(data.puzzleTextSizePt)}>${questions
            .map(
              (q) =>
                `<li><strong>${esc(q.question)}</strong><div class="quiz-opts"${ptStyle(data.puzzleTextSizePt)}>${(q.options || [])
                  .map((o, idx) => `<span>${String.fromCharCode(65 + idx)}) ${esc(o)}</span>`)
                  .join("")}</div></li>`
            )
            .join("")}</ol>${renderQuoteHtml(page, quoteStyle)}</div>`,
        });
        if (includeSolution && questions.length > 0) {
          pushSolution({
            pageId: page.id,
            title: `${page.title} — Solution`,
            includeInToc: false,
            useRunningFooter: true,
            html: `<div class="activity-page">${solHead("quiz")}<ol class="quiz-list"${ptStyle(data.solutionAnswerSizePt)}>${questions
              .map(
                (q) =>
                  `<li><strong>${String.fromCharCode(65 + (q.answerIndex ?? 0))}) ${esc(q.options?.[q.answerIndex ?? 0] ?? "")}</strong>${q.explanation ? ` — ${esc(q.explanation)}` : ""
                  }</li>`
              )
              .join("")}</ol></div>`,
          });
        }
      } else if (page.pageType === "dots_and_boxes") {
        const rows = Number(data.rows ?? 7);
        const cols = Number(data.cols ?? 7);
        sheets.push({
          pageId: page.id,
          title: page.title,
          includeInToc: page.includeInToc,
          useRunningFooter: true,
          html: `<div class="activity-page">${renderTitleHeaderHtml(page.title, page, "activity-heading", showDivider)}${page.bodyText ? `<p class="activity-intro"${ptStyle(data.bodySizePt)}>${esc(page.bodyText)}</p>` : ""}${renderDotsAndBoxesSvg(rows, cols)}</div>`,
        });
      } else if (page.pageType === "draw_by_grid") {
        const gridSize = Math.max(3, Math.min(12, Number(data.gridSize ?? 6)));
        const colLabels = Array.from({ length: gridSize }, (_, i) => String.fromCharCode(65 + i));
        const rowLabels = Array.from({ length: gridSize }, (_, i) => String(i + 1));
        const cells = Array.from({ length: gridSize * gridSize })
          .map(() => `<div class="dbg-cell"></div>`)
          .join("");
        const buildLabeledGrid = (withImage: boolean) => `
          <div class="dbg-labeled-wrap">
            <div class="dbg-col-labels" style="grid-template-columns:repeat(${gridSize},1fr);">
              ${colLabels.map((l) => `<span>${l}</span>`).join("")}
            </div>
            <div class="dbg-body-row">
              <div class="dbg-row-labels" style="grid-template-rows:repeat(${gridSize},1fr);">
                ${rowLabels.map((l) => `<span>${l}</span>`).join("")}
              </div>
              <div class="dbg-box">
                ${withImage && mainImg ? `<img src="${esc(mainImg)}" alt="Reference" />` : ""}
                <div class="dbg-grid" style="grid-template-columns:repeat(${gridSize},1fr);">${cells}</div>
              </div>
            </div>
          </div>`;

        // Sheet 1 (Left): Full-page Reference Image with Grid Overlay
        sheets.push({
          pageId: page.id,
          title: page.title,
          includeInToc: page.includeInToc,
          useRunningFooter: true,
          startOnEven: true,
          html: `<div class="activity-page">${renderTitleHeaderHtml(page.title, page, "activity-heading", showDivider)}<p class="activity-intro"${ptStyle(data.bodySizePt)}>${esc(page.bodyText || "Study each square (A1, B1, C1...) on this reference page and copy it onto the matching square on the facing page!")}</p><div class="dbg-single-sheet">${buildLabeledGrid(true)}</div></div>`,
        });

        // Sheet 2 (Right): Full-page Blank Drawing Grid
        sheets.push({
          pageId: page.id,
          title: `${page.title} — Your Turn!`,
          includeInToc: false,
          useRunningFooter: true,
          html: `<div class="activity-page">${renderTitleHeaderHtml(textOr(data.yourTurnTitle, `${page.title} — Your Turn!`), page, "activity-heading", showDivider, { left: "yourTurnLeft", right: "yourTurnRight" }, "yourTurnTitleSizePt")}<p class="activity-intro"${ptStyle(data.yourTurnTextSizePt)}>${esc(textOr(data.yourTurnText, "Copy one square at a time to recreate the full illustration!"))}</p><div class="dbg-single-sheet">${buildLabeledGrid(false)}</div></div>`,
        });
      } else if (page.pageType === "notebook") {
        const style = String(data.notebookStyle || "lined");
        sheets.push({
          pageId: page.id,
          title: page.title,
          includeInToc: page.includeInToc,
          html: `<div class="activity-page">${renderTitleHeaderHtml(page.title, page, "activity-heading", showDivider)}${renderNotebookArea(style, notebookLineColor(data.lineColor), box)}</div>`,
        });
      } else {
        sheets.push({
          pageId: page.id,
          title: page.title,
          includeInToc: page.includeInToc,
          html: `<div class="activity-page">${renderTitleHeaderHtml(page.title, page, "activity-heading", showDivider)}<div class="page-body">${renderBodyParagraphs(page.bodyText)}</div></div>`,
        });
      }

      if (includeAward) {
        const awardImg = getActiveImageUrl(page, "award");
        sheets.push({
          pageId: page.id,
          title: `${page.title} — Award`,
          includeInToc: false,
          html: `<div class="award-page"><div class="award-frame"><h2 class="activity-heading"${ptStyle(data.awardTitleSizePt)}>${esc(awardTitle)}</h2>${awardImg ? `<div class="award-art"><img src="${esc(awardImg)}" alt="Award" /></div>` : ""}<p class="page-body"${ptStyle(data.awardTextSizePt, "flex:none;")}>${esc(awardText)}</p><div class="award-line"${ptStyle(data.awardLineSizePt)}>${esc(awardLine)}</div></div></div>`,
        });
      }
      continue;
    }

    // Back Matter: Wish You Were Here
    if (page.pageType === "wish_you_were_here") {
      sheets.push({
        pageId: page.id,
        title: page.title,
        includeInToc: false,
        html: `
          <div class="wish-page">
            <h2 class="back-heading"${ptStyle(data.titleSizePt)}>${esc(page.title)}</h2>
            <div class="art-frame">${mainImg ? `<img src="${esc(mainImg)}" alt="${esc(page.title)}" />` : ""}</div>
            ${page.characterQuote ? `<div class="wish-quote"${ptStyle(data.quoteSizePt)}>${esc(page.characterQuote)}</div>` : ""}
            <div class="wish-bottom-row">
              <div class="wish-stamps">
                ${decor1 ? `<img src="${esc(decor1)}" alt="" />` : ""}
                ${decor2 ? `<img src="${esc(decor2)}" alt="" />` : ""}
                ${decor3 ? `<img src="${esc(decor3)}" alt="" />` : ""}
                ${decor4 ? `<img src="${esc(decor4)}" alt="" />` : ""}
              </div>
              ${characterImg ? `<img class="wish-char" src="${esc(characterImg)}" alt="" />` : ""}
            </div>
          </div>
        `,
      });
      continue;
    }

    // Standard Front Matter / Back Matter
    const headingCls = page.section === "back_matter" ? "back-heading" : "front-heading";
    // Each block prints only on the page type that offers it (getPageSpec extras), same as the preview.
    const blocks = genericBlocks(page.pageType, data);
    const { glossary, signOff, facts, otherBooks, closingHeading, closingBody, websiteNote } = blocks;

    const welcomeStrip =
      page.pageType === "welcome" && (signOff || chibiLeft || chibiRight)
        ? `<div class="welcome-strip">${chibiLeft ? `<img src="${esc(chibiLeft)}" alt="" />` : ""}${signOff ? `<span class="welcome-signoff"${ptStyle(data.headingSizePt)}>${esc(signOff)}</span>` : ""}${chibiRight ? `<img src="${esc(chibiRight)}" alt="" />` : ""}</div>`
        : "";

    const glossaryHtml =
      glossary.length > 0
        ? `<div class="glossary"><div class="glossary-header">${chibiLeft ? `<img src="${esc(chibiLeft)}" alt="" />` : ""}<h3 class="front-heading"${ptStyle(data.headingSizePt, "margin:0;")}>${esc(textOr(data.glossaryTitle, "Glossary"))}</h3>${chibiRight ? `<img src="${esc(chibiRight)}" alt="" />` : ""}</div>${glossary
          .map((g) => `<div class="glossary-row"${ptStyle(data.bodySizePt)}><strong>${esc(g.term)}</strong><span>:</span><span>${esc(g.definition)}</span></div>`)
          .join("")}</div>`
        : "";

    const factsHtml =
      facts.length > 0
        ? `<div class="facts-list">${facts
          .map((f) => `<div class="fact-item"><strong>${drawCheckboxes(esc(f.heading.replace(/\[\s\]/g, "\u2610")))}</strong><p>${esc(f.body)}</p></div>`)
          .join("")}</div>`
        : "";

    const closingHtml =
      closingHeading || closingBody
        ? `<div class="closing-block">${closingHeading ? `<h3 class="front-heading"${ptStyle(data.headingSizePt)}>${esc(closingHeading)}</h3>` : ""}${closingBody ? `<p${ptStyle(data.bodySizePt)}>${esc(closingBody)}</p>` : ""}${characterImg ? `<img class="quote-char-below" src="${esc(characterImg)}" alt="" />` : ""}</div>`
        : "";

    const otherBooksHtml =
      otherBooks.length > 0
        ? `<div class="other-books-list">${otherBooks
          .map((b) => `<div class="other-book-item"><div class="other-book-title">${esc(b.title)}</div><p>${esc(b.description)}</p></div>`)
          .join("")}</div>`
        : "";

    // How To: the accents flank the Glossary heading, or the page title when there is no glossary.
    const useTitleAccents = page.pageType !== "welcome" && !(page.pageType === "how_to" && glossary.length > 0);
    const stdTitlePt = parsePositivePt(data.titleSizePt);
    const stdBodyPt = parsePositivePt(data.bodySizePt);
    const headerHtml = useTitleAccents
      ? renderTitleHeaderHtml(page.title, page, headingCls, showDivider)
      : `<h2 class="${headingCls} ${showDivider ? "has-divider" : ""}"${stdTitlePt ? ` style="font-size:${stdTitlePt}pt;"` : ""}>${esc(page.title)}</h2>`;

    sheets.push({
      pageId: page.id,
      title: page.title,
      includeInToc: page.includeInToc && page.section !== "front_matter",
      useRunningFooter: true,
      html: `
        <div class="content-page">
          ${headerHtml}
          ${page.subTitle ? `<div class="page-sub"${ptStyle(data.subTitleSizePt)}>${esc(page.subTitle)}</div>` : ""}
          ${mainImg ? `<div class="inline-art"><img src="${esc(mainImg)}" alt="${esc(page.title)}" /></div>` : ""}
          <div class="page-body"${stdBodyPt ? ` style="font-size:${stdBodyPt}pt;"` : ""}>${renderBodyParagraphs(page.bodyText)}${factsHtml}${otherBooksHtml}${websiteNote ? `<p class="website-note">${esc(websiteNote)}</p>` : ""}</div>
          ${welcomeStrip}
          ${page.pageType === "how_to" ? renderQuoteHtml(page, quoteStyle, false) : ""}
          ${glossaryHtml}
          ${closingHtml}
          ${page.pageType !== "how_to" ? renderQuoteHtml(page, quoteStyle, page.pageType !== "welcome" && !closingHtml) : ""}
        </div>
      `,
    });
  }

  // Flush any trailing suite-grouped solutions
  flushSuiteSolutions();

  // Grouped solutions print right after the (editable) "Solutions Divider" page when the book has one,
  // otherwise at the very end. The divider is a real page: its title, body, art and quote are all editable.
  if (deferredSolutions.length > 0) {
    const dividerId = visiblePages.find((p) => p.pageType === "solutions_divider")?.id;
    const dividerIdx = dividerId ? sheets.map((s) => s.pageId).lastIndexOf(dividerId) : -1;
    if (dividerIdx >= 0) sheets.splice(dividerIdx + 1, 0, ...deferredSolutions);
    else sheets.push(...deferredSolutions);
  }

  // Keep two-page activities facing each other: their first sheet must land on a left (even) page.
  for (let i = 0; i < sheets.length; i++) {
    if (sheets[i].startOnEven && (i + 1) % 2 === 1) {
      sheets.splice(i, 0, {
        pageId: sheets[i].pageId,
        title: "Notes",
        includeInToc: false,
        useRunningFooter: true,
        html: `<div class="activity-page"><h2 class="activity-heading">Notes</h2>${renderNotebookArea("lined", notebookLineColor(null), box)}</div>`,
      });
      i++;
    }
  }

  const tocEntries = sheets
    .map((s, idx) => ({ title: s.title, pageNum: idx + 1, include: s.includeInToc }))
    .filter((e) => e.include);

  const leaderStyle =
    fonts.tocLeaderStyle === "none"
      ? "none"
      : fonts.tocLeaderStyle === "dashed"
        ? "1px dashed #9ca3af"
        : "1px dotted #9ca3af";

  const renderedSheets = sheets
    .map((sheet, idx) => {
      const pageNum = idx + 1;
      const isEven = pageNum % 2 === 0;
      let content = sheet.html;

      if (content.startsWith("<!--TOC_PLACEHOLDER:")) {
        const tocPage = visiblePages.find((p) => p.id === sheet.pageId);
        const tocFooterImg = tocPage ? getActiveImageUrl(tocPage, "footer") : null;
        const tocData = tocPage ? parseData(tocPage.dataJson) : {};
        const tocEntryPt = parsePositivePt(tocData.tocEntrySizePt);
        content = `
          <div class="toc-page">
            ${tocPage ? renderTitleHeaderHtml(tocPage.title || "Table of Contents", tocPage, "toc-heading", showDivider) : `<h2 class="toc-heading">Table of Contents</h2>`}
            <ul class="toc-list"${tocEntryPt ? ` style="font-size:${tocEntryPt}pt;"` : ""}>
              ${tocEntries
            .map((e) => `<li><span>${esc(e.title)}</span><span class="toc-dots"></span><span>${e.pageNum}</span></li>`)
            .join("")}
            </ul>
            ${tocFooterImg ? `<div class="toc-footer-img"><img src="${esc(tocFooterImg)}" alt="" /></div>` : ""}
          </div>
        `;
      }

      let footerHtml = "";
      if (!sheet.suppressPageNum) {
        if (runningFooterText && sheet.useRunningFooter !== false) {
          const num = `<span class="rf-num">${book.showPageNumbers ? pageNum : ""}</span>`;
          const spacer = `<span class="rf-num"></span>`;
          footerHtml = `<div class="running-footer">${isEven ? num : spacer}<span class="rf-text">${esc(runningFooterText)}</span>${isEven ? spacer : num}</div>`;
        } else if (book.showPageNumbers) {
          footerHtml = `<div class="sheet-num ${isEven ? "left" : "right"}">${pageNum}</div>`;
        }
      }

      return `<section class="print-sheet ${isEven ? "even" : "odd"}">${content}${footerHtml}</section>`;
    })
    .join("\n");

  const footerBottomIn = Math.max(0.35, Math.min(book.bottomMarginIn * 0.6, book.bottomMarginIn + 0.05));
  const leftMarginOdd = book.alternatingGutters ? book.insideGutterIn : book.outsideMarginIn;
  const rightMarginOdd = book.outsideMarginIn;
  const leftMarginEven = book.outsideMarginIn;
  const rightMarginEven = book.alternatingGutters ? book.insideGutterIn : book.outsideMarginIn;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${esc(book.title)} — Print Ready</title>
  ${googleHref ? `<link rel="stylesheet" href="${googleHref}" />` : ""}
  ${localFontCss ? `<style>${localFontCss}</style>` : ""}
  <style>
    @page {
      size: ${size.widthIn}in ${size.heightIn}in;
      margin: 0;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #e5e7eb;
      color: #000000;
      ${fontRule(fonts.body)};
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .print-toolbar {
      position: sticky;
      top: 0;
      z-index: 50;
      background: #000000;
      color: #f9fafb;
      padding: 10px 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-family: Inter, system-ui, sans-serif;
      font-size: 13px;
    }
    .print-toolbar button {
      background: #2563eb;
      color: white;
      border: none;
      padding: 7px 14px;
      border-radius: 6px;
      font-weight: 600;
      cursor: pointer;
    }
    .print-sheet {
      width: ${size.widthIn}in;
      height: ${size.heightIn}in;
      background: #ffffff;
      margin: 18px auto;
      position: relative;
      overflow: hidden;
      page-break-after: always;
      break-after: page;
      box-shadow: 0 8px 24px rgba(0,0,0,0.14);
      display: flex;
      flex-direction: column;
    }
    .print-sheet.odd {
      padding: ${book.topMarginIn}in ${rightMarginOdd}in ${book.bottomMarginIn + 0.25}in ${leftMarginOdd}in;
    }
    .print-sheet.even {
      padding: ${book.topMarginIn}in ${rightMarginEven}in ${book.bottomMarginIn + 0.25}in ${leftMarginEven}in;
    }
    /* Page numbers / running footer: at least 0.35in from the trim (KDP minimum 0.25in), number on the outside edge. */
    .sheet-num {
      position: absolute;
      bottom: ${footerBottomIn}in;
      ${fontRule(fonts.footer)};
    }
    .sheet-num.left { left: ${leftMarginEven}in; }
    .sheet-num.right { right: ${rightMarginOdd}in; }

    .running-footer {
      position: absolute;
      bottom: ${footerBottomIn}in;
      border-top: 0.75pt solid #9ca3af;
      padding-top: 4px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      ${fontRule(fonts.footer)};
    }
    .print-sheet.odd .running-footer { left: ${leftMarginOdd}in; right: ${rightMarginOdd}in; }
    .print-sheet.even .running-footer { left: ${leftMarginEven}in; right: ${rightMarginEven}in; }
    .rf-num { width: 0.4in; }
    .print-sheet.odd .rf-num { text-align: right; }
    .print-sheet.even .rf-num { text-align: left; }
    .rf-text { flex: 1; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

    /* Cover */
    .cover-page { flex: 1; display: flex; flex-direction: column; align-items: center; text-align: center; justify-content: space-between; }
    .cover-top { width: 100%; }
    .cover-title { ${fontRule(fonts.coverTitle)}; margin: 0.1in 0; line-height: 1.05; text-align: center; }
    .cover-subtitle { ${fontRule(fonts.coverSubTitle)}; margin: 0.1in 0 0.15in; text-align: center; }
    .cover-byline { ${fontRule(fonts.coverBylines)}; margin: 0.1in 0; line-height: 1.4; }
    .cover-art-grid { flex: 1; width: 100%; display: flex; align-items: center; justify-content: center; gap: 0.2in; overflow: hidden; }
    .cover-art-grid.with-decor { display: grid; grid-template-columns: 1.4fr 2.2fr 1.4fr; align-items: center; }
    .cover-decor-col { display: flex; flex-direction: column; align-items: center; justify-content: space-around; height: 100%; gap: 0.25in; }
    .cover-decor-col img { max-width: 1.65in; max-height: 1.65in; object-fit: contain; }
    .cover-art { display: flex; align-items: center; justify-content: center; height: 100%; }
    .cover-art img { max-width: 100%; max-height: 3.4in; object-fit: contain; }
    .cover-art .placeholder { border: 2px dashed #9ca3af; padding: 36px; color: #6b7280; font-family: Inter, sans-serif; }
    .cover-footer { ${fontRule(fonts.body)}; font-size: 9.5pt; margin-top: 0.15in; }
    .cover-footer .copyright { margin-top: 4px; }

    /* Headings & Titles */
    .content-page, .image-page, .activity-page, .toc-page, .wish-page { flex: 1; display: flex; flex-direction: column; }
    .title-row { display: flex; align-items: center; justify-content: space-between; gap: ${isCompact ? "10px" : "14px"}; margin-bottom: ${isCompact ? "8px" : "12px"}; }
    .title-row.has-divider { border-bottom: 2px solid #000000; padding-bottom: ${isCompact ? "6px" : "8px"}; }
    .title-row-text { border-bottom: none !important; padding-bottom: 0 !important; margin: 0 !important; flex: 1; }
    .title-chibi { width: ${isCompact ? "0.62in" : "0.95in"}; height: ${isCompact ? "0.62in" : "0.95in"}; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .title-chibi img { max-width: 100%; max-height: 100%; object-fit: contain; }

    .front-heading { ${fontRule(fonts.frontMatterTitle)}; text-align: center; margin: 0 0 14px; }
    .page-heading { ${fontRule(fonts.heading)}; text-align: center; margin: 0 0 14px; }
    .chapter-image-heading { ${fontRule(fonts.chapterImageTitle)}; text-align: center; margin: 0 0 10px; line-height: 1.1; }
    .back-heading { ${fontRule(fonts.backMatterTitle)}; text-align: center; margin: 0 0 14px; }
    .toc-heading { ${fontRule(fonts.tocTitle)}; text-align: center; margin: 0 0 14px; }
    .activity-heading { ${fontRule(fonts.activityTitle)}; text-align: center; margin: 0 0 12px; }
    .has-divider { border-bottom: 2px solid #000000; padding-bottom: 8px; }

    .page-sub { text-align: center; ${fontRule(fonts.body)}; color: #4b5563; margin-bottom: 14px; }
    .page-body { ${fontRule(fonts.body)}; line-height: 1.7; flex: 1; text-align: ${bodyAlign}; }
    .page-body p { margin: 0 0 11pt; }
    .text-stack { flex: 1; display: flex; flex-direction: column; justify-content: center; }
    .text-stack > .page-body { flex: none; }
    .activity-intro { ${fontRule(fonts.body)}; text-align: center; margin: 0 0 10px; line-height: 1.45; }
    .form-block { margin: 0 0 ${isCompact ? "8pt" : "10pt"}; display: flex; flex-direction: column; gap: ${isCompact ? "4.5pt" : "6pt"}; text-align: left; }
    .form-row { display: flex; align-items: baseline; gap: 6px; width: 100%; line-height: 1.45; }
    .form-label { font-weight: 600; white-space: nowrap; }
    .form-fill { flex: 1; min-width: 36px; border-bottom: 1px solid #4b5563; height: 1.05em; }
    .form-rule-line { width: 100%; border-bottom: 1px solid #4b5563; height: ${isCompact ? "14.5pt" : "17pt"}; }
    .body-line { line-height: 1.5; }
    .cb-line { padding-left: 1.05em; text-indent: -1.05em; }
    .cb { display: inline-block; width: 0.72em; height: 0.72em; border: 0.75pt solid #000000; border-radius: 1px; vertical-align: -0.06em; margin-right: 0.3em; }
    .body-gap { height: 1.7em; }
    /* User-typed text keeps its spaces and line breaks exactly as entered (manual centering, spacing). */
    .page-body p, .body-line, .activity-intro, .page-sub, .quote-text, .quote-box span,
    .epigraph-quote, .epigraph-attr, .epigraph-ded, .wish-quote { white-space: pre-wrap; }

    /* Quotes */
    .quote-borderless { margin-top: ${isCompact ? "10px" : "16px"}; text-align: center; display: flex; flex-direction: column; align-items: center; gap: ${isCompact ? "8px" : "12px"}; }
    .quote-text { ${fontRule(fonts.quote)}; font-style: italic; line-height: 1.4; }
    .quote-char-below { max-height: ${isCompact ? "1.05in" : "1.7in"}; max-width: ${isCompact ? "1.5in" : "2.2in"}; object-fit: contain; }
    .quote-box { display: flex; align-items: center; gap: ${isCompact ? "10px" : "12px"}; ${fontRule(fonts.quote)}; font-style: italic; border: 1.5px solid #000000; border-radius: 10px; padding: ${isCompact ? "8px 10px" : "12px 14px"}; margin: ${isCompact ? "8px 0 0" : "14px 0 0"}; background: #ffffff; }
    .quote-char { width: ${isCompact ? "0.6in" : "0.75in"}; height: ${isCompact ? "0.6in" : "0.75in"}; object-fit: contain; flex-shrink: 0; }

    /* Images & Front/Back helpers */
    .art-frame { flex: 1; border: 2.5px solid #000000; display: flex; align-items: center; justify-content: center; padding: 6px; overflow: hidden; }
    .art-frame img { max-width: 100%; max-height: 100%; object-fit: contain; }
    .art-empty { color: #9ca3af; font-family: Inter, sans-serif; font-size: 12pt; }
    .inline-art { text-align: center; margin-bottom: ${isCompact ? "10px" : "14px"}; }
    .inline-art img { max-height: ${isCompact ? "1.65in" : "2.4in"}; max-width: 100%; object-fit: contain; }

    .welcome-strip { display: flex; align-items: center; justify-content: space-around; margin: ${isCompact ? "8px 0" : "16px 0"}; gap: 8px; }
    .welcome-strip img { max-height: ${isCompact ? "0.88in" : "1.45in"}; max-width: ${isCompact ? "0.88in" : "1.45in"}; object-fit: contain; }
    .welcome-signoff { ${fontRule(fonts.frontMatterTitle)}; font-size: ${isCompact ? "17pt" : "28pt"}; }

    .glossary { margin-top: ${isCompact ? "10px" : "14px"}; }
    .glossary-header { display: flex; align-items: center; justify-content: center; gap: ${isCompact ? "12px" : "18px"}; margin-bottom: ${isCompact ? "8px" : "12px"}; }
    .glossary-header img { max-height: ${isCompact ? "0.6in" : "0.9in"}; max-width: ${isCompact ? "0.6in" : "0.9in"}; object-fit: contain; }
    .glossary-row { display: grid; grid-template-columns: ${isCompact ? "1.05in 0.16in 1fr" : "1.4in 0.2in 1fr"}; gap: 4px; ${fontRule(fonts.body)}; margin-bottom: ${isCompact ? "6px" : "8px"}; text-align: left; }

    .epigraph-page { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 16px; padding: 0 0.5in; }
    .epigraph-quote { ${fontRule(fonts.quote)}; font-size: 22pt; }
    .epigraph-attr { ${fontRule(fonts.quote)}; font-size: 18pt; width: 100%; text-align: right; }
    .epigraph-ded { ${fontRule(fonts.quote)}; font-size: 20pt; margin-top: 12px; }
    .epigraph-img { max-height: 1.8in; object-fit: contain; margin-top: 8px; }

    .wish-quote { ${fontRule(fonts.quote)}; text-align: right; margin: 10px 0; }
    .wish-bottom-row { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; margin-top: 6px; }
    .wish-stamps { display: flex; align-items: flex-end; gap: 12px; }
    .wish-stamps img { max-height: 1.15in; max-width: 1.15in; object-fit: contain; }
    .wish-char { max-height: 1.25in; max-width: 1.4in; object-fit: contain; }

    .facts-list { text-align: left; margin-top: 10px; }
    .fact-item { margin-bottom: 12px; }
    .fact-item strong { display: block; margin-bottom: 3px; }
    .closing-block { text-align: center; margin-top: 16px; display: flex; flex-direction: column; align-items: center; gap: 8px; }
    .other-books-list { text-align: left; margin-top: 16px; }
    .other-book-item { margin-bottom: 14px; }
    .other-book-title { ${fontRule(fonts.quote)}; margin-bottom: 4px; }
    .website-note { text-align: center; margin-top: 18px; }

    /* TOC */
    .toc-list { list-style: none; padding: 0; margin: 12px 0; ${fontRule(fonts.tocEntry)}; flex: 1; }
    .toc-list li { display: flex; align-items: baseline; margin-bottom: 7px; }
    .toc-dots { flex: 1; border-bottom: ${leaderStyle}; margin: 0 8px; }
    .toc-footer-img { text-align: center; margin-top: 10px; }
    .toc-footer-img img { max-height: 1in; object-fit: contain; }

    /* Puzzles */
    .pz-grid { margin: 6px auto 14px; }
    .pz-fill { flex: 1; display: flex; flex-direction: column; justify-content: center; min-height: 0; }
    /* The maze takes exactly the space left on the page (up to its cap) and scales to fit inside it. */
    .maze-fit { position: relative; flex: 1 1 0; min-height: 1.5in; margin: 0.08in 0; }
    .cw-clues { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; ${fontRule(fonts.body)}; font-size: 9.5pt; text-align: left; }
    .cw-clues ul { list-style: none; padding: 0; margin: 4px 0 0; }
    .cw-clues li { margin-bottom: 4px; }
    .ws-bank { display: flex; flex-wrap: wrap; gap: 8px 16px; justify-content: center; ${fontRule(fonts.body)}; font-weight: 600; font-size: 10pt; margin-top: 12px; }
    .scramble-list, .quiz-list { ${fontRule(fonts.body)}; line-height: 1.8; text-align: left; }
    .scramble-list li { display: flex; justify-content: space-between; margin-bottom: 6px; }
    .scr-word { font-family: "${fonts.puzzleGrid.family}", sans-serif; font-weight: 700; letter-spacing: 0.12em; }
    .quiz-opts { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 12px; margin: 4px 0 10px; font-size: 10pt; }
    .dbg-single-sheet { flex: 1; display: flex; align-items: center; justify-content: center; padding: 6px 0; }
    .dbg-labeled-wrap { width: 100%; max-width: 6.4in; display: flex; flex-direction: column; gap: 4px; }
    .dbg-col-labels { display: grid; padding-left: 24px; text-align: center; font-family: "${fonts.body.family}", sans-serif; font-weight: 700; font-size: 10pt; }
    .dbg-body-row { display: flex; align-items: stretch; gap: 6px; }
    .dbg-row-labels { width: 18px; display: grid; align-items: center; text-align: right; font-family: "${fonts.body.family}", sans-serif; font-weight: 700; font-size: 10pt; }
    .dbg-box { flex: 1; position: relative; aspect-ratio: 1 / 1; border: 2px solid #000000; overflow: hidden; background: #ffffff; }
    .dbg-box img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
    .dbg-grid { position: absolute; inset: 0; display: grid; }
    .dbg-cell { border: 0.75pt solid #6b6b6b; }
    .notebook-slot { flex: 1; position: relative; min-height: 1in; }
    .notebook-area { position: absolute; top: 0; left: 0; right: 0; margin: 0 auto; height: 100%; box-sizing: border-box; overflow: hidden; border: 0.75pt solid #9ca3af; border-radius: 4px; }
    .nb-h { position: absolute; left: 0; right: 0; height: 0; }
    .nb-v { position: absolute; top: 0; bottom: 0; width: 0; }
    .award-page { flex: 1; display: flex; flex-direction: column; }
    .award-frame { flex: 1; border: 4px double #000000; padding: ${isCompact ? "28px 22px" : "42px 36px"}; text-align: center; width: 100%; display: flex; flex-direction: column; align-items: center; justify-content: space-between; gap: 12px; }
    .award-art { flex: 1; display: flex; align-items: center; justify-content: center; width: 100%; min-height: 0; }
    .award-art img { max-height: ${isCompact ? "2.8in" : "3.6in"}; max-width: 85%; object-fit: contain; }
    .award-line { margin-top: 16px; ${fontRule(fonts.body)}; font-size: 11pt; white-space: pre-wrap; }
    .award-frame p.page-body { text-align: center; }
    .award-frame p.page-body { white-space: pre-wrap; }

    @media print {
      body { background: #ffffff; }
      .print-toolbar { display: none !important; }
      .print-sheet { margin: 0; box-shadow: none; }
    }
  </style>
</head>
<body>
  <div class="print-toolbar">
    <div><strong>${esc(book.title)}</strong> — ${size.label} • ${sheets.length} Pages • Print-Ready HTML</div>
    <button onclick="window.print()">Print / Save as PDF</button>
  </div>
  ${renderedSheets}
</body>
</html>`;
}
