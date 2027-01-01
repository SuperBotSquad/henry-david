import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { APP_VERSION } from "@/lib/version";
import { NextRequest } from "next/server";
import sharp from "sharp";
import { prisma } from "@/lib/prisma";

import { GET as getHealth } from "@/app/api/health/route";
import { GET as getHelp } from "@/app/api/help/route";
import { GET as getOpenApi } from "@/app/api/openapi.json/route";
import { GET as listProjects, POST as createProject } from "@/app/api/projects/route";
import { DELETE as deleteProject } from "@/app/api/projects/[projectId]/route";
import { POST as createPersona } from "@/app/api/projects/[projectId]/personas/route";
import { POST as createBook } from "@/app/api/projects/[projectId]/books/route";
import { GET as getBook, PATCH as updateBook } from "@/app/api/books/[bookId]/route";
import { POST as createPage } from "@/app/api/books/[bookId]/pages/route";
import { POST as generatePuzzle } from "@/app/api/pages/[pageId]/puzzle/generate/route";
import { GET as getPrintHtml } from "@/app/api/books/[bookId]/print/route";
import { GET as exportBook } from "@/app/api/books/[bookId]/export/route";
import { POST as uploadMedia } from "@/app/api/media/route";
import { POST as editMedia } from "@/app/api/media/[assetId]/edit/route";
import { POST as stageTake } from "@/app/api/pages/[pageId]/takes/route";
import { POST as createComment } from "@/app/api/comments/route";
import { PATCH as updateComment } from "@/app/api/comments/[commentId]/route";
import { GET as getInbox } from "@/app/api/inbox/route";

function jsonReq(url: string, method: string, body?: unknown, headers: Record<string, string> = {}) {
  return new NextRequest(url, {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe("Book Factory REST API Parity & Attribution", () => {
  let projectId = "";
  let bookId = "";
  let chapterPageId = "";
  let puzzlePageId = "";
  let assetId = "";

  beforeAll(async () => {
    await prisma.$connect();
  });

  afterAll(async () => {
    if (projectId) {
      await deleteProject(new NextRequest(`http://localhost/api/projects/${projectId}`, { method: "DELETE" }), {
        params: Promise.resolve({ projectId }),
      });
    }
    await prisma.$disconnect();
  });

  it("serves health, help docs, and OpenAPI 3.1 spec", async () => {
    const health = await (await getHealth()).json();
    expect(health.ok).toBe(true);
    expect(health.version).toBe(APP_VERSION);

    const help = await (await getHelp()).json();
    expect(help.sections.length).toBeGreaterThanOrEqual(5);

    const spec = await (await getOpenApi()).json();
    expect(spec.openapi).toBe("3.1.0");
    expect(spec.paths["/api/help"]).toBeDefined();
  });

  it("creates project, persona, book, chapter, puzzle, media take, edited take, and comments with UI/API attribution", async () => {
    // 1. Project
    const projRes = await createProject(
      jsonReq("http://localhost/api/projects", "POST", { title: "Vitest Brand Series", description: "Automated test" }, { "x-agent-id": "henry-david" })
    );
    expect(projRes.status).toBe(201);
    const { project } = await projRes.json();
    projectId = project.id;

    const listRes = await listProjects(new NextRequest("http://localhost/api/projects"));
    const listData = await listRes.json();
    expect(listData.projects.some((p: { id: string }) => p.id === projectId)).toBe(true);

    // 2. Persona
    const perRes = await createPersona(
      jsonReq(
        `http://localhost/api/projects/${projectId}/personas`,
        "POST",
        { name: "Test Brand", characterName: "Testy Carp", constitution: "Witty and sharp" },
        { "x-agent-id": "henry-david" }
      ),
      { params: Promise.resolve({ projectId }) }
    );
    expect(perRes.status).toBe(201);

    // 3. Book
    const bookRes = await createBook(
      jsonReq(
        `http://localhost/api/projects/${projectId}/books`,
        "POST",
        { title: "Test Book", subTitle: "Sub", bookSize: "trade" },
        { "x-agent-id": "henry-david" }
      ),
      { params: Promise.resolve({ projectId }) }
    );
    expect(bookRes.status).toBe(201);
    const { book } = await bookRes.json();
    bookId = book.id;
    expect(book.pages.length).toBe(4); // Cover, Welcome, TOC, About

    // Update book settings
    const patchBookRes = await updateBook(
      jsonReq(`http://localhost/api/books/${bookId}`, "PATCH", { bookSize: "letter", insideGutterIn: 0.8 }),
      { params: Promise.resolve({ bookId }) }
    );
    expect(patchBookRes.status).toBe(200);

    // 4. Add Chapter & Crossword
    const chRes = await createPage(
      jsonReq(
        `http://localhost/api/books/${bookId}/pages`,
        "POST",
        { section: "chapter", pageType: "chapter", title: "Washington", bodyText: "Bigfoot sightings in WA.", characterQuote: "Classic Bigfoot." },
        { "x-agent-id": "henry-david" }
      ),
      { params: Promise.resolve({ bookId }) }
    );
    expect(chRes.status).toBe(201);
    chapterPageId = (await chRes.json()).page.id;

    const pzRes = await createPage(
      jsonReq(
        `http://localhost/api/books/${bookId}/pages`,
        "POST",
        { section: "activity", pageType: "crossword", title: "PNW Crossword" },
        { "x-agent-id": "henry-david" }
      ),
      { params: Promise.resolve({ bookId }) }
    );
    expect(pzRes.status).toBe(201);
    puzzlePageId = (await pzRes.json()).page.id;

    const genRes = await generatePuzzle(
      jsonReq(`http://localhost/api/pages/${puzzlePageId}/puzzle/generate`, "POST", {
        entries: [
          { word: "BIGFOOT", clue: "Forest giant" },
          { word: "FOREST", clue: "Trees" },
          { word: "TRACKS", clue: "Footprints" },
        ],
      }),
      { params: Promise.resolve({ pageId: puzzlePageId }) }
    );
    expect(genRes.status).toBe(200);
    expect((await genRes.json()).generated.clues.length).toBeGreaterThanOrEqual(2);

    // 5. Upload PNG + Stage Take + Non-Destructive Edit
    const pngBuf = await sharp({
      create: { width: 64, height: 64, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } },
    })
      .png()
      .toBuffer();

    const fd = new FormData();
    fd.append("file", new File([new Uint8Array(pngBuf)], "test-art.png", { type: "image/png" }));
    fd.append("projectId", projectId);
    fd.append("sourceType", "generated");
    fd.append("generatorModel", "kromoss_turbo");
    fd.append("seed", "12345");
    fd.append("prompt", "black and white line art state map");

    const upRes = await uploadMedia(
      new NextRequest("http://localhost/api/media", {
        method: "POST",
        headers: { "x-agent-id": "henry-david" },
        body: fd,
      })
    );
    expect(upRes.status).toBe(201);
    assetId = (await upRes.json()).asset.id;

    const takeRes = await stageTake(
      jsonReq(
        `http://localhost/api/pages/${chapterPageId}/takes`,
        "POST",
        { assetId, slot: "main", isActive: true, label: "Take 1" },
        { "x-agent-id": "henry-david" }
      ),
      { params: Promise.resolve({ pageId: chapterPageId }) }
    );
    expect(takeRes.status).toBe(201);

    const editRes = await editMedia(
      jsonReq(`http://localhost/api/media/${assetId}/edit`, "POST", {
        rotate: 90,
        cleanEdges: true,
        stageOnPageId: chapterPageId,
        slot: "main",
        setActive: true,
      }),
      { params: Promise.resolve({ assetId }) }
    );
    expect(editRes.status).toBe(201);
    const editData = await editRes.json();
    expect(editData.steps).toContain("rotate(90)");
    expect(editData.take.isActive).toBe(true);

    // 6. Comment created by Human via UI, then resolved by Agent via API (full attribution)
    const cRes = await createComment(
      jsonReq(
        "http://localhost/api/comments",
        "POST",
        { pageId: chapterPageId, content: "Make the border thicker." },
        { "x-client-source": "ui", "x-user-name": "Test User" }
      )
    );
    expect(cRes.status).toBe(201);
    const { comment } = await cRes.json();
    expect(comment.authorType).toBe("human");
    expect(comment.source).toBe("ui");

    const inboxBefore = await (await getInbox(new NextRequest(`http://localhost/api/inbox?bookId=${bookId}`))).json();
    expect(inboxBefore.counts.openComments).toBe(1);

    const resolveRes = await updateComment(
      jsonReq(
        `http://localhost/api/comments/${comment.id}`,
        "PATCH",
        { resolved: true },
        { "x-agent-id": "henry-david" }
      ),
      { params: Promise.resolve({ commentId: comment.id }) }
    );
    expect(resolveRes.status).toBe(200);
    const resolvedComment = (await resolveRes.json()).comment;
    expect(resolvedComment.resolved).toBe(true);
    expect(resolvedComment.resolvedBy).toBe("henry-david");
    expect(resolvedComment.resolvedVia).toBe("api");

    // 7. Print-Ready HTML & JSON Export
    const printRes = await getPrintHtml(new NextRequest(`http://localhost/api/books/${bookId}/print`), {
      params: Promise.resolve({ bookId }),
    });
    expect(printRes.status).toBe(200);
    const html = await printRes.text();
    expect(html).toContain("@page");
    expect(html).toContain("Washington");
    expect(html).toContain("PNW Crossword");

    const expRes = await exportBook(new NextRequest(`http://localhost/api/books/${bookId}/export?format=json`), {
      params: Promise.resolve({ bookId }),
    });
    expect(expRes.status).toBe(200);
    expect((await expRes.json()).book.id).toBe(bookId);

    const fetched = await (await getBook(new NextRequest(`http://localhost/api/books/${bookId}`), {
      params: Promise.resolve({ bookId }),
    })).json();
    expect(fetched.book.pages.length).toBe(6);
  });
});

