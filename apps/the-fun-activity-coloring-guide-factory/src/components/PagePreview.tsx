"use client";

import { useEffect, useRef, useState } from "react";
import { splitBodyBlocks, splitInline } from "@/lib/bodyText";
import { buildGoogleFontsHref, buildLocalFontFaceCss, genericBlocks, getBookSizeSpec, getPageSpec, normalizePageType, parseBookFonts, QUOTE_PUZZLE_TYPES, solutionSuffix, textOr, type FontStyleConfig } from "@/lib/constants";
import type { CrosswordGenerated, MazeGenerated, WordScrambleItem, WordSearchGenerated } from "@/server/puzzles";
import { crosswordSvg, DEFAULT_PUZZLE_INSTRUCTIONS, mazeSvg, notebookLineColor, solutionReserveIn, wordSearchSvg } from "@/lib/printArt";

export interface StudioTake {
  id: string;
  slot: string;
  takeNumber: number;
  label: string | null;
  isActive: boolean;
  rating: string | null;
  feedback: string | null;
  createdBy: string | null;
  createdVia: string | null;
  asset: {
    id: string;
    name: string;
    fileUrl: string;
    sourceType: string | null;
    generatorModel: string | null;
    prompt: string | null;
    seed: string | null;
    paramsJson: string | null;
    width: number | null;
    height: number | null;
  };
}

export interface StudioPage {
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
  status: string;
  statusUpdatedBy: string | null;
  statusUpdatedVia: string | null;
  takes: StudioTake[];
}

export interface StudioBookMeta {
  title: string;
  subTitle: string | null;
  bookSize: string;
  bylineLabel: string;
  bylines: string | null;
  publisher: string | null;
  copyright: string | null;
  showPageNumbers: boolean;
  includeToc?: boolean;
  insideGutterIn?: number;
  outsideMarginIn?: number;
  topMarginIn?: number;
  bottomMarginIn?: number;
  fontsJson?: string | null;
}

const DPI = 96;

function getActiveImg(page: StudioPage, slot = "main"): string | null {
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

function printFontCss(cfg: FontStyleConfig): React.CSSProperties {
  const stroke = cfg.strokeWidthPx ?? 0;
  return {
    fontFamily: `"${cfg.family}", Georgia, sans-serif`,
    fontSize: `${cfg.sizePt}pt`,
    fontWeight: cfg.weight,
    color: cfg.hollowFill ? "#ffffff" : "#111827",
    WebkitTextStroke: stroke > 0 ? `${stroke}px ${cfg.strokeColor || "#000000"}` : undefined,
  };
}

function TitleHeader({
  title,
  chibiLeft,
  chibiRight,
  showEmptySlots,
  showDivider,
  compact,
  style,
}: {
  title: string;
  chibiLeft: string | null;
  chibiRight: string | null;
  showEmptySlots: boolean;
  showDivider: boolean;
  compact?: boolean;
  style: React.CSSProperties;
}) {
  const showLeft = Boolean(chibiLeft) || showEmptySlots;
  const showRight = Boolean(chibiRight) || showEmptySlots;
  const boxCls = compact ? "w-[60px] h-[60px]" : "w-[90px] h-[90px]";

  return (
    <div
      className={`flex items-center justify-between ${compact ? "gap-2.5 pb-1.5 mb-2.5" : "gap-4 pb-2 mb-4"} ${showDivider ? "border-b-2 border-gray-900" : ""
        }`}
    >
      {showLeft ? (
        <div
          className={`${boxCls} shrink-0 flex items-center justify-center rounded ${chibiLeft ? "" : "border border-dashed border-blue-300 bg-blue-50/40 text-[10px] text-blue-500 text-center leading-tight"
            }`}
          title="Left Accent slot (chibiLeft)"
        >
          {chibiLeft ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={chibiLeft} alt="Left Accent" className="max-w-full max-h-full object-contain" />
          ) : (
            <span>Left<br />Art</span>
          )}
        </div>
      ) : (
        <div className="w-2 shrink-0" />
      )}

      <h2 className="flex-1 text-center leading-tight" style={style}>
        {title.replace(/ \u2014 /g, "\u00a0\u2014 ")}
      </h2>

      {showRight ? (
        <div
          className={`${boxCls} shrink-0 flex items-center justify-center rounded ${chibiRight ? "" : "border border-dashed border-blue-300 bg-blue-50/40 text-[10px] text-blue-500 text-center leading-tight"
            }`}
          title="Right Accent slot (chibiRight)"
        >
          {chibiRight ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={chibiRight} alt="Right Accent" className="max-w-full max-h-full object-contain" />
          ) : (
            <span>Right<br />Art</span>
          )}
        </div>
      ) : (
        <div className="w-2 shrink-0" />
      )}
    </div>
  );
}

function QuoteBlock({
  quote,
  characterImg,
  quoteStyle,
  showEmptySlot,
  cfg,
}: {
  quote: string;
  characterImg: string | null;
  quoteStyle: "borderless" | "boxed";
  showEmptySlot: boolean;
  cfg: FontStyleConfig;
}) {
  if (quoteStyle === "borderless") {
    return (
      <div className="mt-5 flex flex-col items-center text-center gap-3">
        <div className="italic text-gray-900 leading-snug whitespace-pre-wrap" style={printFontCss(cfg)}>
          {quote}
        </div>
        {(characterImg || showEmptySlot) && (
          <div
            className={`h-[155px] w-[200px] flex items-center justify-center rounded overflow-hidden ${characterImg ? "" : "border border-dashed border-blue-300 bg-blue-50/40 text-xs text-blue-500"
              }`}
            title="Character / Quote Art slot (character)"
          >
            {characterImg ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={characterImg} alt="Character" className="max-w-full max-h-full object-contain" />
            ) : (
              <span>Character Art</span>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mt-5 flex items-center gap-4 border-2 border-gray-900 rounded-xl px-5 py-3.5 bg-gray-50">
      {(characterImg || showEmptySlot) && (
        <div
          className={`w-[74px] h-[74px] shrink-0 rounded flex items-center justify-center overflow-hidden ${characterImg ? "bg-white border border-gray-200" : "border border-dashed border-blue-300 bg-blue-50/40 text-[11px] text-blue-500 text-center leading-tight"
            }`}
          title="Character / Quote Art slot (character)"
        >
          {characterImg ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={characterImg} alt="Character" className="max-w-full max-h-full object-contain" />
          ) : (
            <span>Char<br />Art</span>
          )}
        </div>
      )}
      <div className="italic text-gray-800 flex-1 whitespace-pre-wrap" style={printFontCss(cfg)}>
        {quote}
      </div>
    </div>
  );
}

function PrintSheet({
  widthPx,
  heightPx,
  padTop,
  padRight,
  padBottom,
  padLeft,
  showGuides,
  pageNum,
  side,
  runningFooter,
  footerFont,
  children,
}: {
  widthPx: number;
  heightPx: number;
  padTop: number;
  padRight: number;
  padBottom: number;
  padLeft: number;
  showGuides: boolean;
  pageNum?: number;
  side?: "left" | "right";
  runningFooter?: string | null;
  footerFont?: FontStyleConfig;
  children: React.ReactNode;
}) {
  return (
    <div
      className="relative bg-white border border-gray-300 book-page-shadow flex flex-col overflow-hidden shrink-0"
      style={{
        width: widthPx,
        height: heightPx,
        paddingTop: padTop,
        paddingRight: padRight,
        paddingBottom: padBottom + 24,
        paddingLeft: padLeft,
      }}
    >
      {showGuides && (
        <div
          className="pointer-events-none absolute border border-dashed border-blue-400/55"
          style={{ top: padTop, right: padRight, bottom: padBottom, left: padLeft }}
          title="KDP Safe Margin & Gutter Guide"
        />
      )}
      <div className="relative z-10 flex-1 flex flex-col overflow-hidden">{children}</div>
      {runningFooter ? (
        <div
          className="absolute bottom-5 left-12 right-12 border-t border-gray-300 pt-1.5 flex items-center justify-between text-gray-600"
          style={footerFont ? printFontCss(footerFont) : { fontSize: "9pt" }}
        >
          <span className="w-8" />
          <span className="truncate text-center flex-1">{runningFooter}</span>
          <span className="w-8 text-right">{pageNum ?? ""}</span>
        </div>
      ) : (
        pageNum !== undefined && (
          <span
            className="absolute bottom-5 text-gray-600"
            style={{
              ...(footerFont ? printFontCss(footerFont) : { fontSize: "10pt" }),
              ...(side === "left" ? { left: padLeft } : { right: padRight }),
            }}
          >
            {pageNum}
          </span>
        )
      )}
    </div>
  );
}

function RichBodyText({
  text,
  alignClass,
  style,
  emptyLabel = "No body text yet.",
}: {
  text?: string | null;
  alignClass: string;
  style: React.CSSProperties;
  emptyLabel?: string;
}) {
  if (!text) {
    return <p className="text-gray-400 italic">{emptyLabel}</p>;
  }
  const blocks = splitBodyBlocks(text);
  return (
    <div className={`leading-[1.7] text-gray-800 space-y-3.5 flex-1 ${alignClass}`} style={style}>
      {blocks.map((b, bIdx) => {
        // Extra blank lines add one line of space each (same rule as print).
        if (b.kind === "gap") return <div key={bIdx} style={{ height: "1.7em", marginTop: 0 }} />;
        const lines = b.lines;
        const hasForm = lines.some((l) => /_{3,}/.test(l) || /\[\s\]/.test(l));
        if (!hasForm) {
          return (
            <p key={bIdx} className="whitespace-pre-wrap">
              {splitInline(lines.join("\n")).map((r, rIdx) => (r.bold ? <strong key={rIdx}>{r.text}</strong> : <span key={rIdx}>{r.text}</span>))}
            </p>
          );
        }
        return (
          <div key={bIdx} className="flex flex-col gap-2 text-left">
            {lines.map((rawLine, lIdx) => {
              const line = rawLine.replace(/\[\s\]/g, "☐");
              const trimmed = line.trim();
              if (/^_{3,}$/.test(trimmed)) {
                return <div key={lIdx} className="w-full border-b border-gray-600 h-[21px]" />;
              }
              if (/_{3,}/.test(line)) {
                const parts = line.split(/(_{3,})/);
                return (
                  <div key={lIdx} className="flex items-baseline gap-1.5 w-full leading-snug">
                    {parts.map((part, pIdx) => {
                      if (/^_{3,}$/.test(part)) {
                        return <span key={pIdx} className="flex-1 min-w-[36px] border-b border-gray-600 h-[1.05em]" />;
                      }
                      const clean = part.trim();
                      if (!clean) return null;
                      return (
                        <span key={pIdx} className="font-semibold whitespace-nowrap">
                          {clean}
                        </span>
                      );
                    })}
                  </div>
                );
              }
              return (
                <div key={lIdx} className="leading-snug font-semibold text-gray-900">
                  {line}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

export type ActivityPreviewTab = "instruction" | "puzzle" | "solution" | "award" | "grid_ref" | "grid_draw";

export function PagePreview({
  book,
  page: pageProp,
  allPages,
  showGuides,
  spreadMode,
  showSolution,
  activityTab,
  zoom,
}: {
  book: StudioBookMeta;
  page: StudioPage;
  allPages: StudioPage[];
  showGuides: boolean;
  spreadMode: boolean;
  showSolution: boolean;
  activityTab?: ActivityPreviewTab;
  zoom: number | "fit";
}) {
  // Retired page types preview as their replacement (an old "copyright" page shows as a plain page), same as print.
  const page: StudioPage = { ...pageProp, pageType: normalizePageType(pageProp.pageType) };
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerSize, setContainerSize] = useState({ w: 800, h: 650 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => setContainerSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const spec = getBookSizeSpec(book.bookSize);
  const isCompact = spec.widthIn <= 6.5;
  const sheetW = Math.round(spec.widthIn * DPI);
  const sheetH = Math.round(spec.heightIn * DPI);
  const padTop = Math.round((book.topMarginIn ?? 0.5) * DPI);
  const padBottom = Math.round((book.bottomMarginIn ?? 0.5) * DPI);
  const padOut = Math.round((book.outsideMarginIn ?? 0.55) * DPI);
  const padIn = Math.round((book.insideGutterIn ?? 0.75) * DPI);
  // Same puzzle sizing as the print HTML (src/server/printHtml.ts), in preview pixels.
  const boxW = spec.widthIn - (book.outsideMarginIn ?? 0.55) - (book.insideGutterIn ?? 0.75);
  const boxH = spec.heightIn - (book.topMarginIn ?? 0.5) - (book.bottomMarginIn ?? 0.5) - 0.25;

  const fonts = parseBookFonts(book.fontsJson);
  const googleHref = buildGoogleFontsHref(fonts);

  useEffect(() => {
    if (!googleHref) return;
    const id = "book-factory-dynamic-fonts";
    let link = document.getElementById(id) as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement("link");
      link.id = id;
      link.rel = "stylesheet";
      document.head.appendChild(link);
    }
    if (link.href !== googleHref) link.href = googleHref;
  }, [googleHref]);

  // Uploaded (local) fonts: @font-face rules pointing at the font files in the media library.
  const localFontCss = buildLocalFontFaceCss(fonts);
  useEffect(() => {
    const id = "book-factory-local-fonts";
    let style = document.getElementById(id) as HTMLStyleElement | null;
    if (!localFontCss) {
      style?.remove();
      return;
    }
    if (!style) {
      style = document.createElement("style");
      style.id = id;
      document.head.appendChild(style);
    }
    if (style.textContent !== localFontCss) style.textContent = localFontCss;
  }, [localFontCss]);

  const data = parseData(page.dataJson);
  const mainImg = getActiveImg(page, "main") || getActiveImg(page, "cover");
  const chibiLeft = getActiveImg(page, "chibiLeft");
  const chibiRight = getActiveImg(page, "chibiRight");
  const characterImg = getActiveImg(page, "character");
  const decor1 = getActiveImg(page, "decor1");
  const decor2 = getActiveImg(page, "decor2");
  const decor3 = getActiveImg(page, "decor3");
  const decor4 = getActiveImg(page, "decor4");
  const footerImg = getActiveImg(page, "footer");
  const instrLeft = getActiveImg(page, "instructionLeft");
  const instrRight = getActiveImg(page, "instructionRight");
  const instrChar = getActiveImg(page, "instructionCharacter");
  const turnLeft = getActiveImg(page, "yourTurnLeft");
  const turnRight = getActiveImg(page, "yourTurnRight");
  const solLeft = getActiveImg(page, "solutionLeft");
  const solRight = getActiveImg(page, "solutionRight");
  const solArt = getActiveImg(page, "solutionArt");
  const solNote = textOr(data.solutionText, "");

  const showEmptyAccents = showGuides && page.showChibis;
  const showDivider = fonts.showTitleDivider !== false;
  const quoteStyle = fonts.quoteStyle || "boxed";
  const bodyAlign = fonts.bodyAlignment === "center" ? "text-center" : "text-left";
  const footerText = fonts.runningFooterEnabled
    ? fonts.runningFooterText?.trim() || `${book.title} ${book.subTitle || ""}`.trim()
    : null;
  const bodySizeOverride =
    typeof data.bodySizePt === "number" && Number.isFinite(data.bodySizePt) && data.bodySizePt >= 6 && data.bodySizePt <= 120
      ? data.bodySizePt
      : null;
  const titleSizeOverride =
    typeof data.titleSizePt === "number" && Number.isFinite(data.titleSizePt) && data.titleSizePt >= 6 && data.titleSizePt <= 120
      ? data.titleSizePt
      : null;
  const quoteSizeOverride =
    typeof data.quoteSizePt === "number" && Number.isFinite(data.quoteSizePt) && data.quoteSizePt >= 6 && data.quoteSizePt <= 120
      ? data.quoteSizePt
      : null;
  const bodyStyle = printFontCss({ ...fonts.body, sizePt: bodySizeOverride ?? fonts.body.sizePt });
  const quoteFontCfg = { ...fonts.quote, sizePt: quoteSizeOverride ?? fonts.quote.sizePt };
  const tocEntrySize =
    typeof data.tocEntrySizePt === "number" && Number.isFinite(data.tocEntrySizePt) && data.tocEntrySizePt >= 6 && data.tocEntrySizePt <= 120
      ? data.tocEntrySizePt
      : null;
  const ptOf = (key: string): number | null => {
    const v = data[key];
    return typeof v === "number" && Number.isFinite(v) && v >= 6 && v <= 120 ? v : null;
  };
  /** Book font for a text area, with that area's own per-page size override applied. */
  const sized = (cfg: FontStyleConfig, key: string) => printFontCss({ ...cfg, sizePt: ptOf(key) ?? cfg.sizePt });
  const sizeStyle = (key: string): React.CSSProperties => (ptOf(key) ? { fontSize: `${ptOf(key)}pt` } : {});
  const withTitleSize = (cfg: FontStyleConfig) => printFontCss({ ...cfg, sizePt: titleSizeOverride ?? cfg.sizePt });

  const activeTab: ActivityPreviewTab =
    activityTab || (showSolution ? "solution" : page.pageType === "draw_by_grid" ? "grid_ref" : "puzzle");
  const isSolutionView = activeTab === "solution";
  const solReserve = isSolutionView ? solutionReserveIn({ art: Boolean(solArt), note: Boolean(solNote), compact: isCompact }) : 0;

  const isTwoPageSpread =
    spreadMode &&
    ((page.section === "chapter" &&
      page.layout !== "single_text" &&
      page.layout !== "single_image") ||
      (page.section === "activity" &&
        page.pageType === "draw_by_grid" &&
        activeTab !== "instruction" &&
        activeTab !== "award"));

  const gapPx = 16;
  const naturalW = isTwoPageSpread ? sheetW * 2 + gapPx : sheetW;
  const naturalH = sheetH;

  const fitScale = Math.min(
    Math.max(0.25, (containerSize.w - 40) / naturalW),
    Math.max(0.25, (containerSize.h - 40) / naturalH),
    1
  );
  const scale = zoom === "fit" ? fitScale : zoom;
  const scaledW = Math.round(naturalW * scale);
  const scaledH = Math.round(naturalH * scale);

  const renderContent = () => {
    // 1. COVER
    if (page.pageType === "cover") {
      const hasDecor = Boolean(decor1 || decor2 || decor3 || decor4);
      return (
        <PrintSheet widthPx={sheetW} heightPx={sheetH} padTop={padTop} padRight={padOut} padBottom={padBottom} padLeft={padOut} showGuides={showGuides}>
          <div className="flex-1 flex flex-col items-center justify-between text-center py-2">
            <div className="w-full space-y-2">
              <TitleHeader
                title={book.title}
                chibiLeft={chibiLeft}
                chibiRight={chibiRight}
                showEmptySlots={showEmptyAccents}
                showDivider={false}
                style={sized(fonts.coverTitle, "titleSizePt")}
              />
              {book.subTitle && (
                <p style={sized(fonts.coverSubTitle, "coverSubTitleSizePt")} className="leading-snug">
                  {book.subTitle}
                </p>
              )}
              {book.bylines && (
                <div style={sized(fonts.coverBylines, "coverBylineSizePt")} className="pt-2 whitespace-pre-wrap leading-snug">
                  <div>{book.bylineLabel}</div>
                  <div>{book.bylines}</div>
                </div>
              )}
            </div>

            <div className="flex-1 w-full my-4 grid grid-cols-[1.4fr_2.2fr_1.4fr] items-center gap-4 overflow-hidden">
              <div className="flex flex-col items-center justify-around h-full gap-5">
                {decor1 && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={decor1} alt="" className="max-h-[155px] max-w-full object-contain" />
                )}
                {decor3 && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={decor3} alt="" className="max-h-[155px] max-w-full object-contain" />
                )}
              </div>
              <div className={`h-full flex items-center justify-center p-2 ${!hasDecor && !mainImg ? "col-span-3 border-2 border-dashed border-gray-200 rounded" : ""}`}>
                {mainImg ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={mainImg} alt="Cover" className="max-h-[340px] max-w-full object-contain" />
                ) : (
                  <span className="text-sm text-gray-400">Cover Hero Art (main)</span>
                )}
              </div>
              <div className="flex flex-col items-center justify-around h-full gap-5">
                {decor2 && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={decor2} alt="" className="max-h-[155px] max-w-full object-contain" />
                )}
                {decor4 && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={decor4} alt="" className="max-h-[155px] max-w-full object-contain" />
                )}
              </div>
            </div>

            <div className="text-gray-700 space-y-1" style={{ ...bodyStyle, fontSize: `${ptOf("coverFooterSizePt") ?? 10}pt` }}>
              {book.publisher && <div>{book.publisher}</div>}
              {book.copyright && <div>{book.copyright}</div>}
            </div>
          </div>
        </PrintSheet>
      );
    }

    // 2. TOC
    if (page.pageType === "toc") {
      const tocItems = allPages.filter((p) => p.visible && p.includeInToc && p.section !== "front_matter" && p.pageType !== "wish_you_were_here");
      const leaderClass =
        fonts.tocLeaderStyle === "none"
          ? ""
          : fonts.tocLeaderStyle === "dashed"
            ? "border-b border-dashed border-gray-400"
            : "border-b border-dotted border-gray-400";
      return (
        <PrintSheet widthPx={sheetW} heightPx={sheetH} padTop={padTop} padRight={padOut} padBottom={padBottom} padLeft={padIn} showGuides={showGuides} pageNum={book.showPageNumbers ? 3 : undefined} side="right" runningFooter={footerText} footerFont={fonts.footer}>
          <TitleHeader
            title={page.title || "Table of Contents"}
            chibiLeft={chibiLeft}
            chibiRight={chibiRight}
            showEmptySlots={showEmptyAccents}
            showDivider={showDivider}
            compact={isCompact}
            style={withTitleSize(fonts.tocTitle)}
          />
          {book.includeToc === false && (
            <p className="text-center text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1 mb-2">
              Not printed: &ldquo;Include Table of Contents&rdquo; is off in Book Settings.
            </p>
          )}
          <div className="space-y-1.5 mt-2 flex-1" style={printFontCss({ ...fonts.tocEntry, sizePt: tocEntrySize ?? fonts.tocEntry.sizePt })}>
            {tocItems.length === 0 ? (
              <p className="text-gray-400 text-center italic">Add chapters or activities to populate the TOC automatically.</p>
            ) : (
              tocItems.map((item, idx) => (
                <div key={item.id} className="flex items-baseline gap-2">
                  <span className="text-gray-900">{item.title}</span>
                  <span className={`flex-1 ${leaderClass}`} />
                  <span className="text-gray-600">{idx * 2 + 5}</span>
                </div>
              ))
            )}
          </div>
          {footerImg && (
            <div className="mt-3 flex justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={footerImg} alt="TOC Footer" className="max-h-24 object-contain" />
            </div>
          )}
        </PrintSheet>
      );
    }

    // 3. EPIGRAPH
    if (page.pageType === "epigraph") {
      const attribution = typeof data.attribution === "string" ? data.attribution : "";
      const dedication = typeof data.dedication === "string" ? data.dedication : "";
      const epQuotePt = quoteSizeOverride ?? 22;
      const epAttrPt = ptOf("attributionSizePt") ?? Math.round(epQuotePt * (18 / 22) * 2) / 2;
      const epDedPt = ptOf("dedicationSizePt") ?? Math.round(epQuotePt * (20 / 22) * 2) / 2;
      return (
        <PrintSheet widthPx={sheetW} heightPx={sheetH} padTop={padTop} padRight={padOut} padBottom={padBottom} padLeft={padIn} showGuides={showGuides} pageNum={book.showPageNumbers ? 4 : undefined} side="right" runningFooter={footerText} footerFont={fonts.footer}>
          <div className="flex-1 flex flex-col items-center justify-center text-center gap-6 px-10">
            <div style={{ ...printFontCss(fonts.quote), fontSize: `${epQuotePt}pt` }} className="italic whitespace-pre-wrap">
              {page.characterQuote || page.bodyText || "Enter an epigraph quote..."}
            </div>
            {attribution && (
              <div style={{ ...printFontCss(fonts.quote), fontSize: `${epAttrPt}pt` }} className="w-full text-right pr-6 whitespace-pre-wrap">
                {attribution}
              </div>
            )}
            {dedication && (
              <div style={{ ...printFontCss(fonts.quote), fontSize: `${epDedPt}pt` }} className="mt-4 whitespace-pre-wrap">
                {dedication}
              </div>
            )}
            {mainImg && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={mainImg} alt="" className="max-h-[180px] object-contain mt-3" />
            )}
            {characterImg && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={characterImg} alt="" className="max-h-[180px] object-contain" />
            )}
          </div>
        </PrintSheet>
      );
    }

    // 4. CHAPTER / SPREAD
    if (page.section === "chapter") {
      const textSheet = (
        <PrintSheet widthPx={sheetW} heightPx={sheetH} padTop={padTop} padRight={padIn} padBottom={padBottom} padLeft={padOut} showGuides={showGuides} pageNum={book.showPageNumbers ? page.order * 2 : undefined} side="left" runningFooter={footerText} footerFont={fonts.footer}>
          {page.layout === "single_text" ? (
            <TitleHeader
              title={page.title}
              chibiLeft={chibiLeft}
              chibiRight={chibiRight}
              showEmptySlots={showEmptyAccents}
              showDivider={showDivider}
              compact={isCompact}
              style={withTitleSize(fonts.heading)}
            />
          ) : (
            <h2 className={`text-center pb-2 mb-4 ${showDivider ? "border-b-2 border-gray-900" : ""}`} style={withTitleSize(fonts.heading)}>
              {page.title}
            </h2>
          )}
          {page.subTitle && (
            <div className="text-center text-gray-600 mb-4 whitespace-pre-wrap" style={sized(fonts.body, "subTitleSizePt")}>{page.subTitle}</div>
          )}
          <RichBodyText text={page.bodyText} alignClass={bodyAlign} style={bodyStyle} />
          {page.showQuote && page.characterQuote && (
            <QuoteBlock quote={page.characterQuote} characterImg={characterImg} quoteStyle={quoteStyle} showEmptySlot={showGuides} cfg={quoteFontCfg} />
          )}
        </PrintSheet>
      );

      const imageSheet = (
        <PrintSheet widthPx={sheetW} heightPx={sheetH} padTop={padTop} padRight={padOut} padBottom={padBottom} padLeft={padIn} showGuides={showGuides} pageNum={book.showPageNumbers ? page.order * 2 + 1 : undefined} side="right" runningFooter={footerText} footerFont={fonts.footer}>
          <TitleHeader
            title={page.title}
            chibiLeft={chibiLeft}
            chibiRight={chibiRight}
            showEmptySlots={showEmptyAccents}
            showDivider={false}
            style={sized(fonts.chapterImageTitle, "titleSizePt")}
          />
          <div className="flex-1 border-[3px] border-gray-900 flex items-center justify-center p-2 overflow-hidden bg-white">
            {mainImg ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={mainImg} alt={page.title} className="max-h-full max-w-full object-contain" />
            ) : (
              <div className="text-center text-sm text-gray-400 px-6">
                Illustration slot empty.<br />Stage a take or pick from the Media Library.
              </div>
            )}
          </div>
        </PrintSheet>
      );

      if (page.layout === "single_text") return textSheet;
      if (page.layout === "single_image") return imageSheet;
      if (!spreadMode) return textSheet;

      return (
        <div className="flex items-stretch" style={{ gap: gapPx }}>
          {page.layout === "spread_image_left" ? (
            <>
              {imageSheet}
              {textSheet}
            </>
          ) : (
            <>
              {textSheet}
              {imageSheet}
            </>
          )}
        </div>
      );
    }

    // 5. ACTIVITIES
    if (page.section === "activity") {
      // Instruction Page preview tab
      if (activeTab === "instruction") {
        const instTitle = String(data.instructionTitle || page.title);
        // Same rule as print: the page's own text / quote is the fallback only where this type offers them.
        const ownSpec = getPageSpec(page.pageType, page.section, page.layout);
        const instText = typeof data.instructionText === "string" ? data.instructionText : ownSpec.body ? page.bodyText || "" : "";
        const instQuote = typeof data.instructionQuote === "string" ? data.instructionQuote : ownSpec.quote ? page.characterQuote || "" : "";
        return (
          <PrintSheet widthPx={sheetW} heightPx={sheetH} padTop={padTop} padRight={padOut} padBottom={padBottom} padLeft={padIn} showGuides={showGuides} pageNum={book.showPageNumbers ? page.order * 2 : undefined} side="right" runningFooter={footerText} footerFont={fonts.footer}>
            <TitleHeader
              title={instTitle}
              chibiLeft={instrLeft}
              chibiRight={instrRight}
              showEmptySlots={showEmptyAccents}
              showDivider={showDivider}
              style={sized(fonts.activityTitle, "instructionTitleSizePt")}
            />
            <div className={`flex-1 whitespace-pre-wrap mt-4 ${bodyAlign}`} style={sized(fonts.body, "instructionTextSizePt")}>
              {instText || <span className="text-gray-400 italic">No instruction text yet.</span>}
            </div>
            {instQuote && (
              <div className="mt-6 flex flex-col items-center gap-3 text-center">
                <div className="whitespace-pre-wrap" style={sized(fonts.quote, "instructionQuoteSizePt")}>{instQuote}</div>
                {instrChar && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={instrChar} alt="Character" className="max-h-[150px] object-contain" />
                )}
              </div>
            )}
          </PrintSheet>
        );
      }

      // Award Certificate preview tab
      if (activeTab === "award") {
        const awardImg = getActiveImg(page, "award");
        const awardTitle = textOr(data.awardTitle, "CERTIFICATE OF ACHIEVEMENT");
        const awardText = textOr(data.awardText, `Awarded for completing ${page.title}`);
        return (
          <PrintSheet widthPx={sheetW} heightPx={sheetH} padTop={padTop} padRight={padOut} padBottom={padBottom} padLeft={padIn} showGuides={showGuides} pageNum={book.showPageNumbers ? page.order : undefined} side="right" runningFooter={footerText} footerFont={fonts.footer}>
            <div className="flex-1 flex flex-col">
              <div className={`flex-1 w-full border-4 border-double border-gray-900 ${isCompact ? "p-7" : "p-10"} text-center flex flex-col items-center justify-between gap-4`}>
                <h2 style={sized(fonts.activityTitle, "awardTitleSizePt")}>{awardTitle}</h2>
                {awardImg && (
                  <div className="flex-1 flex items-center justify-center w-full min-h-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={awardImg} alt="Award" className={`${isCompact ? "max-h-[270px]" : "max-h-[345px]"} max-w-[85%] object-contain`} />
                  </div>
                )}
                <p className="whitespace-pre-wrap" style={sized(fonts.body, "awardTextSizePt")}>{awardText}</p>
                <div className="mt-4 text-sm font-sans text-gray-800 whitespace-pre-wrap" style={sizeStyle("awardLineSizePt")}>
                  {textOr(data.awardLine, "Presented to: _____________________________")}
                </div>
              </div>
            </div>
          </PrintSheet>
        );
      }

      // Draw by Grid — True 2-Page Opposing Spread (Left: Reference Grid, Right: Blank Drawing Grid)
      if (page.pageType === "draw_by_grid") {
        const gridSize = Math.max(3, Math.min(12, Number(data.gridSize ?? 6)));
        const colLabels = Array.from({ length: gridSize }, (_, i) => String.fromCharCode(65 + i));
        const rowLabels = Array.from({ length: gridSize }, (_, i) => String(i + 1));
        const cells = Array.from({ length: gridSize * gridSize });

        const renderLabeledGrid = (withImage: boolean) => (
          <div className="flex-1 flex items-center justify-center py-2">
            <div className="w-full max-w-[560px] flex flex-col gap-1">
              <div className="grid pl-6 text-center text-xs font-bold text-gray-700" style={{ gridTemplateColumns: `repeat(${gridSize}, 1fr)` }}>
                {colLabels.map((l) => <span key={l}>{l}</span>)}
              </div>
              <div className="flex items-stretch gap-1.5">
                <div className="w-4.5 grid items-center text-right text-xs font-bold text-gray-700" style={{ gridTemplateRows: `repeat(${gridSize}, 1fr)` }}>
                  {rowLabels.map((l) => <span key={l}>{l}</span>)}
                </div>
                <div className="flex-1 relative aspect-square border-2 border-gray-900 overflow-hidden bg-white">
                  {withImage && mainImg && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={mainImg} alt="Reference" className="absolute inset-0 w-full h-full object-contain" />
                  )}
                  <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${gridSize}, 1fr)` }}>
                    {cells.map((_, i) => <div key={i} className="border border-gray-900/40" />)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );

        const refSheet = (
          <PrintSheet widthPx={sheetW} heightPx={sheetH} padTop={padTop} padRight={padIn} padBottom={padBottom} padLeft={padOut} showGuides={showGuides} pageNum={book.showPageNumbers ? page.order * 2 : undefined} side="left" runningFooter={footerText} footerFont={fonts.footer}>
            <TitleHeader
              title={page.title}
              chibiLeft={chibiLeft}
              chibiRight={chibiRight}
              showEmptySlots={showEmptyAccents}
              showDivider={showDivider}
              style={withTitleSize(fonts.activityTitle)}
            />
            <p className="text-center text-gray-600 text-xs mt-1 whitespace-pre-wrap" style={bodyStyle}>
              {page.bodyText || "Study each square (A1, B1, C1...) on this reference page and copy it onto the matching square on the facing page!"}
            </p>
            {renderLabeledGrid(true)}
          </PrintSheet>
        );

        const drawSheet = (
          <PrintSheet widthPx={sheetW} heightPx={sheetH} padTop={padTop} padRight={padOut} padBottom={padBottom} padLeft={padIn} showGuides={showGuides} pageNum={book.showPageNumbers ? page.order * 2 + 1 : undefined} side="right" runningFooter={footerText} footerFont={fonts.footer}>
            <TitleHeader
              title={textOr(data.yourTurnTitle, `${page.title} — Your Turn!`)}
              chibiLeft={turnLeft}
              chibiRight={turnRight}
              showEmptySlots={showEmptyAccents}
              showDivider={showDivider}
              style={sized(fonts.activityTitle, "yourTurnTitleSizePt")}
            />
            <p className="text-center text-gray-600 text-xs mt-1 whitespace-pre-wrap" style={sized(fonts.body, "yourTurnTextSizePt")}>
              {textOr(data.yourTurnText, "Copy one square at a time to recreate the full illustration!")}
            </p>
            {renderLabeledGrid(false)}
          </PrintSheet>
        );

        if (spreadMode) {
          return (
            <div className="flex items-start" style={{ gap: gapPx }}>
              {refSheet}
              {drawSheet}
            </div>
          );
        }
        return activeTab === "grid_draw" ? drawSheet : refSheet;
      }

      return (
        <PrintSheet widthPx={sheetW} heightPx={sheetH} padTop={padTop} padRight={padOut} padBottom={padBottom} padLeft={padIn} showGuides={showGuides} pageNum={book.showPageNumbers ? page.order * 2 : undefined} side="right" runningFooter={footerText} footerFont={fonts.footer}>
          <TitleHeader
            title={isSolutionView ? textOr(data.solutionTitle, `${page.title} — ${solutionSuffix(page.pageType)}`) : page.title}
            chibiLeft={isSolutionView ? solLeft : chibiLeft}
            chibiRight={isSolutionView ? solRight : chibiRight}
            showEmptySlots={showEmptyAccents}
            showDivider={isSolutionView ? false : showDivider}
            compact={isCompact}
            style={isSolutionView ? sized(fonts.activityTitle, "solutionTitleSizePt") : withTitleSize(fonts.activityTitle)}
          />
          {isSolutionView && solNote && (
            <p className="text-center text-gray-600 text-xs mt-1 mb-2" style={sized(fonts.body, "solutionTextSizePt")}>{solNote}</p>
          )}
          {isSolutionView && solArt && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={solArt} alt="" className="max-h-40 object-contain mx-auto mb-3" />
          )}

          {!isSolutionView && DEFAULT_PUZZLE_INSTRUCTIONS[page.pageType] && (
            <p className="text-center mb-2 whitespace-pre-wrap" style={bodyStyle}>{page.bodyText?.trim() ? page.bodyText : DEFAULT_PUZZLE_INSTRUCTIONS[page.pageType]}</p>
          )}

          {page.pageType === "crossword" && Boolean(data.generated) && (() => {
            const cw = data.generated as CrosswordGenerated;
            return (
              <div className="flex-1 flex flex-col items-center justify-between">
                <div
                  className="my-3"
                  dangerouslySetInnerHTML={{
                    __html: crosswordSvg(cw, isSolutionView, {
                      width: `${Math.round(cw.width * Math.min(0.45, boxW / Math.max(1, cw.width), Math.max(1.5, boxH * (isSolutionView ? 0.7 : 0.5) - solReserve) / Math.max(1, cw.height)) * DPI)}px`,
                      font: fonts.puzzleGrid.family,
                    }),
                  }}
                />
                {!isSolutionView && <div className="w-full grid grid-cols-2 gap-6 mt-3" style={{ ...bodyStyle, fontSize: `${ptOf("puzzleTextSizePt") ?? 10.5}pt` }}>
                  <div>
                    <strong className="block mb-1">{textOr(data.acrossLabel, "ACROSS")}</strong>
                    {cw.clues.filter((c) => c.direction === "across").map((c) => (
                      <div key={`a-${c.number}`}>{c.number}. {c.clue}</div>
                    ))}
                  </div>
                  <div>
                    <strong className="block mb-1">{textOr(data.downLabel, "DOWN")}</strong>
                    {cw.clues.filter((c) => c.direction === "down").map((c) => (
                      <div key={`d-${c.number}`}>{c.number}. {c.clue}</div>
                    ))}
                  </div>
                </div>}
              </div>
            );
          })()}

          {page.pageType === "word_search" && Boolean(data.generated) && (() => {
            const ws = data.generated as WordSearchGenerated;
            const n = Math.max(1, ws.size || ws.grid.length);
            return (
              <div className="flex-1 flex flex-col items-center justify-between">
                <div
                  className="my-3"
                  dangerouslySetInnerHTML={{
                    __html: wordSearchSvg(ws, isSolutionView, { width: `${Math.round((n * Math.min(0.42, boxW / n, Math.max(1.5, boxH * 0.62 - solReserve) / n) + 0.06) * DPI)}px`, font: fonts.puzzleGrid.family }),
                  }}
                />
                {!isSolutionView && (
                  <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 font-semibold mt-3" style={{ ...bodyStyle, ...sizeStyle("puzzleTextSizePt") }}>
                    {ws.words.map((w) => (
                      <span key={w.word}>{w.word}</span>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {page.pageType === "word_scramble" && Array.isArray(data.generated) && (
            <ol className="space-y-4 text-base font-mono mt-4 flex-1" style={sizeStyle(isSolutionView ? "solutionAnswerSizePt" : "puzzleTextSizePt")}>
              {(data.generated as WordScrambleItem[]).map((it, idx) => (
                <li key={idx} className="flex justify-between border-b border-dotted border-gray-300 pb-2">
                  <span className="font-bold tracking-widest">{idx + 1}. {it.scrambled}</span>
                  <span className={isSolutionView ? "font-bold" : ""}>{isSolutionView ? it.solution : "____________________"}</span>
                </li>
              ))}
            </ol>
          )}

          {page.pageType === "maze" && Boolean(data.generated) && (
            <div
              className="relative my-2"
              style={{ flex: "1 1 0", minHeight: Math.round(1.5 * DPI), maxHeight: Math.round(boxH * (isSolutionView ? 0.8 : 0.78) * DPI) }}
              dangerouslySetInnerHTML={{
                __html: mazeSvg(data.generated as MazeGenerated, isSolutionView, {
                  width: "100%",
                  fit: true,
                  font: fonts.puzzleGrid.family,
                  labelFont: fonts.body.family,
                }),
              }}
            />
          )}

          {page.pageType === "quiz" && (() => {
            const questions = Array.isArray(data.questions)
              ? (data.questions as { question: string; options: string[]; answerIndex: number; explanation?: string }[])
              : [];
            return (
              <ol className="space-y-4 mt-2 flex-1" style={sized(fonts.body, isSolutionView ? "solutionAnswerSizePt" : "puzzleTextSizePt")}>
                {questions.map((q, idx) => (
                  <li key={idx} className="border-b border-gray-100 pb-3">
                    <div className="font-bold text-gray-900">{idx + 1}. {q.question}</div>
                    {isSolutionView ? (
                      <div className="mt-1.5 px-3 py-1.5 border border-gray-900 rounded">
                        <strong>Answer: {String.fromCharCode(65 + (q.answerIndex ?? 0))}) {q.options?.[q.answerIndex ?? 0]}</strong>
                        {q.explanation && <div className="text-xs mt-1">{q.explanation}</div>}
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-1.5 mt-1.5 text-gray-700">
                        {(q.options || []).map((opt, oIdx) => (
                          <span key={oIdx}>{String.fromCharCode(65 + oIdx)}) {opt}</span>
                        ))}
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            );
          })()}

          {page.pageType === "draw_by_grid" && (() => {
            const gridSize = Number(data.gridSize ?? 6);
            const cells = Array.from({ length: gridSize * gridSize });
            return (
              <div className="flex-1 flex flex-col justify-center gap-6">
                {page.bodyText && <p className="text-center text-gray-600 whitespace-pre-wrap" style={bodyStyle}>{page.bodyText}</p>}
                <div className="grid grid-cols-2 gap-6">
                  <div className="relative aspect-square border-2 border-gray-900 overflow-hidden bg-white">
                    {mainImg && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={mainImg} alt="Reference" className="absolute inset-0 w-full h-full object-contain" />
                    )}
                    <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${gridSize}, 1fr)` }}>
                      {cells.map((_, i) => <div key={i} className="border border-gray-900/35" />)}
                    </div>
                  </div>
                  <div className="relative aspect-square border-2 border-gray-900 bg-white">
                    <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${gridSize}, 1fr)` }}>
                      {cells.map((_, i) => <div key={i} className="border border-gray-900/35" />)}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {page.pageType === "dots_and_boxes" && (() => {
            const rows = Number(data.rows ?? 7);
            const cols = Number(data.cols ?? 7);
            const step = 44;
            const pad = 28;
            return (
              <div className="flex-1 flex flex-col justify-center">
                {page.bodyText && <p className="text-center text-gray-600 mb-4 whitespace-pre-wrap" style={bodyStyle}>{page.bodyText}</p>}
                <svg viewBox={`0 0 ${(cols - 1) * step + pad * 2} ${(rows - 1) * step + pad * 2}`} className="w-full max-h-[600px] my-auto">
                  {Array.from({ length: rows }).flatMap((_, r) =>
                    Array.from({ length: cols }).map((__, c) => (
                      <circle key={`${r}-${c}`} cx={pad + c * step} cy={pad + r * step} r="5" fill="#111827" />
                    ))
                  )}
                </svg>
              </div>
            );
          })()}

          {page.pageType === "notebook" && (() => {
            const color = notebookLineColor(data.lineColor);
            const step = Math.round((data.notebookStyle === "graph" ? 0.25 : 0.32) * DPI);
            const ruled = data.notebookStyle !== "blank";
            // Same as print: the box is cut to whole rows (and whole columns on graph paper).
            return (
              <div className="flex-1 relative" style={{ minHeight: DPI }}>
              <div
                className="rounded absolute top-0 left-0 right-0 mx-auto"
                style={{
                  boxSizing: "border-box",
                  height: ruled ? `round(down, 100%, ${step}px)` : "100%",
                  ...(data.notebookStyle === "graph" ? { width: `round(down, 100%, ${step}px)` } : {}),
                  border: `1px solid ${color}`,
                  ...(data.notebookStyle === "graph"
                    ? { backgroundImage: `linear-gradient(${color} 1px, transparent 1px), linear-gradient(90deg, ${color} 1px, transparent 1px)`, backgroundSize: `${step}px ${step}px` }
                    : data.notebookStyle === "blank"
                      ? {}
                      : { backgroundImage: `linear-gradient(transparent ${step - 1}px, ${color} ${step - 1}px)`, backgroundSize: `100% ${step}px` }),
                }}
              />
              </div>
            );
          })()}

          {QUOTE_PUZZLE_TYPES.includes(page.pageType) && page.showQuote && page.characterQuote && (
            <QuoteBlock quote={page.characterQuote} characterImg={characterImg} quoteStyle={quoteStyle} showEmptySlot={showGuides} cfg={quoteFontCfg} />
          )}
        </PrintSheet>
      );
    }

    // 6. WISH YOU WERE HERE
    if (page.pageType === "wish_you_were_here") {
      return (
        <PrintSheet widthPx={sheetW} heightPx={sheetH} padTop={padTop} padRight={padOut} padBottom={padBottom} padLeft={padOut} showGuides={showGuides} pageNum={book.showPageNumbers ? page.order : undefined} side="right" runningFooter={footerText} footerFont={fonts.footer}>
          <h2 className="text-center mb-3" style={withTitleSize(fonts.backMatterTitle)}>{page.title}</h2>
          <div className="flex-1 border-[3px] border-gray-900 flex items-center justify-center p-2 overflow-hidden bg-white">
            {mainImg ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={mainImg} alt={page.title} className="max-h-full max-w-full object-contain" />
            ) : (
              <span className="text-sm text-gray-400">Group Scene Illustration (main)</span>
            )}
          </div>
          {page.characterQuote && (
            <div className="text-right mt-3 whitespace-pre-wrap" style={printFontCss(quoteFontCfg)}>{page.characterQuote}</div>
          )}
          <div className="mt-3 flex items-end justify-between gap-4 h-[115px]">
            <div className="flex items-end gap-4">
              {[decor1, decor2, decor3, decor4].map((img, i) =>
                img ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={i} src={img} alt="" className="max-h-[105px] max-w-[105px] object-contain" />
                ) : null
              )}
            </div>
            {characterImg && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={characterImg} alt="" className="max-h-[115px] max-w-[130px] object-contain" />
            )}
          </div>
        </PrintSheet>
      );
    }

    // 7. STANDARD FRONT / BACK MATTER
    const titleFont = page.section === "back_matter" ? fonts.backMatterTitle : fonts.frontMatterTitle;
    // Each block shows only on the page type that offers it (same helper as the print).
    const { glossary, signOff, facts, otherBooks, closingHeading, closingBody, websiteNote } = genericBlocks(page.pageType, data);
    const hasClosing = Boolean(closingHeading || closingBody);
    // How To: the accents flank the Glossary heading, or the page title when there is no glossary.
    const showTitleAccents = page.pageType !== "welcome" && !(page.pageType === "how_to" && glossary.length > 0);

    return (
      <PrintSheet widthPx={sheetW} heightPx={sheetH} padTop={padTop} padRight={padOut} padBottom={padBottom} padLeft={padIn} showGuides={showGuides} pageNum={book.showPageNumbers ? page.order : undefined} side="right" runningFooter={footerText} footerFont={fonts.footer}>
        {showTitleAccents ? (
          <TitleHeader title={page.title} chibiLeft={chibiLeft} chibiRight={chibiRight} showEmptySlots={showEmptyAccents} showDivider={showDivider} compact={isCompact} style={withTitleSize(titleFont)} />
        ) : (
          <h2 className={`text-center pb-2 mb-4 ${showDivider ? "border-b-2 border-gray-900" : ""}`} style={withTitleSize(titleFont)}>
            {page.title}
          </h2>
        )}

        {page.subTitle && <div className="text-center text-gray-600 mb-3" style={sized(fonts.body, "subTitleSizePt")}>{page.subTitle}</div>}
        {mainImg && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={mainImg} alt={page.title} className="max-h-52 object-contain mx-auto mb-4" />
        )}

        <div className={`leading-[1.7] text-gray-800 space-y-4 flex-1 ${bodyAlign}`} style={bodyStyle}>
          {page.bodyText && <RichBodyText text={page.bodyText} alignClass={bodyAlign} style={bodyStyle} emptyLabel="" />}

          {facts.length > 0 && (
            <div className="space-y-3 text-left mt-3">
              {facts.map((f, i) => (
                <div key={i}>
                  <strong className="block mb-0.5">{f.heading}</strong>
                  <p>{f.body}</p>
                </div>
              ))}
            </div>
          )}

          {otherBooks.length > 0 && (
            <div className="space-y-4 text-left mt-4">
              {otherBooks.map((b, i) => (
                <div key={i}>
                  <div style={printFontCss(fonts.quote)}>{b.title}</div>
                  <p>{b.description}</p>
                </div>
              ))}
            </div>
          )}

          {websiteNote && <p className="text-center mt-6">{websiteNote}</p>}
        </div>

        {page.pageType === "welcome" && (signOff || chibiLeft || chibiRight) && (
          <div className={`${isCompact ? "my-2.5 gap-2" : "my-5 gap-4"} flex items-center justify-around`}>
            {chibiLeft && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={chibiLeft} alt="" className={`${isCompact ? "max-h-[84px]" : "max-h-[135px]"} object-contain`} />
            )}
            {signOff && <div style={{ ...printFontCss(fonts.frontMatterTitle), fontSize: `${ptOf("headingSizePt") ?? (isCompact ? 17 : 28)}pt` }}>{signOff}</div>}
            {chibiRight && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={chibiRight} alt="" className={`${isCompact ? "max-h-[84px]" : "max-h-[135px]"} object-contain`} />
            )}
          </div>
        )}

        {page.pageType === "how_to" && page.showQuote && page.characterQuote && (
          <QuoteBlock quote={page.characterQuote} characterImg={null} quoteStyle={quoteStyle} showEmptySlot={false} cfg={fonts.quote} />
        )}

        {page.pageType === "how_to" && glossary.length > 0 && (
          <div className={`${isCompact ? "mt-2.5 space-y-2" : "mt-4 space-y-3"}`}>
            <div className={`flex items-center justify-center ${isCompact ? "gap-3" : "gap-5"}`}>
              {chibiLeft && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={chibiLeft} alt="" className={`${isCompact ? "max-h-[58px]" : "max-h-[84px]"} object-contain`} />
              )}
              <div style={sized(fonts.frontMatterTitle, "headingSizePt")}>{textOr(data.glossaryTitle, "Glossary")}</div>
              {chibiRight && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={chibiRight} alt="" className={`${isCompact ? "max-h-[58px]" : "max-h-[84px]"} object-contain`} />
              )}
            </div>
            <div className={`${isCompact ? "space-y-1.5" : "space-y-2"} text-left`} style={bodyStyle}>
              {glossary.map((g, i) => (
                <div key={i} className={`grid ${isCompact ? "grid-cols-[100px_12px_1fr]" : "grid-cols-[130px_16px_1fr]"} gap-1`}>
                  <strong>{g.term}</strong>
                  <span>:</span>
                  <span>{g.definition}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {hasClosing && (
          <div className="mt-5 flex flex-col items-center text-center gap-2">
            {closingHeading && <h3 style={sized(fonts.frontMatterTitle, "headingSizePt")}>{closingHeading}</h3>}
            {closingBody && <p style={bodyStyle}>{closingBody}</p>}
            {characterImg && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={characterImg} alt="" className="max-h-[155px] object-contain mt-2" />
            )}
          </div>
        )}

        {page.pageType !== "how_to" && page.showQuote && page.characterQuote && (
          <QuoteBlock
            quote={page.characterQuote}
            characterImg={page.pageType === "welcome" || hasClosing ? null : characterImg}
            quoteStyle={quoteStyle}
            showEmptySlot={showGuides && page.pageType !== "welcome" && !hasClosing}
            cfg={quoteFontCfg}
          />
        )}
      </PrintSheet>
    );
  };

  return (
    <div ref={containerRef} className="w-full h-full overflow-auto flex items-start justify-center p-5">
      <div style={{ width: scaledW, height: scaledH, position: "relative", flexShrink: 0 }}>
        <div
          style={{
            width: naturalW,
            height: naturalH,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
          }}
        >
          {renderContent()}
        </div>
      </div>
    </div>
  );
}
