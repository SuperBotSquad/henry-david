import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkAgentAuth, extractActor, safeJsonParse } from "@/server/context";
import { recordEvent } from "@/server/events";
import { capturePage, saveRevision } from "@/server/history";
import { generateCrossword, generateMaze, generateWordScramble, generateWordSearch } from "@/server/puzzles";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ pageId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { pageId } = await context.params;
  const page = await prisma.page.findUnique({
    where: { id: pageId },
    include: { book: { select: { id: true, projectId: true } } },
  });
  if (!page) {
    return NextResponse.json({ error: "Page not found" }, { status: 404 });
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const existingData = safeJsonParse<Record<string, unknown>>(page.dataJson, {});
  const merged: Record<string, unknown> = { ...existingData, ...body };

  if (page.pageType === "crossword") {
    const entries = Array.isArray(merged.entries)
      ? (merged.entries as { word: string; clue: string }[])
      : [];
    const generated = generateCrossword(entries);
    if (!generated) {
      return NextResponse.json({ error: "Provide at least one valid word (>2 letters) in entries" }, { status: 400 });
    }
    merged.generated = generated;
  } else if (page.pageType === "word_search") {
    const words = Array.isArray(merged.words) ? (merged.words as string[]) : [];
    const gridSize = typeof merged.gridSize === "number" ? merged.gridSize : undefined;
    const generated = generateWordSearch(words, gridSize);
    if (!generated) {
      return NextResponse.json({ error: "Provide at least one valid word (>2 letters) in words" }, { status: 400 });
    }
    merged.generated = generated;
  } else if (page.pageType === "word_scramble") {
    const words = Array.isArray(merged.words) ? (merged.words as string[]) : [];
    const maxCount = typeof merged.wordCount === "number" ? merged.wordCount : 15;
    const generated = generateWordScramble(words, maxCount);
    if (generated.length === 0) {
      return NextResponse.json({ error: "Provide at least one valid word (>3 letters) in words" }, { status: 400 });
    }
    merged.generated = generated;
  } else if (page.pageType === "maze") {
    const width = typeof merged.width === "number" ? merged.width : 12;
    const height = typeof merged.height === "number" ? merged.height : 12;
    merged.generated = generateMaze(width, height);
  } else {
    return NextResponse.json(
      { error: `Puzzle generator not applicable to pageType "${page.pageType}"` },
      { status: 400 }
    );
  }

  const actor = extractActor(req);
  const before = await capturePage(pageId);
  const updated = await prisma.page.update({
    where: { id: pageId },
    data: { dataJson: JSON.stringify(merged) },
    include: { takes: { include: { asset: true } }, comments: true },
  });

  await saveRevision({ before, after: await capturePage(pageId), action: "puzzle", actor });

  await recordEvent({
    projectId: page.book.projectId,
    bookId: page.book.id,
    pageId,
    eventType: "puzzle_generated",
    message: `Generated ${page.pageType} puzzle for "${page.title}"`,
    actor,
  });

  return NextResponse.json({ page: updated, generated: merged.generated });
}

