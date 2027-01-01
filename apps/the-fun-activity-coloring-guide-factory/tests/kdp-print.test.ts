import { NextRequest } from "next/server";
import { afterAll, describe, expect, it } from "vitest";
import sharp from "sharp";
import { prisma } from "@/lib/prisma";
import { crosswordSvg, mazeSvg, notebookLineColor, smartQuotes, wordSearchSvg } from "@/lib/printArt";
import { generateCrossword, generateMaze, generateWordSearch } from "@/server/puzzles";
import { kdpMinGutter, printedLongEdge, slotPrintBox } from "@/server/preflight";
import { coverSpec, renderBlurb } from "@/server/coverHtml";
import { applyImageEdits } from "@/server/storage";
import { renderBookPrintHtml, type PrintBookRecord } from "@/server/printHtml";
import { POST as createProject } from "@/app/api/projects/route";
import { DELETE as deleteProject } from "@/app/api/projects/[projectId]/route";
import { POST as createBook } from "@/app/api/projects/[projectId]/books/route";
import { POST as createPage } from "@/app/api/books/[bookId]/pages/route";
import { GET as preflightRoute } from "@/app/api/books/[bookId]/preflight/route";
import { POST as printPrepRoute } from "@/app/api/books/[bookId]/print-prep/route";
import { GET as coverRoute } from "@/app/api/books/[bookId]/cover/route";
import { POST as uploadMedia } from "@/app/api/media/route";
import { POST as stageTake } from "@/app/api/pages/[pageId]/takes/route";

const agent = { "x-agent-id": "henry-david" };
const p = <T extends Record<string, string>>(v: T) => ({ params: Promise.resolve(v) });
const req = (url: string, method: string, body?: unknown) =>
  new NextRequest(url, { method, headers: { "content-type": "application/json", ...agent }, body: body !== undefined ? JSON.stringify(body) : undefined });

/** Any hex colour in the SVG must be a neutral grey/black/white (r = g = b). */
function onlyNeutralColours(svg: string) {
  for (const m of svg.match(/#[0-9a-f]{6}\b/gi) ?? []) {
    const [r, g, b] = [1, 3, 5].map((i) => m.slice(i, i + 2).toLowerCase());
    if (!(r === g && g === b)) return m;
  }
  return null;
}

describe("back-cover copy and the copyright Page", () => {
  it("renders a lead paragraph, real bullet lists and bold text", () => {
    const html = renderBlurb("Hook line.\n\nInside:\n\u2022 One **two**\n- Three\n\nClosing.");
    expect(html).toContain('<p class="lead">Hook line.</p>');
    expect(html).toContain('<p class="list-head">Inside:</p><ul><li>One <strong>two</strong></li><li>Three</li></ul>');
    expect(html).toContain("<p>Closing.</p>");
    expect(renderBlurb("<script>")).not.toContain("<script>");
  });

  it("prints an old Copyright Page as a normal Page (its title prints) and draws checkboxes in body text", () => {
    const book = {
      id: "b", title: "T", subTitle: null, bylines: null, publisher: null, copyright: null, bookSize: "trade",
      showPageNumbers: true, gutterIn: 0.5, fontsJson: null,
      pages: [
        { id: "c", title: "Copyright", subTitle: null, bodyText: "Copyright \u00a9 2026 Someone.", characterQuote: null, section: "front_matter", pageType: "copyright", layout: "single_text", order: 1, showQuote: false, showChibis: false, includeInToc: false, visible: true, dataJson: null, takes: [] },
        { id: "d", title: "Check", subTitle: null, bodyText: "[ ] First item", characterQuote: null, section: "chapter", pageType: "chapter", layout: "single_text", order: 2, showQuote: false, showChibis: false, includeInToc: true, visible: true, dataJson: null, takes: [] },
      ],
    } as unknown as PrintBookRecord;
    const html = renderBookPrintHtml(book);
    expect(html).not.toContain("plain-page");
    expect(html).toContain("Copyright \u00a9 2026 Someone.");
    expect(html).toMatch(/<h[12][^>]*>Copyright<\/h[12]>/);
    expect(html).toContain('<div class="body-line cb-line"><span class="cb"></span> First item</div>');
  });
});

describe("print artwork is black & white and KDP-safe", () => {
  it("crossword: answer squares only, no solid blocks, answers shown only on the solution", () => {
    const cw = generateCrossword([
      { word: "TURING", clue: "Codebreaker" },
      { word: "ENIAC", clue: "Vacuum tubes" },
      { word: "TOKEN", clue: "Chunk of text" },
    ])!;
    const puzzle = crosswordSvg(cw, false, { width: "3in", font: "Inter" });
    const solution = crosswordSvg(cw, true, { width: "3in", font: "Inter" });
    const squares = cw.grid.flat().filter((c) => c !== null).length;
    expect((puzzle.match(/<rect /g) || []).length).toBe(squares);
    expect(puzzle).not.toMatch(/>T</);
    expect(solution).toMatch(/>T</);
    expect(onlyNeutralColours(puzzle + solution)).toBeNull();
  });

  it("word search solution outlines every word; maze has START/FINISH and a grey (not red) path", () => {
    const ws = generateWordSearch(["AGENT", "SKILL", "PROMPT"], 10)!;
    const sol = wordSearchSvg(ws, true, { width: "4in", font: "Inter" });
    expect((sol.match(/rx="/g) || []).length).toBe(ws.words.length + 1); // + the frame
    expect(sol).not.toMatch(/fef08a|yellow/i);
    const maze = generateMaze(8, 8);
    const m = mazeSvg(maze, true, { width: "100%", font: "Inter" });
    expect(m).toContain("START");
    expect(m).toContain("FINISH");
    expect(m).not.toMatch(/dc2626|red/i);
    expect(onlyNeutralColours(sol + m)).toBeNull();
  });

  it("curly quotes, and faint notebook lines are darkened", () => {
    expect(smartQuotes(`"Hi," it's 'fine'`)).toBe("\u201CHi,\u201D it\u2019s \u2018fine\u2019");
    expect(notebookLineColor("#cbd5e1")).toBe("#6b7280");
    expect(notebookLineColor("#9CA3AF")).toBe("#6b7280");
    expect(notebookLineColor(undefined)).toBe("#6b7280");
    expect(notebookLineColor("#333333")).toBe("#333333");
    expect(notebookLineColor("red; background:url(x)")).toBe("#6b7280");
  });
});

describe("KDP numbers", () => {
  it("gutter minimums by page count", () => {
    expect(kdpMinGutter(56)).toBe(0.375);
    expect(kdpMinGutter(151)).toBe(0.5);
    expect(kdpMinGutter(828)).toBe(0.875);
  });

  it("cover wrap size matches KDP's formula (B&W, white paper)", () => {
    const a = coverSpec("letter", 50);
    expect(a.spineIn).toBeCloseTo(0.1126, 4);
    expect(a.widthIn).toBeCloseTo(17.3626, 4);
    expect(a.heightIn).toBe(11.25);
    expect(a.spineText.shown).toBe(false);
    const b = coverSpec("trade", 56);
    expect(b.widthIn).toBeCloseTo(12.3761, 4);
    expect(b.heightIn).toBe(9.25);
    expect(b.barcode).toMatchObject({ widthIn: 2, heightIn: 1.2 });
    expect(b.barcode.xIn + 2).toBeCloseTo(0.125 + 6 - 0.25, 4); // 0.25in from the spine
    expect(coverSpec("trade", 80).spineText.shown).toBe(false); // allowed, but too thin for 7pt
    expect(coverSpec("trade", 140).spineText.shown).toBe(true);
  });

  it("printed size of an image = fitted into its frame", () => {
    const frame = slotPrintBox({ pageType: "chapter", section: "chapter" }, "main", { w: 7.15, h: 9.75 }, false);
    expect(printedLongEdge(frame, 1024, 1024)).toBeCloseTo(7.0, 1); // square art limited by the width
    expect(slotPrintBox({ pageType: "chapter", section: "chapter" }, "chibiLeft", { w: 4.75, h: 7.75 }, true)).toEqual({ w: 0.62, h: 0.62 });
  });
});

describe("print prep images", () => {
  it("upscales, greyscales and whitens a near-white background", async () => {
    // pale grey (252) square with a coloured blob
    const src = await sharp({ create: { width: 100, height: 100, channels: 3, background: { r: 252, g: 252, b: 252 } } })
      .composite([{ input: await sharp({ create: { width: 30, height: 30, channels: 3, background: { r: 200, g: 40, b: 40 } } }).png().toBuffer(), left: 35, top: 35 }])
      .png()
      .toBuffer();
    const out = await applyImageEdits(src, { upscaleTo: 400, grayscale: true, whiten: 245 });
    expect(out.width).toBe(400);
    expect(out.steps).toEqual(["upscale(100->400px)", "grayscale", "whiten(>=245)"]);
    expect((await sharp(out.buffer).metadata()).channels).toBe(1); // stored as a single grey channel
    const { data } = await sharp(out.buffer).toColourspace("b-w").raw().toBuffer({ resolveWithObject: true });
    expect(data[0]).toBe(255); // corner: was 252, now paper white
    expect(data[200 * 400 + 200]).toBeLessThan(200); // the blob is still dark
  });
});

describe("pre-flight, print prep and cover over the API", () => {
  let projectId = "";
  afterAll(async () => {
    if (projectId) await deleteProject(new NextRequest(`http://localhost/api/projects/${projectId}`, { method: "DELETE" }), p({ projectId }));
    await prisma.$disconnect();
  });

  it("flags low-res colour art, fixes it with print prep, and builds the cover", async () => {
    projectId = (await (await createProject(req("http://localhost/api/projects", "POST", { title: "KDP" }))).json()).project.id;
    const book = (await (await createBook(req(`http://localhost/api/projects/${projectId}/books`, "POST", { title: "KDP Book", bookSize: "trade" }), p({ projectId }))).json()).book;
    const page = (await (await createPage(req(`http://localhost/api/books/${book.id}/pages`, "POST", { section: "chapter", pageType: "chapter", title: "One", bodyText: "Text" }), p({ bookId: book.id }))).json()).page;
    const png = await sharp({ create: { width: 512, height: 512, channels: 3, background: { r: 250, g: 250, b: 250 } } })
      .composite([{ input: await sharp({ create: { width: 100, height: 100, channels: 3, background: { r: 20, g: 90, b: 220 } } }).png().toBuffer(), left: 200, top: 200 }])
      .png()
      .toBuffer();
    const fd = new FormData();
    fd.append("file", new File([new Uint8Array(png)], "art.png", { type: "image/png" }));
    fd.append("projectId", projectId);
    const asset = (await (await uploadMedia(new NextRequest("http://localhost/api/media", { method: "POST", headers: agent, body: fd }))).json()).asset;
    await stageTake(req(`http://localhost/api/pages/${page.id}/takes`, "POST", { assetId: asset.id, slot: "main", isActive: true }), p({ pageId: page.id }));

    const pf = await (await preflightRoute(new NextRequest(`http://localhost/api/books/${book.id}/preflight`), p({ bookId: book.id }))).json();
    const ids = pf.checks.map((c: { id: string; level: string }) => `${c.id}:${c.level}`);
    expect(ids).toContain("image_dpi:error");
    expect(ids).toContain("image_colour:warning");
    expect(ids).toContain("page_count:error"); // 3 pages < 24
    expect(pf.images[0]).toMatchObject({ slot: "main", colour: true });

    const dry = await (await printPrepRoute(req(`http://localhost/api/books/${book.id}/print-prep`, "POST", { dryRun: true }), p({ bookId: book.id }))).json();
    expect(dry.images).toHaveLength(1);
    expect(dry.images[0].reasons).toEqual(expect.arrayContaining(["colour"]));

    const prep = await printPrepRoute(req(`http://localhost/api/books/${book.id}/print-prep`, "POST", {}), p({ bookId: book.id }));
    expect(prep.status).toBe(201);
    const prepared = (await prep.json()).prepared[0];
    expect(prepared.width).toBeGreaterThanOrEqual(pf.images[0].neededPx);
    const takes = await prisma.take.findMany({ where: { pageId: page.id, slot: "main" }, orderBy: { takeNumber: "asc" } });
    expect(takes).toHaveLength(2); // original kept
    expect(takes[1]).toMatchObject({ isActive: true, assetId: prepared.assetId });
    expect(takes[0].isActive).toBe(false);

    const pf2 = await (await preflightRoute(new NextRequest(`http://localhost/api/books/${book.id}/preflight`), p({ bookId: book.id }))).json();
    expect(pf2.checks.find((c: { id: string }) => c.id === "image_dpi").level).toBe("ok");
    expect(pf2.checks.find((c: { id: string }) => c.id === "image_colour").level).toBe("ok");
    const again = await (await printPrepRoute(req(`http://localhost/api/books/${book.id}/print-prep`, "POST", { dryRun: true }), p({ bookId: book.id }))).json();
    expect(again.images).toHaveLength(0); // idempotent

    const cover = await (await coverRoute(new NextRequest(`http://localhost/api/books/${book.id}/cover?format=json&pages=56`), p({ bookId: book.id }))).json();
    expect(cover.cover.widthIn).toBeCloseTo(12.3761, 4);
    const coverHtml = await (await coverRoute(new NextRequest(`http://localhost/api/books/${book.id}/cover?pages=56`), p({ bookId: book.id }))).text();
    expect(coverHtml).toContain(".wrap { position: relative; width: 12.3761in; height: 9.25in;"); // artwork at the exact KDP size
    expect(coverHtml).toContain(`@page { size: ${Math.ceil(12.3761 * 60) / 60}in 9.25in`); // page rounded UP to Chrome's 1/60in grid
  });

  it("page numbers sit on the outside edge, away from the trim", () => {
    const html = renderBookPrintHtml({
      id: "b", title: "T", subTitle: null, theme: null, bookSize: "trade", bylineLabel: "", bylines: null, publisher: null, copyright: null,
      insideGutterIn: 0.75, outsideMarginIn: 0.5, topMarginIn: 0.5, bottomMarginIn: 0.5, alternatingGutters: true, showPageNumbers: true, includeToc: false,
      fontsJson: JSON.stringify({ runningFooterEnabled: true, runningFooterText: "Footer" }),
      pages: [1, 2].map((n) => ({ id: `p${n}`, section: "chapter", pageType: "chapter", order: n, title: `C${n}`, subTitle: null, bodyText: "x", characterQuote: null, layout: "single_text", showQuote: false, showChibis: false, includeInToc: true, visible: true, dataJson: null, takes: [] })),
    } as PrintBookRecord);
    expect(html).toMatch(/\.running-footer \{\s*position: absolute;\s*bottom: 0\.35in/);
    // page 1 (right-hand): number last; page 2 (left-hand): number first
    expect(html).toContain('<span class="rf-num"></span><span class="rf-text">Footer</span><span class="rf-num">1</span>');
    expect(html).toContain('<span class="rf-num">2</span><span class="rf-text">Footer</span><span class="rf-num"></span>');
  });
});
