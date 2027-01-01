import { NextRequest } from "next/server";
import { afterAll, describe, expect, it } from "vitest";
import JSZip from "jszip";
import sharp from "sharp";
import { prisma } from "@/lib/prisma";
import { POST as createProject } from "@/app/api/projects/route";
import { DELETE as deleteProject } from "@/app/api/projects/[projectId]/route";
import { POST as createPersona } from "@/app/api/projects/[projectId]/personas/route";
import { POST as createBook } from "@/app/api/projects/[projectId]/books/route";
import { PATCH as updateBook } from "@/app/api/books/[bookId]/route";
import { POST as createPage } from "@/app/api/books/[bookId]/pages/route";
import { PATCH as patchPage } from "@/app/api/pages/[pageId]/route";
import { POST as undoPage } from "@/app/api/pages/[pageId]/undo/route";
import { POST as uploadMedia } from "@/app/api/media/route";
import { GET as getMediaFile } from "@/app/api/media/[assetId]/file/route";
import { POST as stageTake } from "@/app/api/pages/[pageId]/takes/route";
import { POST as createComment } from "@/app/api/comments/route";
import { GET as exportBook } from "@/app/api/books/[bookId]/export/route";
import { POST as importBook } from "@/app/api/projects/[projectId]/books/import/route";

const agent = { "x-agent-id": "henry-david" };
function req(url: string, method: string, body?: unknown, headers: Record<string, string> = {}) {
  return new NextRequest(url, {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}
const p = <T extends Record<string, string>>(v: T) => ({ params: Promise.resolve(v) });

async function newProject(title: string) {
  const res = await createProject(req("http://localhost/api/projects", "POST", { title }, agent));
  return (await res.json()).project.id as string;
}
async function importZip(projectId: string, zip: Buffer, ui = false) {
  const fd = new FormData();
  fd.append("file", new File([new Uint8Array(zip)], "backup.zip", { type: "application/zip" }));
  const res = await importBook(
    new NextRequest(`http://localhost/api/projects/${projectId}/books/import`, {
      method: "POST",
      headers: ui ? { "x-client-source": "ui" } : agent,
      body: fd,
    }),
    p({ projectId })
  );
  return { status: res.status, data: await res.json() };
}
async function fullBook(bookId: string) {
  return prisma.book.findUniqueOrThrow({
    where: { id: bookId },
    include: { persona: true, pages: { orderBy: { order: "asc" }, include: { takes: { include: { asset: true } }, comments: true } }, comments: true, pageRevisions: true },
  });
}

describe("Book backup: export ZIP -> import restores everything", () => {
  const projects: string[] = [];
  afterAll(async () => {
    for (const projectId of projects) {
      await deleteProject(new NextRequest(`http://localhost/api/projects/${projectId}`, { method: "DELETE" }), p({ projectId }));
    }
    await prisma.$disconnect();
  });

  it("moves a book between projects and machines with pages, images, persona, comments and history", async () => {
    // --- build a source book with everything in it ---------------------------
    const srcProject = await newProject("Backup Source");
    projects.push(srcProject);
    const persona = (await (await createPersona(
      req(`http://localhost/api/projects/${srcProject}/personas`, "POST", { name: "Brand", characterName: "Pip", constitution: "Kind" }, agent),
      p({ projectId: srcProject })
    )).json()).persona;
    const book = (await (await createBook(
      req(`http://localhost/api/projects/${srcProject}/books`, "POST", { title: "Backup Book", bookSize: "trade" }, agent),
      p({ projectId: srcProject })
    )).json()).book;
    await updateBook(req(`http://localhost/api/books/${book.id}`, "PATCH", { personaId: persona.id, topMarginIn: 0.7, bottomMarginIn: 0.6 }), p({ bookId: book.id }));

    const page = (await (await createPage(
      req(`http://localhost/api/books/${book.id}/pages`, "POST", { section: "chapter", pageType: "chapter", title: "Chapter One", bodyText: "Original text" }, agent),
      p({ bookId: book.id })
    )).json()).page;

    const png = await sharp({ create: { width: 40, height: 30, channels: 3, background: { r: 10, g: 200, b: 30 } } }).png().toBuffer();
    const fd = new FormData();
    fd.append("file", new File([new Uint8Array(png)], "art.png", { type: "image/png" }));
    fd.append("projectId", srcProject);
    fd.append("sourceType", "generated");
    fd.append("generatorModel", "qwen_image_t2i");
    fd.append("seed", "42");
    const asset = (await (await uploadMedia(new NextRequest("http://localhost/api/media", { method: "POST", headers: agent, body: fd }))).json()).asset;
    await stageTake(req(`http://localhost/api/pages/${page.id}/takes`, "POST", { assetId: asset.id, slot: "main", isActive: true, label: "Take 1" }, agent), p({ pageId: page.id }));

    await patchPage(req(`http://localhost/api/pages/${page.id}`, "PATCH", { bodyText: "Edited text", status: "approved" }, { "x-client-source": "ui" }), p({ pageId: page.id }));
    await createComment(req("http://localhost/api/comments", "POST", { pageId: page.id, content: "Lovely spread" }, { "x-client-source": "ui", "x-user-name": "Test User" }));
    await createComment(req("http://localhost/api/comments", "POST", { bookId: book.id, content: "Book-level note" }, agent));

    const before = await fullBook(book.id);
    expect(before.pageRevisions.length).toBeGreaterThan(0);

    // --- export --------------------------------------------------------------
    const exp = await exportBook(new NextRequest(`http://localhost/api/books/${book.id}/export?format=zip`), p({ bookId: book.id }));
    expect(exp.status).toBe(200);
    const zipBuf = Buffer.from(await exp.arrayBuffer());
    const zip = await JSZip.loadAsync(zipBuf);
    const manifest = JSON.parse(await zip.file("book.json")!.async("string"));
    expect(manifest.format).toBe("facgf-book-backup");
    expect(manifest.version).toBe(2);
    expect(manifest.assets).toHaveLength(1);
    expect(zip.file(manifest.assets[0].file)).toBeTruthy();
    const printHtml = await zip.file("print.html")!.async("string");
    expect(printHtml).not.toContain(`/api/media/${asset.id}/file`);
    expect(printHtml).toContain(manifest.assets[0].file);

    // --- restore a second copy on the same machine ---------------------------
    const copyProject = await newProject("Backup Copy");
    projects.push(copyProject);
    const copy = await importZip(copyProject, zipBuf, true);
    expect(copy.status).toBe(201);
    expect(copy.data.idsRemapped).toBe(true);
    expect(copy.data.book.title).toBe("Backup Book (restored copy)");
    // the image belongs to the source project, so the copy in another project gets its own
    expect(copy.data.imported.assetsReused).toBe(0);
    expect(copy.data.imported.assetsCreated).toBe(1);
    const copied = await fullBook(copy.data.book.id);
    expect(copied.id).not.toBe(book.id);
    expect(copied.pages.length).toBe(before.pages.length);
    expect(copied.pages.every((pg) => !before.pages.some((b) => b.id === pg.id))).toBe(true);

    // --- "another machine": original is gone, restore keeps every id --------
    await deleteProject(new NextRequest(`http://localhost/api/projects/${srcProject}`, { method: "DELETE" }), p({ projectId: srcProject }));
    projects.splice(projects.indexOf(srcProject), 1);
    const destProject = await newProject("Backup Destination");
    projects.push(destProject);
    // the copy kept its image even though the source project (and its media) is gone
    const copyAfter = await fullBook(copy.data.book.id);
    expect(copyAfter.pages.reduce((n, pg) => n + pg.takes.length, 0)).toBe(1);

    const moved = await importZip(destProject, zipBuf);
    expect(moved.status).toBe(201);
    expect(moved.data.idsRemapped).toBe(false);
    expect(moved.data.warnings).toEqual([]);
    expect(moved.data.imported.personaCreated).toBe(true);

    const after = await fullBook(book.id);
    expect(after.title).toBe("Backup Book");
    expect(after.projectId).toBe(destProject);
    expect(after.bookSize).toBe("trade");
    expect(after.topMarginIn).toBe(0.7);
    expect(after.bottomMarginIn).toBe(0.6);
    expect(after.persona?.characterName).toBe("Pip");
    expect(after.pages.map((x) => [x.id, x.title, x.status, x.bodyText])).toEqual(before.pages.map((x) => [x.id, x.title, x.status, x.bodyText]));
    const movedPage = after.pages.find((x) => x.id === page.id)!;
    expect(movedPage.status).toBe("approved");
    expect(movedPage.takes).toHaveLength(1);
    expect(movedPage.takes[0].isActive).toBe(true);
    expect(movedPage.takes[0].asset.generatorModel).toBe("qwen_image_t2i");
    expect(movedPage.comments.map((c) => c.content)).toEqual(["Lovely spread"]);
    expect(after.comments.map((c) => c.content)).toEqual(["Book-level note"]);
    expect(after.pageRevisions.length).toBe(before.pageRevisions.length);

    // restoring into the same project again reuses the image instead of duplicating it
    const again = await importZip(destProject, zipBuf);
    expect(again.data.imported.assetsReused).toBe(1);
    expect(again.data.imported.assetsCreated).toBe(0);

    // the image file itself came across byte for byte
    const fileRes = await getMediaFile(new NextRequest(`http://localhost/api/media/${movedPage.takes[0].assetId}/file`), p({ assetId: movedPage.takes[0].assetId }));
    expect(Buffer.from(await fileRes.arrayBuffer()).equals(png)).toBe(true);

    // history came across too: undo the edit on the restored page
    const undo = await undoPage(req(`http://localhost/api/pages/${page.id}/undo`, "POST", {}, agent), p({ pageId: page.id }));
    expect(undo.status).toBe(200);
    const undone = await prisma.page.findUniqueOrThrow({ where: { id: page.id } });
    expect(undone.bodyText).toBe("Original text");
  });

  it("restores a 0.4.x backup ZIP (old layout) including its images", async () => {
    const projectId = await newProject("Legacy ZIP Import");
    projects.push(projectId);
    const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: { r: 1, g: 2, b: 3 } } }).png().toBuffer();
    const asset = { id: "cold0000000000000000asset", name: "old art.png", mimeType: "image/png", mediaType: "image", projectId: "cold00000000000000project", filePath: "media/x.png", sourceType: "generated", generatorModel: "flux_schnell" };
    const oldBook = {
      id: "cold000000000000000000book",
      title: "Old Zip Book",
      bookSize: "square",
      persona: null,
      comments: [],
      pages: [
        {
          id: "cold000000000000000000page",
          section: "chapter",
          pageType: "chapter",
          order: 1,
          title: "Old Chapter",
          status: "ready_for_review",
          takes: [{ id: "cold000000000000000000take", assetId: asset.id, slot: "main", takeNumber: 1, isActive: true, asset }],
          comments: [{ id: "cold00000000000000comment", pageId: "cold000000000000000000page", authorName: "Test User", content: "old note" }],
        },
      ],
    };
    const zip = new JSZip();
    zip.file("book.json", JSON.stringify({ exportedAt: "2026-12-01T00:00:00Z", book: oldBook, pages: oldBook.pages }));
    zip.file(`media/${asset.id}-${asset.name}`, png);
    const res = await importZip(projectId, Buffer.from(await zip.generateAsync({ type: "uint8array" })));
    expect(res.status).toBe(201);
    const restored = await fullBook(res.data.book.id);
    expect(restored.bookSize).toBe("square");
    expect(restored.pages[0].status).toBe("ready_for_review");
    expect(restored.pages[0].takes).toHaveLength(1);
    expect(restored.pages[0].takes[0].asset.generatorModel).toBe("flux_schnell");
    expect(restored.pages[0].comments[0].content).toBe("old note");
  });

  it("still imports the older { book, pages } JSON format and rejects junk", async () => {
    const projectId = await newProject("Legacy Import");
    projects.push(projectId);
    const res = await importBook(
      req(`http://localhost/api/projects/${projectId}/books/import`, "POST", {
        book: { title: "Legacy Book", bookSize: "letter" },
        pages: [{ section: "chapter", pageType: "chapter", title: "Old Page", bodyText: "hello" }],
      }, agent),
      p({ projectId })
    );
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.book.title).toBe("Legacy Book");
    expect(data.book.pages.map((x: { title: string }) => x.title)).toEqual(["Old Page"]);

    const bad = await importBook(req(`http://localhost/api/projects/${projectId}/books/import`, "POST", { nope: true }, agent), p({ projectId }));
    expect(bad.status).toBe(400);
  });
});
