import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkAgentAuth, extractActor } from "@/server/context";
import { recordEvent } from "@/server/events";

const createCommentSchema = z.object({
  projectId: z.string().optional(),
  bookId: z.string().optional(),
  pageId: z.string().optional(),
  content: z.string().min(1).max(4000),
  resolved: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get("projectId");
  const bookId = searchParams.get("bookId");
  const pageId = searchParams.get("pageId");
  const resolved = searchParams.get("resolved");

  const where: Record<string, unknown> = {};
  if (projectId) where.projectId = projectId;
  if (bookId) where.bookId = bookId;
  if (pageId) where.pageId = pageId;
  if (resolved === "true") where.resolved = true;
  if (resolved === "false") where.resolved = false;

  const comments = await prisma.comment.findMany({
    where,
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ comments });
}

export async function POST(req: NextRequest) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const body = await req.json().catch(() => null);
  const parsed = createCommentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const targets = [parsed.data.projectId, parsed.data.bookId, parsed.data.pageId].filter(Boolean);
  if (targets.length !== 1) {
    return NextResponse.json(
      { error: "Specify exactly one target: projectId, bookId, or pageId" },
      { status: 400 }
    );
  }

  const actor = extractActor(req);
  const isResolved = parsed.data.resolved === true;

  const comment = await prisma.comment.create({
    data: {
      projectId: parsed.data.projectId ?? null,
      bookId: parsed.data.bookId ?? null,
      pageId: parsed.data.pageId ?? null,
      authorName: actor.authorName,
      authorType: actor.authorType,
      source: actor.source,
      content: parsed.data.content.trim(),
      resolved: isResolved,
      resolvedBy: isResolved ? actor.authorName : null,
      resolvedVia: isResolved ? actor.source : null,
      resolvedAt: isResolved ? new Date() : null,
    },
  });

  await recordEvent({
    projectId: parsed.data.projectId ?? null,
    bookId: parsed.data.bookId ?? null,
    pageId: parsed.data.pageId ?? null,
    eventType: "comment_added",
    message: `${actor.authorName} commented (${actor.source.toUpperCase()})`,
    actor,
  });

  return NextResponse.json({ comment }, { status: 201 });
}

