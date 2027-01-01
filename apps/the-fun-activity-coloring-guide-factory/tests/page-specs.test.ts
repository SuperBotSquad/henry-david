/**
 * Every setting on every page type works: the guard rail for src/lib/pageSpecs.ts.
 *
 * For each page type (each chapter layout, every activity with all its extra sheets switched on) a page
 * is filled with EVERY setting that exists: a unique marker in each text field and data field, and an
 * image in each of the 18 image slots. Then the print HTML and the editor preview are rendered and:
 *  - everything the page type offers must show up (print AND preview);
 *  - nothing it does not offer may show up.
 * A template change that drops a setting, or starts printing one the editor does not offer, fails here.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { getFontSizeFields, getPageSpec, getSubPageSlots, IMAGE_SLOTS, PAGE_LAYOUT_IDS, PAGE_TYPES_BY_SECTION, type SubPageView } from "@/lib/constants";
import { formatQuiz, listFormats, parseQuiz } from "@/lib/pageLists";
import { renderBookPrintHtml, type PrintBookRecord, type PrintPageRecord } from "@/server/printHtml";
import { renderCoverHtml } from "@/server/coverHtml";
import { generateCrossword, generateMaze, generateWordScramble, generateWordSearch } from "@/server/puzzles";
import { PagePreview, type ActivityPreviewTab, type StudioPage } from "@/components/PagePreview";

const img = (key: string, slot: string) => `/img/${key}--${slot}.png`;

/** Marker for each data-field setting, and which page-type capability prints it. */
function dataMarkers(key: string) {
  return {
    signOff: { value: `SIGNOFF_${key}`, offered: (x: Caps) => x.extras.has("signOff") },
    glossaryTitle: { value: `GLT_${key}`, offered: (x: Caps) => x.extras.has("glossary") },
    closingHeading: { value: `CLH_${key}`, offered: (x: Caps) => x.extras.has("closing") },
    closingBody: { value: `CLB_${key}`, offered: (x: Caps) => x.extras.has("closing") },
    websiteNote: { value: `WEB_${key}`, offered: (x: Caps) => x.extras.has("books") },
    attribution: { value: `ATT_${key}`, offered: (x: Caps) => x.extras.has("epigraph") },
    dedication: { value: `DED_${key}`, offered: (x: Caps) => x.extras.has("epigraph") },
    acrossLabel: { value: `ACR_${key}`, offered: (x: Caps) => x.extras.has("crossword") },
    downLabel: { value: `DWN_${key}`, offered: (x: Caps) => x.extras.has("crossword") },
    instructionTitle: { value: `IT_${key}`, offered: (x: Caps) => x.sub.has("instruction") },
    instructionText: { value: `IX_${key}`, offered: (x: Caps) => x.sub.has("instruction") },
    instructionQuote: { value: `IQ_${key}`, offered: (x: Caps) => x.sub.has("instruction") },
    solutionTitle: { value: `ST_${key}`, offered: (x: Caps) => x.sub.has("solution") },
    solutionText: { value: `SX_${key}`, offered: (x: Caps) => x.sub.has("solution") },
    awardTitle: { value: `AT_${key}`, offered: (x: Caps) => x.sub.has("award") },
    awardText: { value: `AX_${key}`, offered: (x: Caps) => x.sub.has("award") },
    awardLine: { value: `AL_${key}`, offered: (x: Caps) => x.sub.has("award") },
    yourTurnTitle: { value: `YT_${key}`, offered: (x: Caps) => x.sub.has("grid_draw") },
    yourTurnText: { value: `YX_${key}`, offered: (x: Caps) => x.sub.has("grid_draw") },
  };
}
/** List-field markers (glossary, facts, books, quiz) checked as text. */
const listMarkers = (key: string) => ({
  glossary: [`GTERM_${key}`, `GDEF_${key}`],
  facts: [`FH_${key}`, `FB_${key}`],
  books: [`BT_${key}`, `BD_${key}`],
  quiz: [`QQ_${key}`, `QOPT_${key}`],
});

interface Caps {
  extras: Set<string>;
  sub: Set<SubPageView>;
}

function fullPage(key: string, section: string, pageType: string, layout: string): PrintPageRecord {
  const data: Record<string, unknown> = {};
  for (const [k, m] of Object.entries(dataMarkers(key))) data[k] = m.value;
  const L = listMarkers(key);
  data.glossary = [{ term: L.glossary[0], definition: L.glossary[1] }];
  data.facts = [{ heading: L.facts[0], body: L.facts[1] }];
  data.books = [{ title: L.books[0], description: L.books[1] }];
  data.questions = [{ question: L.quiz[0], options: ["Other", L.quiz[1]], answerIndex: 1 }];
  data.includeInstruction = true;
  data.includeAward = true;
  data.includeSolution = true;
  data.backCoverText = `BACK_${key}`;
  data.backCoverTagline = `TAG_${key}`;
  data.spineText = `SPINE_${key}`;
  if (pageType === "crossword") data.generated = generateCrossword([{ word: "TURING", clue: "Codebreaker" }, { word: "ENIAC", clue: "Tubes" }]);
  if (pageType === "word_search") data.generated = generateWordSearch(["TURING", "ENIAC"], 10);
  if (pageType === "word_scramble") data.generated = generateWordScramble(["TURING", "ENIAC"]);
  if (pageType === "maze") data.generated = generateMaze(8, 8);
  if (pageType === "draw_by_grid") data.gridSize = 5;
  if (pageType === "dots_and_boxes") Object.assign(data, { rows: 3, cols: 4 });
  if (pageType === "notebook") Object.assign(data, { notebookStyle: "lined", lineColor: "#123456" });
  return {
    id: `p-${key}`,
    section,
    pageType,
    order: 1,
    title: `TITLE_${key}`,
    subTitle: `SUB_${key}`,
    bodyText: `BODY_${key}`,
    characterQuote: `QUOTE_${key}`,
    layout,
    showQuote: true,
    showChibis: false,
    includeInToc: true,
    visible: true,
    dataJson: JSON.stringify(data),
    takes: IMAGE_SLOTS.map((s, i) => ({ id: `t-${key}-${i}`, slot: s.id, isActive: true, asset: { id: `a-${key}-${i}`, name: s.id, fileUrl: img(key, s.id), width: 3000, height: 3000 } })),
  };
}

function bookWith(page: PrintPageRecord): PrintBookRecord {
  return {
    id: "b",
    title: "BOOKTITLE",
    subTitle: null,
    theme: null,
    bookSize: "letter",
    bylineLabel: "",
    bylines: null,
    publisher: null,
    copyright: null,
    insideGutterIn: 0.75,
    outsideMarginIn: 0.55,
    topMarginIn: 0.5,
    bottomMarginIn: 0.5,
    alternatingGutters: true,
    showPageNumbers: true,
    includeToc: true,
    fontsJson: null,
    pages: [page],
  };
}

function previewHtml(page: PrintPageRecord, tabs: (ActivityPreviewTab | undefined)[]): string {
  const book = bookWith(page);
  const studioPage = { ...page, status: "draft", statusUpdatedBy: null, statusUpdatedVia: null, takes: page.takes.map((t) => ({ ...t, takeNumber: 1, label: null, rating: null, feedback: null, createdBy: null, createdVia: null, asset: { ...t.asset, sourceType: null, generatorModel: null, prompt: null, seed: null, paramsJson: null, width: 3000, height: 3000 } })) } as unknown as StudioPage;
  return tabs
    .map((tab) =>
      renderToStaticMarkup(
        createElement(PagePreview, { book, page: studioPage, allPages: [studioPage], showGuides: false, spreadMode: true, showSolution: false, activityTab: tab, zoom: 1 })
      )
    )
    .join("\n");
}

/** Visible text only (attributes such as alt="" are not "printed"). */
const textOf = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<title>[\s\S]*?<\/title>/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&#39;|&quot;|&amp;/g, " ");

interface Case {
  key: string;
  section: string;
  pageType: string;
  layout: string;
}

const cases: Case[] = [];
for (const [section, types] of Object.entries(PAGE_TYPES_BY_SECTION)) {
  for (const t of types) {
    if (section === "chapter") for (const layout of PAGE_LAYOUT_IDS) cases.push({ key: `${t.id}_${layout}`, section, pageType: t.id, layout });
    else cases.push({ key: `${section}_${t.id}`, section, pageType: t.id, layout: "spread_text_left" });
  }
}

describe("every setting on every page type reaches the print and the preview (and nothing else does)", () => {
  it.each(cases)("$key", ({ key, section, pageType, layout }) => {
    const spec = getPageSpec(pageType, section, layout);
    const caps: Caps = { extras: new Set(spec.extras), sub: new Set(spec.subPages) };
    const page = fullPage(key, section, pageType, layout);
    const book = bookWith(page);

    // Print (the cover page's KDP fields and back-cover art print on the KDP full-wrap cover).
    let print = renderBookPrintHtml(book);
    if (pageType === "cover") print += renderCoverHtml(book).html;
    // Preview: every tab of the page (the activity's extra sheets each have their own).
    const tabs: (ActivityPreviewTab | undefined)[] =
      section === "activity"
        ? [pageType === "draw_by_grid" ? "grid_ref" : "puzzle", ...spec.subPages.map((v) => v as ActivityPreviewTab)]
        : [undefined];
    const preview = previewHtml(page, tabs);

    const outputs: [string, string][] = [
      ["print", print],
      ["preview", preview],
    ];
    const allowedSlots = new Set([...spec.slots, ...spec.subPages.flatMap((v) => getSubPageSlots(v))].map((s) => s.id));

    for (const [where, html] of outputs) {
      const text = textOf(html);
      const problems: string[] = [];
      for (const s of IMAGE_SLOTS) {
        // The cover's Back Cover Art prints on the KDP cover only; the editor preview shows the interior page.
        if (where === "preview" && pageType === "cover" && s.id === "character") continue;
        const shown = html.includes(img(key, s.id));
        if (allowedSlots.has(s.id) && !shown) problems.push(`offered slot ${s.id} does not show`);
        if (!allowedSlots.has(s.id) && shown) problems.push(`slot ${s.id} shows but is not offered`);
      }
      const expectText = (marker: string, offered: boolean, label: string) => {
        const shown = text.includes(marker);
        if (offered && !shown) problems.push(`offered ${label} does not show`);
        if (!offered && shown) problems.push(`${label} shows but is not offered`);
      };
      expectText(`TITLE_${key}`, spec.title === "printed", "title");
      expectText(`SUB_${key}`, spec.subtitle, "subtitle");
      expectText(`BODY_${key}`, spec.body, "body");
      expectText(`QUOTE_${key}`, spec.quote, "quote");
      for (const [field, m] of Object.entries(dataMarkers(key))) expectText(m.value, m.offered(caps), field);
      const L = listMarkers(key);
      for (const m of L.glossary) expectText(m, caps.extras.has("glossary"), "glossary");
      for (const m of L.facts) expectText(m, caps.extras.has("facts"), "facts");
      for (const m of L.books) expectText(m, caps.extras.has("books"), "books");
      for (const m of L.quiz) expectText(m, caps.extras.has("quiz"), "quiz questions");
      if (where === "print") {
        for (const m of [`BACK_${key}`, `TAG_${key}`]) expectText(m, caps.extras.has("coverKdp"), "KDP cover text");
      }
      expect(problems, `${where}: ${problems.join("; ")}`).toEqual([]);
    }

    // Number / style settings change what prints.
    if (pageType === "draw_by_grid") expect((print.match(/class="dbg-cell"/g) || []).length).toBe(2 * 5 * 5);
    if (pageType === "dots_and_boxes") expect((print.match(/<circle /g) || []).length).toBe(3 * 4);
    if (pageType === "notebook") expect(print).toContain("#123456");
  });

  it("covers every page type and every chapter layout", () => {
    const types = new Set(cases.map((c) => c.pageType));
    for (const list of Object.values(PAGE_TYPES_BY_SECTION)) for (const t of list) expect(types.has(t.id)).toBe(true);
    expect(cases.filter((c) => c.section === "chapter").length).toBe(PAGE_LAYOUT_IDS.length);
    expect(types.has("copyright")).toBe(false);
  });
});

describe("the running footer shows on every sheet in the preview, the same as in print", () => {
  it.each(cases.filter((c) => c.pageType !== "cover"))("$key", ({ key, section, pageType, layout }) => {
    const spec = getPageSpec(pageType, section, layout);
    const page = fullPage(key, section, pageType, layout);
    const book = { ...bookWith(page), fontsJson: JSON.stringify({ runningFooterEnabled: true, runningFooterText: "RFOOT" }) };
    const count = (html: string) => (html.match(/RFOOT/g) || []).length;
    const tabs: (ActivityPreviewTab | undefined)[] =
      section === "activity" ? [pageType === "draw_by_grid" ? "grid_ref" : "puzzle", ...spec.subPages.map((v) => v as ActivityPreviewTab)] : [undefined];
    const previewOf = (tab: ActivityPreviewTab | undefined) => {
      const studioPage = { ...page, status: "draft", takes: [] } as unknown as StudioPage;
      return renderToStaticMarkup(createElement(PagePreview, { book, page: studioPage, allPages: [studioPage], showGuides: false, spreadMode: true, showSolution: false, activityTab: tab, zoom: 1 }));
    };
    for (const tab of tabs) expect(count(previewOf(tab)), `${key} ${tab ?? "page"}`).toBeGreaterThan(0);
    const printed = renderBookPrintHtml(book);
    expect(count(textOf(printed))).toBeGreaterThan(0);
  });
});

describe("Page (the normal page, e.g. copyright)", () => {
  it("is a standard page: the same settings, images and font sizes as the other plain front/back matter pages", () => {
    const { pageType: _a, ...page } = getPageSpec("plain", "back_matter");
    const { pageType: _b, ...standard } = getPageSpec("acknowledgments", "back_matter");
    expect(page).toEqual(standard);
    expect(getFontSizeFields("plain", "back_matter", null)).toEqual(getFontSizeFields("acknowledgments", "back_matter", null));
    for (const section of ["front_matter", "back_matter"]) {
      const spec = getPageSpec("plain", section);
      expect(spec.title).toBe("printed");
      expect(spec.subtitle && spec.body && spec.quote).toBe(true);
      expect(spec.slots.map((s) => s.id)).toEqual(["main", "chibiLeft", "chibiRight", "character"]);
      expect(spec.extras).toEqual([]);
      expect(getFontSizeFields("plain", section, null).map((f) => f.key)).toEqual(["titleSizePt", "subTitleSizePt", "bodySizePt", "quoteSizePt"]);
    }
  });

  it("prints its title between the accents, then the picture, then the text exactly as typed (blank lines push it down)", () => {
    const page = fullPage("pl", "front_matter", "plain", "single_text");
    page.bodyText = "\n\n\nCopyright \u00a9 2026 Someone.";
    const html = renderBookPrintHtml(bookWith(page));
    const sheet = html.slice(html.indexOf("TITLE_pl"));
    expect(html.indexOf(img("pl", "chibiLeft"))).toBeLessThan(html.indexOf("TITLE_pl"));
    expect(sheet.indexOf(img("pl", "chibiRight"))).toBeGreaterThan(-1);
    expect(sheet.indexOf(img("pl", "main"))).toBeLessThan(sheet.indexOf("Copyright"));
    expect((sheet.match(/class="body-gap"/g) || []).length).toBe(3);
    expect(html).not.toContain("plain-page");
  });
});

describe("list settings edited as text", () => {
  it("round-trips glossary, facts and books", () => {
    const g = listFormats.glossary.fromText("Bot | A program\n\nSkill | A tool | with a bar\nLonely");
    expect(g).toEqual([
      { term: "Bot", definition: "A program" },
      { term: "Skill", definition: "A tool | with a bar" },
      { term: "Lonely", definition: "" },
    ]);
    expect(listFormats.glossary.fromText(listFormats.glossary.toText(g))).toEqual(g);
    expect(listFormats.facts.toText([{ title: "Old", text: "alias keys" }])).toBe("Old | alias keys");
    expect(listFormats.books.fromText("A | b")).toEqual([{ title: "A", description: "b" }]);
  });

  it("round-trips quiz questions and reports problems", () => {
    const qs = [
      { question: "Who wove with cards?", options: ["Babbage", "Jacquard", "Turing"], answerIndex: 1, explanation: "Punched cards." },
      { question: "Two?", options: ["1", "2"], answerIndex: 0 },
    ];
    const text = formatQuiz(qs);
    expect(text).toContain("*B: Jacquard");
    expect(parseQuiz(text)).toEqual({ questions: qs, problems: [] });
    const bad = parseQuiz("Only a question\n\nQ: Two options\nA: x\nB: y");
    expect(bad.questions).toHaveLength(1);
    expect(bad.problems.length).toBe(2);
  });
});
