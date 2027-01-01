/** The REST API keeps pages honest: valid page types, valid layouts, and only image slots that print. */
import { NextRequest } from "next/server";
import { afterAll, describe, expect, it } from "vitest";
import sharp from "sharp";
import { prisma } from "@/lib/prisma";
import { migrateRetiredPages } from "@/server/migrations";
import { POST as createProject } from "@/app/api/projects/route";
import { DELETE as deleteProject } from "@/app/api/projects/[projectId]/route";
import { POST as createBook } from "@/app/api/projects/[projectId]/books/route";
import { POST as createPage } from "@/app/api/books/[bookId]/pages/route";
import { PATCH as updatePage } from "@/app/api/pages/[pageId]/route";
import { POST as stageTake } from "@/app/api/pages/[pageId]/takes/route";
import { POST as uploadMedia } from "@/app/api/media/route";
import { POST as editMedia } from "@/app/api/media/[assetId]/edit/route";
import { GET as preflightRoute } from "@/app/api/books/[bookId]/preflight/route";

const agent = { "x-agent-id": "henry-david" };
const p = <T extends Record<string, string>>(v: T) => ({ params: Promise.resolve(v) });
const req = (url: string, method: string, body?: unknown) =>
  new NextRequest(url, { method, headers: { "content-type": "application/json", ...agent }, body: body !== undefined ? JSON.stringify(body) : undefined });

describe("page rules over the API", () => {
  let projectId = "";
  let bookId = "";
  let assetId = "";
  afterAll(async () => {
    if (projectId) await deleteProject(new NextRequest(`http://localhost/api/projects/${projectId}`, { method: "DELETE" }), p({ projectId }));
    await prisma.$disconnect();
  });

  const addPage = async (body: Record<string, unknown>) => createPage(req(`http://localhost/api/books/${bookId}/pages`, "POST", body), p({ bookId }));
  const stage = async (pageId: string, slot: string) => stageTake(req(`http://localhost/api/pages/${pageId}/takes`, "POST", { assetId, slot, isActive: true }), p({ pageId }));

  it("sets up a book and an image", async () => {
    projectId = (await (await createProject(req("http://localhost/api/projects", "POST", { title: "Rules" }))).json()).project.id;
    bookId = (await (await createBook(req(`http://localhost/api/projects/${projectId}/books`, "POST", { title: "Rules Book", bookSize: "trade" }), p({ projectId }))).json()).book.id;
    const png = await sharp({ create: { width: 64, height: 64, channels: 3, background: { r: 0, g: 0, b: 0 } } }).png().toBuffer();
    const fd = new FormData();
    fd.append("file", new File([new Uint8Array(png)], "dot.png", { type: "image/png" }));
    fd.append("projectId", projectId);
    assetId = (await (await uploadMedia(new NextRequest("http://localhost/api/media", { method: "POST", headers: agent, body: fd }))).json()).asset.id;
    expect(assetId).toBeTruthy();
  });

  it("refuses page types that do not belong to the section, and bad layouts", async () => {
    const bad = await addPage({ section: "chapter", pageType: "crossword", title: "X" });
    expect(bad.status).toBe(400);
    expect((await bad.json()).error).toMatch(/not a page type of section "chapter". Valid: chapter/);
    const unknown = await addPage({ section: "front_matter", pageType: "banana", title: "X" });
    expect(unknown.status).toBe(400);
    const layout = await addPage({ section: "chapter", pageType: "chapter", title: "X", layout: "sideways" });
    expect(layout.status).toBe(400);
    expect((await layout.json()).error).toMatch(/layout "sideways"/);
  });

  it("stores the retired Copyright Page type as a Plain Page", async () => {
    const res = await addPage({ section: "front_matter", pageType: "copyright", title: "Copyright", bodyText: "(c) 2026" });
    expect(res.status).toBe(201);
    expect((await res.json()).page.pageType).toBe("plain");
  });

  it("accepts only image slots the page prints, with a message that lists them", async () => {
    const toc = (await (await addPage({ section: "front_matter", pageType: "toc", title: "Contents" })).json()).page;
    const refused = await stage(toc.id, "main");
    expect(refused.status).toBe(400);
    expect((await refused.json()).error).toBe('Slot "main" does not print on a toc page. Slots that print here: chibiLeft, chibiRight, footer.');
    expect((await stage(toc.id, "footer")).status).toBe(201);

    const quiz = (await (await addPage({ section: "activity", pageType: "quiz", title: "Quiz" })).json()).page;
    expect((await stage(quiz.id, "solutionArt")).status).toBe(201); // its Solution sheet's slot
    expect((await stage(quiz.id, "yourTurnLeft")).status).toBe(400); // Draw by Grid only

    // A chapter's slots follow its layout.
    const ch = (await (await addPage({ section: "chapter", pageType: "chapter", title: "Ch", layout: "single_text" })).json()).page;
    expect((await stage(ch.id, "main")).status).toBe(400);
    expect((await stage(ch.id, "character")).status).toBe(201);

    // The image editor's "stage on page" follows the same rule.
    const edit = await editMedia(req(`http://localhost/api/media/${assetId}/edit`, "POST", { grayscale: true, stageOnPageId: toc.id, slot: "decor1" }), p({ assetId }));
    expect(edit.status).toBe(400);
  });

  it("changes a page's type over PATCH, refuses a wrong section, and the preflight flags images left behind", async () => {
    const page = (await (await addPage({ section: "back_matter", pageType: "wish_you_were_here", title: "Wish", bodyText: "Hi" })).json()).page;
    expect((await stage(page.id, "decor1")).status).toBe(201);
    expect((await stage(page.id, "chibiLeft")).status).toBe(400); // the stamps page has no accents
    const wrong = await updatePage(req(`http://localhost/api/pages/${page.id}`, "PATCH", { pageType: "toc" }), p({ pageId: page.id }));
    expect(wrong.status).toBe(400);
    const ok = await updatePage(req(`http://localhost/api/pages/${page.id}`, "PATCH", { pageType: "plain" }), p({ pageId: page.id }));
    expect(ok.status).toBe(200);
    expect((await ok.json()).page.pageType).toBe("plain");
    const retired = await updatePage(req(`http://localhost/api/pages/${page.id}`, "PATCH", { section: "front_matter", pageType: "copyright" }), p({ pageId: page.id }));
    expect((await retired.json()).page).toMatchObject({ section: "front_matter", pageType: "plain" });
    const badLayout = await updatePage(req(`http://localhost/api/pages/${page.id}`, "PATCH", { layout: "nope" }), p({ pageId: page.id }));
    expect(badLayout.status).toBe(400);

    const pf = await (await preflightRoute(new NextRequest(`http://localhost/api/books/${bookId}/preflight`), p({ bookId }))).json();
    const stray = pf.checks.find((c: { id: string }) => c.id === "image_not_printed");
    // A Page has no stamps, so the stamp left behind is flagged ...
    expect(stray.items.some((i: string) => i.startsWith("Wish / "))).toBe(true);
    // ... and DPI / colour checks cover only images that print.
    expect(pf.images.every((i: { pageTitle: string }) => i.pageTitle !== "Wish")).toBe(true);
  });

  it("accepts null for optional fields, as the studio CLI sends them", async () => {
    const res = await createBook(req(`http://localhost/api/projects/${projectId}/books`, "POST", { title: "Nulls", subTitle: null, theme: null, defaultLayout: "single_text", includeStarterPages: false }), p({ projectId }));
    expect(res.status).toBe(201);
    const badLayout = await createBook(req(`http://localhost/api/projects/${projectId}/books`, "POST", { title: "Bad", defaultLayout: "sideways" }), p({ projectId }));
    expect(badLayout.status).toBe(400);
    const toc = (await (await addPage({ section: "front_matter", pageType: "toc", title: "Contents 2" })).json()).page;
    const staged = await stageTake(req(`http://localhost/api/pages/${toc.id}/takes`, "POST", { assetId, slot: "footer", label: null, isActive: true }), p({ pageId: toc.id }));
    expect(staged.status).toBe(201);
  });

  it("keeps saving older pages whose stored type or layout predates the checks", async () => {
    const old = await prisma.page.create({ data: { bookId, section: "front_matter", pageType: "about", order: 80, title: "Old About", layout: "legacy_layout" } });
    const save = await updatePage(req(`http://localhost/api/pages/${old.id}`, "PATCH", { title: "Old About 2", layout: "legacy_layout", data: { x: 1 } }), p({ pageId: old.id }));
    expect(save.status).toBe(200);
    const fix = await updatePage(req(`http://localhost/api/pages/${old.id}`, "PATCH", { section: "back_matter" }), p({ pageId: old.id }));
    expect(fix.status).toBe(200);
  });

  it("gives a page made or switched to the retired Copyright type the copyright look", async () => {
    const made = (await (await addPage({ section: "front_matter", pageType: "copyright", title: "C2", bodyText: "(c)", data: null })).json()).page;
    expect(JSON.parse(made.dataJson)).toEqual({ bodySizePt: 8.5 });
    const other = (await (await addPage({ section: "front_matter", pageType: "how_to", title: "H", data: { bodySizePt: 11 } })).json()).page;
    const switched = await (await updatePage(req(`http://localhost/api/pages/${other.id}`, "PATCH", { pageType: "copyright" }), p({ pageId: other.id }))).json();
    expect(switched.page.pageType).toBe("plain");
    expect(JSON.parse(switched.page.dataJson)).toEqual({ bodySizePt: 11 });
  });

  it("warns about list content on a page type that does not print it", async () => {
    await addPage({ section: "back_matter", pageType: "congratulations", title: "Case Closed", data: { closingHeading: "Bye", glossary: [] } });
    const pf = await (await preflightRoute(new NextRequest(`http://localhost/api/books/${bookId}/preflight`), p({ bookId }))).json();
    const c = pf.checks.find((x: { id: string }) => x.id === "content_not_printed");
    expect(c.items).toEqual(["Case Closed / closingHeading (prints only on fun_facts pages)"]);
  });

  it("converts pages of a retired type left in the database, keeping their small text", async () => {
    const page = await prisma.page.create({
      data: { bookId, section: "front_matter", pageType: "copyright", order: 99, title: "Old Copyright", bodyText: "(c)", layout: "single_text" },
    });
    const broken = await prisma.page.create({
      data: { bookId, section: "front_matter", pageType: "copyright", order: 98, title: "Null data", layout: "single_text", dataJson: "null" },
    });
    expect(await migrateRetiredPages()).toBe(2);
    const after = await prisma.page.findUniqueOrThrow({ where: { id: page.id } });
    expect(after.pageType).toBe("plain");
    expect(JSON.parse(after.dataJson!)).toEqual({ bodySizePt: 8.5 });
    expect(JSON.parse((await prisma.page.findUniqueOrThrow({ where: { id: broken.id } })).dataJson!)).toEqual({ bodySizePt: 8.5 });
    expect(await migrateRetiredPages()).toBe(0);
  });
});
