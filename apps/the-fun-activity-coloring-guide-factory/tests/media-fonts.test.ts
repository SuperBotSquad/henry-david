import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterAll, describe, expect, it } from "vitest";
import JSZip from "jszip";
import sharp from "sharp";
import { prisma } from "@/lib/prisma";
import { getStorageRoot } from "@/server/storage";
import { POST as createProject } from "@/app/api/projects/route";
import { DELETE as deleteProject } from "@/app/api/projects/[projectId]/route";
import { POST as createPersona } from "@/app/api/projects/[projectId]/personas/route";
import { POST as createBook } from "@/app/api/projects/[projectId]/books/route";
import { PATCH as updateBook } from "@/app/api/books/[bookId]/route";
import { GET as printBook } from "@/app/api/books/[bookId]/print/route";
import { GET as exportBook } from "@/app/api/books/[bookId]/export/route";
import { POST as importBook } from "@/app/api/projects/[projectId]/books/import/route";
import { POST as uploadMedia } from "@/app/api/media/route";
import { POST as cleanupMedia } from "@/app/api/media/cleanup/route";

const agent = { "x-agent-id": "henry-david" };
const p = <T extends Record<string, string>>(v: T) => ({ params: Promise.resolve(v) });
function req(url: string, method: string, body?: unknown, headers: Record<string, string> = agent) {
  return new NextRequest(url, { method, headers: { "content-type": "application/json", ...headers }, body: body !== undefined ? JSON.stringify(body) : undefined });
}
async function newProject(title: string) {
  return (await (await createProject(req("http://localhost/api/projects", "POST", { title }))).json()).project.id as string;
}
async function upload(projectId: string, name: string, bytes: Buffer, mediaType: "image" | "font" = "image") {
  const fd = new FormData();
  fd.append("file", new File([new Uint8Array(bytes)], name, { type: mediaType === "font" ? "font/ttf" : "image/png" }));
  fd.append("projectId", projectId);
  fd.append("mediaType", mediaType);
  const res = await uploadMedia(new NextRequest("http://localhost/api/media", { method: "POST", headers: agent, body: fd }));
  return (await res.json()).asset as { id: string; filePath: string; name: string };
}
const png = () => sharp({ create: { width: 4, height: 4, channels: 3, background: { r: 9, g: 9, b: 9 } } }).png().toBuffer();
const fakeFont = Buffer.from("not-a-real-font-but-bytes-are-bytes");
const onDisk = (rel: string) => fs.existsSync(path.join(getStorageRoot(), rel));

describe("Custom fonts, media cleanup and project delete", () => {
  const projects: string[] = [];
  afterAll(async () => {
    for (const projectId of projects) await deleteProject(new NextRequest(`http://localhost/api/projects/${projectId}`, { method: "DELETE" }), p({ projectId }));
    await prisma.$disconnect();
  });

  it("uses an uploaded font in print HTML, carries it in the backup, and restores it", async () => {
    const projectId = await newProject("Fonts");
    projects.push(projectId);
    const book = (await (await createBook(req(`http://localhost/api/projects/${projectId}/books`, "POST", { title: "Font Book" }), p({ projectId }))).json()).book;
    const font = await upload(projectId, "Wobbly-Hand_Bold.ttf", fakeFont, "font");

    // set two roles to the uploaded font and one to a Google font, without resending everything
    const patch = await updateBook(
      req(`http://localhost/api/books/${book.id}`, "PATCH", { fontRoles: { heading: { assetId: font.id }, coverTitle: { assetId: font.id, sizePt: 40 }, body: { family: "Lora" } } }),
      p({ bookId: book.id })
    );
    expect(patch.status).toBe(200);
    const fonts = JSON.parse((await patch.json()).book.fontsJson);
    expect(fonts.heading).toMatchObject({ source: "local", assetId: font.id, family: "Wobbly Hand Bold" });
    expect(fonts.coverTitle.sizePt).toBe(40);
    expect(fonts.coverTitle.weight).toBeGreaterThan(0); // untouched settings of the role are kept
    expect(fonts.body).toMatchObject({ source: "google", family: "Lora" });
    expect(fonts.body.assetId).toBeUndefined();

    // an image is not a font
    const img = await upload(projectId, "x.png", await png());
    const bad = await updateBook(req(`http://localhost/api/books/${book.id}`, "PATCH", { fontRoles: { heading: { assetId: img.id } } }), p({ bookId: book.id }));
    expect(bad.status).toBe(400);

    const html = await (await printBook(new NextRequest(`http://localhost/api/books/${book.id}/print`), p({ bookId: book.id }))).text();
    expect(html).toContain(`@font-face { font-family: "Wobbly Hand Bold"; src: url("/api/media/${font.id}/file")`);
    expect(html.match(/@font-face/g)?.length).toBe(1); // one rule per font file, not per role

    // backup: the font file is bundled and print.html points at it
    const zip = await JSZip.loadAsync(Buffer.from(await (await exportBook(new NextRequest(`http://localhost/api/books/${book.id}/export?format=zip`), p({ bookId: book.id }))).arrayBuffer()));
    const manifest = JSON.parse(await zip.file("book.json")!.async("string"));
    const fontEntry = manifest.assets.find((a: { id: string }) => a.id === font.id);
    expect(fontEntry.mediaType).toBe("font");
    expect(Buffer.from(await zip.file(fontEntry.file)!.async("uint8array")).equals(fakeFont)).toBe(true);
    const zipHtml = await zip.file("print.html")!.async("string");
    expect(zipHtml).toContain(`src: url("${fontEntry.file}")`);

    // restore into another project: the font comes with it and the book points at the restored copy
    const other = await newProject("Fonts Elsewhere");
    projects.push(other);
    const fd = new FormData();
    fd.append("file", new File([new Uint8Array(await zip.generateAsync({ type: "uint8array" }))], "b.zip"));
    const imp = await (await importBook(new NextRequest(`http://localhost/api/projects/${other}/books/import`, { method: "POST", headers: agent, body: fd }), p({ projectId: other }))).json();
    const restoredFonts = JSON.parse(imp.book.fontsJson);
    const restoredFont = await prisma.asset.findUniqueOrThrow({ where: { id: restoredFonts.heading.assetId } });
    expect(restoredFont.mediaType).toBe("font");
    expect(restoredFont.projectId).toBe(other);
  });

  it("Clean Unused Media keeps persona images and fonts, removes unused images and stray files", async () => {
    const projectId = await newProject("Cleanup");
    projects.push(projectId);
    const personaImg = await upload(projectId, "persona.png", await png());
    const unused = await upload(projectId, "unused.png", await png());
    const font = await upload(projectId, "Keep.ttf", fakeFont, "font");
    await createPersona(
      req(`http://localhost/api/projects/${projectId}/personas`, "POST", { name: "P", characterName: "P", defaultImages: { character: personaImg.id } }),
      p({ projectId })
    );

    // a stray file nothing refers to, old enough to be swept, and a fresh one that must be left alone
    const stray = path.join(getStorageRoot(), "media", "stray-old.png");
    const fresh = path.join(getStorageRoot(), "media", "stray-fresh.png");
    fs.writeFileSync(stray, "x");
    fs.writeFileSync(fresh, "x");
    const old = new Date(Date.now() - 60 * 60 * 1000);
    fs.utimesSync(stray, old, old);

    const res = await (await cleanupMedia(req("http://localhost/api/media/cleanup", "POST", { projectId }))).json();
    expect(res.removedIds).toEqual([unused.id]);
    expect(res.orphanFilesRemoved).toBeGreaterThanOrEqual(1);
    expect(onDisk(unused.filePath)).toBe(false);
    expect(onDisk(personaImg.filePath)).toBe(true);
    expect(onDisk(font.filePath)).toBe(true);
    expect(fs.existsSync(stray)).toBe(false);
    expect(fs.existsSync(fresh)).toBe(true);
    fs.rmSync(fresh);
  });

  it("deleting a project removes its media files from disk", async () => {
    const projectId = await newProject("Doomed");
    const a = await upload(projectId, "a.png", await png());
    const f = await upload(projectId, "F.ttf", fakeFont, "font");
    expect(onDisk(a.filePath) && onDisk(f.filePath)).toBe(true);
    const res = await (await deleteProject(new NextRequest(`http://localhost/api/projects/${projectId}`, { method: "DELETE" }), p({ projectId }))).json();
    expect(res.filesRemoved).toBe(2);
    expect(onDisk(a.filePath)).toBe(false);
    expect(onDisk(f.filePath)).toBe(false);
  });
});
