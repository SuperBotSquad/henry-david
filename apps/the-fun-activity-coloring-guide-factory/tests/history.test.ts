import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { POST as createProject } from "@/app/api/projects/route";
import { DELETE as deleteProject } from "@/app/api/projects/[projectId]/route";
import { POST as createBook } from "@/app/api/projects/[projectId]/books/route";
import { POST as createPage } from "@/app/api/books/[bookId]/pages/route";
import { POST as reorderPages } from "@/app/api/books/[bookId]/pages/reorder/route";
import { PATCH as patchPage, DELETE as deletePage } from "@/app/api/pages/[pageId]/route";
import { POST as stageTake } from "@/app/api/pages/[pageId]/takes/route";
import { GET as listHistory } from "@/app/api/books/[bookId]/history/route";
import { GET as getHistoryEntry } from "@/app/api/history/[revisionId]/route";
import { POST as restoreEntry } from "@/app/api/history/[revisionId]/restore/route";
import { POST as undoPage } from "@/app/api/pages/[pageId]/undo/route";

function req(url: string, method: string, body?: unknown, headers: Record<string, string> = {}) {
  return new NextRequest(url, {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}
const agent = { "x-agent-id": "henry-david" };

describe("Page history: undo, restore, trash", () => {
  let projectId = "";
  let bookId = "";
  let assetId = "";

  const mkPage = async (body: Record<string, unknown>) => {
    const res = await createPage(req(`http://localhost/api/books/${bookId}/pages`, "POST", body, agent), { params: Promise.resolve({ bookId }) });
    return (await res.json()).page as { id: string; order: number };
  };
  const patch = (id: string, body: Record<string, unknown>, headers: Record<string, string> = agent) =>
    patchPage(req(`http://localhost/api/pages/${id}`, "PATCH", body, headers), { params: Promise.resolve({ pageId: id }) });
  const history = async (q = "") => {
    const res = await listHistory(req(`http://localhost/api/books/${bookId}/history${q}`, "GET"), { params: Promise.resolve({ bookId }) });
    return (await res.json()).revisions as Array<{ id: string; pageId: string; action: string; changed: string[]; pageExists: boolean; authorType: string; source: string }>;
  };
  const restore = async (revisionId: string) => {
    const res = await restoreEntry(req(`http://localhost/api/history/${revisionId}/restore`, "POST", undefined, agent), { params: Promise.resolve({ revisionId }) });
    return { status: res.status, body: await res.json() };
  };

  beforeAll(async () => {
    const pr = await createProject(req("http://localhost/api/projects", "POST", { title: "ZZ-vitest-history" }, agent));
    projectId = (await pr.json()).project.id;
    const br = await createBook(req(`http://localhost/api/projects/${projectId}/books`, "POST", { title: "History Book", bookSize: "trade" }, agent), {
      params: Promise.resolve({ projectId }),
    });
    bookId = (await br.json()).book.id;
    const asset = await prisma.asset.create({
      data: { projectId, name: "hist.png", filePath: "media/hist.png", fileUrl: "/api/media/x/file", mimeType: "image/png", fileSize: 1 },
    });
    assetId = asset.id;
  });

  afterAll(async () => {
    if (projectId) {
      await deleteProject(new NextRequest(`http://localhost/api/projects/${projectId}`, { method: "DELETE" }), {
        params: Promise.resolve({ projectId }),
      });
    }
    await prisma.$disconnect();
  });

  it("records what an edit changed, skips no-op saves, and reverts + re-reverts", async () => {
    const page = await mkPage({ section: "chapter", pageType: "chapter", title: "Ch", bodyText: "original" });

    await patch(page.id, { bodyText: "second", data: { instructionText: "hello" } });
    await patch(page.id, { bodyText: "second", data: { instructionText: "hello" } }); // identical → no new entry
    await patch(page.id, { bodyText: "third" });

    const h = (await history(`?pageId=${page.id}`)).filter((r) => r.action === "update");
    expect(h).toHaveLength(2); // the no-op save left nothing behind
    expect(h[0].changed).toContain("bodyText"); // newest entry = state before "third"
    expect(h[1].changed).toEqual(expect.arrayContaining(["bodyText", "data.instructionText"]));
    expect(h[0].authorType).toBe("agent");

    // Revert to the very first state.
    const r = await restore(h[1].id);
    expect(r.status).toBe(200);
    expect(r.body.restored).toBe("page_reverted");
    const now = await prisma.page.findUnique({ where: { id: page.id } });
    expect(now?.bodyText).toBe("original");
    expect(now?.dataJson).toBeNull();

    // The restore itself is undoable: "undo" brings "third" back.
    const un = await undoPage(req(`http://localhost/api/pages/${page.id}/undo`, "POST", undefined, agent), { params: Promise.resolve({ pageId: page.id }) });
    expect(un.status).toBe(200);
    expect((await prisma.page.findUnique({ where: { id: page.id } }))?.bodyText).toBe("third");
  });

  it("deleted page lands in the Trash and comes back exactly (id, position, text, data, images)", async () => {
    const keep = await mkPage({ section: "chapter", pageType: "chapter", title: "Keep" });
    const doomed = await mkPage({
      section: "front_matter",
      pageType: "epigraph",
      title: "Epigraph",
      characterQuote: "A quote",
      bodyText: "  indented\n\n\n\nafter gap",
      showQuote: false,
      data: { attribution: "- me", dedication: "For you" },
    });
    await stageTake(req(`http://localhost/api/pages/${doomed.id}/takes`, "POST", { assetId, slot: "character", label: "Shield", isActive: true }, agent), {
      params: Promise.resolve({ pageId: doomed.id }),
    });
    const before = await prisma.page.findUnique({ where: { id: doomed.id }, include: { takes: true } });

    const del = await deletePage(req(`http://localhost/api/pages/${doomed.id}`, "DELETE", undefined, agent), { params: Promise.resolve({ pageId: doomed.id }) });
    const delBody = await del.json();
    expect(delBody.deleted).toBe(true);
    expect(delBody.revisionId).toBeTruthy();
    expect(await prisma.page.findUnique({ where: { id: doomed.id } })).toBeNull();

    const trash = await history("?deleted=true");
    expect(trash.map((t) => t.pageId)).toContain(doomed.id);
    expect(trash.find((t) => t.pageId === doomed.id)?.pageExists).toBe(false);

    // Something else took its position meanwhile → restore must not collide.
    const squatter = await mkPage({ section: "chapter", pageType: "chapter", title: "Squatter", order: before!.order });

    const r = await restore(delBody.revisionId);
    expect(r.body.restored).toBe("page_recreated");
    const after = await prisma.page.findUnique({ where: { id: doomed.id }, include: { takes: true } });
    expect(after).not.toBeNull();
    expect(after!.order).toBe(before!.order);
    expect(after!.bodyText).toBe(before!.bodyText); // blank lines + leading spaces survived
    expect(after!.characterQuote).toBe("A quote");
    expect(after!.showQuote).toBe(false);
    expect(JSON.parse(after!.dataJson!)).toEqual({ attribution: "- me", dedication: "For you" });
    expect(after!.takes).toHaveLength(1);
    expect(after!.takes[0].id).toBe(before!.takes[0].id);
    expect(after!.takes[0].assetId).toBe(assetId);
    expect(after!.takes[0].isActive).toBe(true);

    const orders = (await prisma.page.findMany({ where: { bookId } })).map((p) => p.order);
    expect(new Set(orders).size).toBe(orders.length); // no two pages share a position
    const sq = await prisma.page.findUnique({ where: { id: squatter.id } });
    expect(sq!.order).toBeGreaterThan(after!.order); // pushed down, not lost
    expect((await prisma.page.findUnique({ where: { id: keep.id } }))).not.toBeNull();

    // No longer in the Trash.
    expect((await history("?deleted=true")).map((t) => t.pageId)).not.toContain(doomed.id);
  });

  it("image changes are history too, and reverting them restores the previous image state", async () => {
    const page = await mkPage({ section: "chapter", pageType: "chapter", title: "Imgs" });
    await stageTake(req(`http://localhost/api/pages/${page.id}/takes`, "POST", { assetId, slot: "main", isActive: true }, agent), {
      params: Promise.resolve({ pageId: page.id }),
    });
    const h = (await history(`?pageId=${page.id}`)).filter((r) => r.action === "images");
    expect(h).toHaveLength(1);
    expect(h[0].changed).toContain("image:main");
    await restore(h[0].id);
    expect(await prisma.take.count({ where: { pageId: page.id } })).toBe(0);
  });

  it("page order changes can be restored", async () => {
    const a = await mkPage({ section: "chapter", pageType: "chapter", title: "A" });
    const b = await mkPage({ section: "chapter", pageType: "chapter", title: "B" });
    const all = await prisma.page.findMany({ where: { bookId }, orderBy: { order: "asc" } });
    const original = all.map((p) => ({ id: p.id, order: p.order }));
    const flipped = [...all.map((p) => p.id)].reverse();
    await reorderPages(req(`http://localhost/api/books/${bookId}/pages/reorder`, "POST", { pageIds: flipped }, agent), { params: Promise.resolve({ bookId }) });
    expect((await prisma.page.findUnique({ where: { id: a.id } }))!.order).not.toBe(original.find((o) => o.id === a.id)!.order);

    const entry = (await history("?pageId=")).find((r) => r.action === "reorder");
    expect(entry).toBeTruthy();
    await restore(entry!.id);
    for (const o of original) expect((await prisma.page.findUnique({ where: { id: o.id } }))!.order).toBe(o.order);
    expect(b.id).toBeTruthy();
  });

  it("detail endpoint returns the snapshot and what differs from now; unknown ids 404", async () => {
    const page = await mkPage({ section: "chapter", pageType: "chapter", title: "Detail", bodyText: "v1" });
    await patch(page.id, { bodyText: "v2" });
    const rev = (await history(`?pageId=${page.id}`))[0];
    const res = await getHistoryEntry(req(`http://localhost/api/history/${rev.id}`, "GET"), { params: Promise.resolve({ revisionId: rev.id }) });
    const body = await res.json();
    expect(body.snapshot.bodyText).toBe("v1");
    expect(body.current.bodyText).toBe("v2");
    expect(body.changedSinceThen).toContain("bodyText");

    const missing = await restore("does-not-exist");
    expect(missing.status).toBe(404);
  });

  it("UI-sourced changes are attributed to the human", async () => {
    const page = await mkPage({ section: "chapter", pageType: "chapter", title: "Who", bodyText: "x" });
    await patch(page.id, { bodyText: "y" }, { "x-client-source": "ui" });
    const rev = (await history(`?pageId=${page.id}`))[0];
    expect(rev.source).toBe("ui");
    expect(rev.authorType).toBe("human");
  });
});
