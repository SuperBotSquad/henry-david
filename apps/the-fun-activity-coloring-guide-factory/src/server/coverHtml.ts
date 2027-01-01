/**
 * KDP paperback full-wrap cover: back + spine + front on one sheet, with 0.125in bleed all round.
 * Formulas from kdp.amazon.com/help/topic/G201953020 (B&W interior, white paper):
 *   spine = pages x 0.002252in; width = 0.125 + trim + spine + trim + 0.125; height = trim height + 0.25.
 * KDP prints its barcode in a 2 x 1.2in box at the bottom right of the back cover, so that area is kept clear.
 */
import { buildGoogleFontsHref, buildLocalFontFaceCss, getBookSizeSpec, parseBookFonts } from "@/lib/constants";
import { esc, fontRule, getActiveImageUrl, renderBookPrintHtml, type PrintBookRecord } from "./printHtml";

export const KDP_SPINE_PER_PAGE_IN = 0.002252;
export const KDP_BLEED_IN = 0.125;
/** KDP allows spine text from 80 pages; it also needs 0.0625in clear each side of the text. */
export const KDP_SPINE_TEXT_MIN_PAGES = 80;
const SAFE_IN = 0.25;
const BARCODE = { w: 2, h: 1.2, inset: 0.25 };

export interface CoverSpec {
  pages: number;
  trimWidthIn: number;
  trimHeightIn: number;
  spineIn: number;
  widthIn: number;
  heightIn: number;
  bleedIn: number;
  spineText: { shown: boolean; sizePt: number | null; reason: string };
  barcode: { xIn: number; yIn: number; widthIn: number; heightIn: number };
}

function round(n: number, d = 4) {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}

/** Interior page count as KDP will count it (odd counts get a blank page added). */
export function interiorPageCount(book: PrintBookRecord): number {
  const n = (renderBookPrintHtml(book).match(/<section class="print-sheet /g) || []).length;
  return n % 2 === 1 ? n + 1 : n;
}

export function coverSpec(bookSize: string, pages: number): CoverSpec {
  const size = getBookSizeSpec(bookSize);
  const spineIn = pages * KDP_SPINE_PER_PAGE_IN;
  const widthIn = KDP_BLEED_IN * 2 + size.widthIn * 2 + spineIn;
  const heightIn = size.heightIn + KDP_BLEED_IN * 2;
  // Text height across the spine: leave 0.0625in each side, use ~70% of what's left for the glyphs.
  const sizePt = Math.floor((spineIn - 0.125) * 72 * 0.7 * 2) / 2;
  const spineText =
    pages < KDP_SPINE_TEXT_MIN_PAGES
      ? { shown: false, sizePt: null, reason: `KDP allows spine text from ${KDP_SPINE_TEXT_MIN_PAGES} pages (this book has ${pages}).` }
      : sizePt < 7
        ? { shown: false, sizePt: null, reason: `The spine (${round(spineIn, 3)}in) is too narrow for 7pt text; about 120+ pages are needed.` }
        : { shown: true, sizePt: Math.min(sizePt, 16), reason: "Spine text fits." };
  return {
    pages,
    trimWidthIn: size.widthIn,
    trimHeightIn: size.heightIn,
    spineIn: round(spineIn),
    widthIn: round(widthIn),
    heightIn: round(heightIn),
    bleedIn: KDP_BLEED_IN,
    spineText,
    barcode: {
      xIn: round(KDP_BLEED_IN + size.widthIn - BARCODE.inset - BARCODE.w),
      yIn: round(KDP_BLEED_IN + size.heightIn - BARCODE.inset - BARCODE.h),
      widthIn: BARCODE.w,
      heightIn: BARCODE.h,
    },
  };
}

function colour(v: unknown, fallback: string): string {
  return typeof v === "string" && /^#[0-9a-f]{3,8}$/i.test(v.trim()) ? v.trim() : fallback;
}

/** Back-cover copy: blank lines split paragraphs, "•" / "- " lines become a bullet list, **bold** works. The first paragraph is the lead. */
export function renderBlurb(text: string): string {
  const inline = (t: string) => esc(t).replace(/\*\*([^*\n]+?)\*\*/g, "<strong>$1</strong>");
  const blocks = text.replace(/\r\n/g, "\n").split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  return blocks
    .map((block, i) => {
      const lines = block.split("\n");
      const isBullet = (l: string) => /^\s*(•|-|\*)\s+/.test(l);
      const intro = lines.filter((l) => !isBullet(l));
      const items = lines.filter(isBullet);
      if (!items.length) return `<p${i === 0 ? ' class="lead"' : ""}>${lines.map(inline).join("<br/>")}</p>`;
      const head = intro.length ? `<p class="list-head">${intro.map(inline).join("<br/>")}</p>` : "";
      return `${head}<ul>${items.map((l) => `<li>${inline(l.replace(/^\s*(•|-|\*)\s+/, ""))}</li>`).join("")}</ul>`;
    })
    .join("");
}

export function renderCoverHtml(book: PrintBookRecord, opts: { pages?: number; guides?: boolean } = {}): { html: string; spec: CoverSpec } {
  const pages = opts.pages && opts.pages >= 24 ? opts.pages + (opts.pages % 2) : interiorPageCount(book);
  const spec = coverSpec(book.bookSize, pages);
  const fonts = parseBookFonts(book.fontsJson);
  const googleHref = buildGoogleFontsHref(fonts);
  const localFontCss = buildLocalFontFaceCss(fonts);
  const coverPage = book.pages.find((p) => p.pageType === "cover") ?? null;
  let data: Record<string, unknown> = {};
  try {
    data = coverPage?.dataJson ? JSON.parse(coverPage.dataJson) : {};
  } catch {
    data = {};
  }
  const bg = colour(data.coverBackground, "#ffffff");
  const ink = colour(data.coverInk, "#000000");
  const art = coverPage ? getActiveImageUrl(coverPage, "main") || getActiveImageUrl(coverPage, "cover") : null;
  const backArt = coverPage ? getActiveImageUrl(coverPage, "character") : null;
  // The front plate hugs the art: its proportions come from the asset (square if unknown).
  const artTake = coverPage?.takes.find((t) => (t.slot === "main" || t.slot === "cover") && t.isActive) ?? coverPage?.takes.find((t) => t.slot === "main");
  const artRatio = artTake?.asset.width && artTake.asset.height ? artTake.asset.width / artTake.asset.height : 1;
  const blurb = typeof data.backCoverText === "string" ? data.backCoverText : "";
  const tagline = typeof data.backCoverTagline === "string" ? data.backCoverTagline : "";
  const spineLabel = (typeof data.spineText === "string" && data.spineText.trim()) || [book.title, book.bylines?.split("\n")[0]].filter(Boolean).join("  ·  ");

  const B = KDP_BLEED_IN;
  const W = spec.trimWidthIn;
  const H = spec.trimHeightIn;
  const S = spec.spineIn;
  const frontX = B + W + S;
  const inset = B + SAFE_IN; // from the outer (bleed) edge to the safe area
  const ruleInk = `color: ${ink};`;
  // Hollow (outlined) title fonts keep their white fill; the outline takes the cover ink.
  const titleInk = fonts.coverTitle.hollowFill ? `-webkit-text-stroke-color: ${ink};` : ruleInk;
  const FRAME_IN = 0.375; // decorative frame, inside KDP's 0.25in safe area
  const PAD_IN = FRAME_IN + 0.28; // content inside the frame
  const publisher = book.publisher || "";

  const guides = opts.guides
    ? `<div class="guides">
        <div class="g trim" style="left:${B}in;top:${B}in;width:${W * 2 + S}in;height:${H}in;"></div>
        <div class="g fold" style="left:${B + W}in;top:0;width:${S}in;height:${spec.heightIn}in;"></div>
        <div class="g safe" style="left:${inset}in;top:${inset}in;width:${W - SAFE_IN * 2}in;height:${H - SAFE_IN * 2}in;"></div>
        <div class="g safe" style="left:${frontX + SAFE_IN}in;top:${inset}in;width:${W - SAFE_IN * 2}in;height:${H - SAFE_IN * 2}in;"></div>
        <div class="g barcode" style="left:${spec.barcode.xIn}in;top:${spec.barcode.yIn}in;width:${BARCODE.w}in;height:${BARCODE.h}in;"><span>KDP barcode area</span></div>
      </div>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${esc(book.title)} — KDP Cover</title>
  ${googleHref ? `<link rel="stylesheet" href="${googleHref}" />` : ""}
  ${localFontCss ? `<style>${localFontCss}</style>` : ""}
  <style>
    /* Chrome rounds PDF page sizes DOWN to 1/60in, so the page is rounded UP to that grid; the artwork (.wrap) is the exact KDP size.
       studio.py pdf --cover then trims the PDF to the exact size. */
    @page { size: ${Math.ceil(spec.widthIn * 60) / 60}in ${Math.ceil(spec.heightIn * 60) / 60}in; margin: 0; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: #d1d5db; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .toolbar { font: 13px system-ui, sans-serif; background: #111827; color: #f9fafb; padding: 10px 18px; display: flex; gap: 16px; align-items: center; justify-content: space-between; }
    .toolbar button { background: #2563eb; color: #fff; border: 0; padding: 7px 14px; border-radius: 6px; font-weight: 600; cursor: pointer; }
    .toolbar a { color: #93c5fd; }
    .wrap { position: relative; width: ${spec.widthIn}in; height: ${spec.heightIn}in; margin: 18px auto; background: ${bg}; overflow: hidden; }
    .panel { position: absolute; display: flex; flex-direction: column; }
    .back { left: ${inset}in; top: ${inset}in; width: ${W - SAFE_IN * 2}in; height: ${H - SAFE_IN * 2}in; padding: 0.2in 0.15in 0; }
    .front { left: ${frontX + PAD_IN}in; top: ${B + PAD_IN}in; width: ${W - PAD_IN * 2}in; height: ${H - PAD_IN * 2}in; align-items: center; text-align: center; }
    .frame { position: absolute; left: ${frontX + FRAME_IN}in; top: ${B + FRAME_IN}in; width: ${W - FRAME_IN * 2}in; height: ${H - FRAME_IN * 2}in; border: 1.75pt solid ${ink}; }
    .frame::after { content: ""; position: absolute; inset: 3.5pt; border: 0.6pt solid ${ink}; }
    .front .title { ${fontRule(fonts.coverTitle)}; ${titleInk} line-height: 1.05; margin: 0.12in 0 0.1in; }
    .front .subtitle { ${fontRule(fonts.coverSubTitle)}; ${ruleInk} line-height: 1.3; margin: 0 0.1in; }
    .front .ornament { display: flex; align-items: center; gap: 7pt; width: 46%; margin: 0.16in 0 0.18in; color: ${ink}; }
    .front .ornament::before, .front .ornament::after { content: ""; flex: 1; border-top: 0.75pt solid ${ink}; }
    .front .ornament i { width: 5pt; height: 5pt; background: ${ink}; transform: rotate(45deg); }
    .front .art-zone { flex: 1; min-height: 0; width: 100%; container-type: size; display: flex; align-items: center; justify-content: center; }
    .front .plate { background: #ffffff; border: 0.75pt solid ${ink}; border-radius: 6pt; padding: 0.14in; display: flex; }
    .front .plate img { display: block; width: min(100cqw - 0.3in, (100cqh - 0.3in) * ${round(artRatio, 4)}); height: auto; }
    .front .byline { ${fontRule(fonts.coverBylines)}; ${ruleInk} line-height: 1.4; margin-top: 0.16in; }
    .back .blurb { ${fontRule(fonts.body)}; ${ruleInk} font-size: ${Math.max(fonts.body.sizePt, Math.round(W * 1.45 * 2) / 2)}pt; line-height: 1.5; max-height: ${spec.barcode.yIn - inset - 0.75}in; overflow: hidden; }
    .back .blurb p { margin: 0 0 0.12in; }
    .back .blurb p.lead { ${fontRule(fonts.coverSubTitle)}; ${ruleInk} font-size: ${Math.max(13, Math.round(W * 2.3))}pt; line-height: 1.3; margin-bottom: 0.18in; }
    .back .blurb p.list-head { margin-bottom: 0.05in; font-weight: 700; }
    .back .blurb ul { margin: 0 0 0.14in; padding: 0; list-style: none; }
    .back .blurb li { position: relative; padding-left: 1.1em; margin: 0 0 0.04in; }
    .back .blurb li::before { content: ""; position: absolute; left: 0.2em; top: 0.55em; width: 0.36em; height: 0.36em; background: ${ink}; transform: rotate(45deg); }
    .back .back-plate { margin: 0.08in auto 0; background: #ffffff; border: 0.75pt solid ${ink}; border-radius: 6pt; padding: 0.08in; display: flex; }
    .back .back-plate img { max-height: ${round(H * 0.2, 2)}in; max-width: ${round(W * 0.4, 2)}in; object-fit: contain; }
    .back .foot { position: absolute; left: 0.15in; bottom: 0; width: ${W - SAFE_IN * 2 - BARCODE.w - 0.45}in; }
    .back .tagline { ${fontRule(fonts.quote)}; ${ruleInk} font-size: ${Math.max(11, Math.round(W * 1.7))}pt; font-style: italic; line-height: 1.3; margin-bottom: 0.08in; text-wrap: balance; }
    .back .imprint { ${fontRule(fonts.footer)}; ${ruleInk} font-size: 8pt; letter-spacing: 0.08em; text-transform: uppercase; }
    .spine { position: absolute; left: ${B + W}in; top: 0; width: ${S}in; height: ${spec.heightIn}in; display: flex; align-items: center; justify-content: center; }
    .spine span { writing-mode: vertical-rl; white-space: nowrap; ${fontRule(fonts.coverTitle)}; ${ruleInk} -webkit-text-stroke: 0; font-size: ${spec.spineText.sizePt ?? 8}pt; max-height: ${H - 1}in; overflow: hidden; }
    .guides .g { position: absolute; pointer-events: none; }
    .guides .trim { outline: 1px dashed #e11d48; }
    .guides .fold { border-left: 1px dashed #2563eb; border-right: 1px dashed #2563eb; }
    .guides .safe { outline: 1px dotted #16a34a; }
    .guides .barcode { border: 1px dashed #e11d48; background: rgba(255,255,255,0.85); display: flex; align-items: center; justify-content: center; font: 10px system-ui, sans-serif; color: #e11d48; }
    @media print { body { background: none; } .toolbar, .guides { display: none !important; } .wrap { margin: 0; } }
  </style>
</head>
<body>
  <div class="toolbar">
    <div><strong>${esc(book.title)}</strong> — KDP cover ${spec.widthIn} × ${spec.heightIn} in • ${spec.pages} pages • spine ${spec.spineIn} in • ${esc(spec.spineText.reason)}</div>
    <div title="Browsers round PDF sizes to 1/60in. For a PDF at the exact KDP size run: studio.py pdf <bookId> --cover">${opts.guides ? `<a href="?pages=${spec.pages}">Hide guides</a>` : `<a href="?pages=${spec.pages}&guides=1">Show guides</a>`} &nbsp; <button onclick="window.print()">Save as PDF</button></div>
  </div>
  <div class="wrap">
    <div class="panel back">
      <div class="blurb">${renderBlurb(blurb) || (opts.guides ? `<p style="opacity:.5">Add Back Cover Text on the Cover page.</p>` : "")}</div>
      ${backArt ? `<div class="back-plate"><img src="${esc(backArt)}" alt="" /></div>` : ""}
      ${tagline || publisher ? `<div class="foot">${tagline ? `<div class="tagline">${esc(tagline)}</div>` : ""}${publisher ? `<div class="imprint">${esc(publisher)}</div>` : ""}</div>` : ""}
    </div>
    <div class="spine">${spec.spineText.shown ? `<span>${esc(spineLabel)}</span>` : ""}</div>
    <div class="frame"></div>
    <div class="panel front">
      <h1 class="title">${esc(book.title)}</h1>
      ${book.subTitle ? `<div class="subtitle">${esc(book.subTitle)}</div>` : ""}
      <div class="ornament"><i></i></div>
      <div class="art-zone">${art ? `<div class="plate"><img src="${esc(art)}" alt="" /></div>` : ""}</div>
      ${book.bylines ? `<div class="byline">${esc(book.bylines).replace(/\n/g, "<br/>")}</div>` : ""}
    </div>
    ${guides}
  </div>
</body>
</html>`;
  return { html, spec };
}
