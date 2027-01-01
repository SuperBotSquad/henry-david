import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkAgentAuth, extractActor } from "@/server/context";
import { recordEvent } from "@/server/events";

const updateCommentSchema = z.object({
  content: z.string().min(1).max(4000).optional(),
  resolved: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ commentId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { commentId } = await context.params;
  const existing = await prisma.comment.findUnique({ where: { id: commentId } });
  if (!existing) {
    return NextResponse.json({ error: "Comment not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = updateCommentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const actor = extractActor(req);
  const updateData: Record<string, unknown> = {};
  if (parsed.data.content !== undefined) updateData.content = parsed.data.content.trim();
  if (parsed.data.resolved !== undefined) {
    updateData.resolved = parsed.data.resolved;
    if (parsed.data.resolved) {
      updateData.resolvedBy = actor.authorName;
      updateData.resolvedVia = actor.source;
      updateData.resolvedAt = new Date();
    } else {
      updateData.resolvedBy = null;
      updateData.resolvedVia = null;
      updateData.resolvedAt = null;
    }
  }

  const comment = await prisma.comment.update({
    where: { id: commentId },
    data: updateData,
  });

  await recordEvent({
    projectId: existing.projectId,
    bookId: existing.bookId,
    pageId: existing.pageId,
    eventType: parsed.data.resolved !== undefined ? (parsed.data.resolved ? "comment_resolved" : "comment_reopened") : "comment_updated",
    message:
      parsed.data.resolved === true
        ? `Comment resolved by ${actor.authorName} (via ${actor.source.toUpperCase()})`
        : parsed.data.resolved === false
        ? `Comment reopened by ${actor.authorName} (via ${actor.source.toUpperCase()})`
        : `Comment edited by ${actor.authorName}`,
    actor,
  });

  return NextResponse.json({ comment });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ commentId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { commentId } = await context.params;
  const existing = await prisma.comment.findUnique({ where: { id: commentId } });
  if (!existing) {
    return NextResponse.json({ error: "Comment not found" }, { status: 404 });
  }

  await prisma.comment.delete({ where: { id: commentId } });
  return NextResponse.json({ deleted: true, id: commentId });
}

