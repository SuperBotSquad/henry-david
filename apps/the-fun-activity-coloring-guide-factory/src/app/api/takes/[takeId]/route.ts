import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkAgentAuth, extractActor } from "@/server/context";
import { recordEvent } from "@/server/events";
import { capturePage, saveRevision } from "@/server/history";

const updateTakeSchema = z.object({
  label: z.string().max(120).optional(),
  isActive: z.boolean().optional(),
  rating: z.enum(["winner", "candidate", "needs_work"]).nullable().optional(),
  feedback: z.string().max(1000).nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ takeId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { takeId } = await context.params;
  const existing = await prisma.take.findUnique({
    where: { id: takeId },
    include: { page: { include: { book: { select: { id: true, projectId: true } } } } },
  });
  if (!existing) {
    return NextResponse.json({ error: "Take not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = updateTakeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  if (parsed.data.isActive) {
    await prisma.take.updateMany({
      where: { pageId: existing.pageId, slot: existing.slot, id: { not: takeId } },
      data: { isActive: false },
    });
  }

  const actor = extractActor(req);
  const before = await capturePage(existing.pageId);
  const take = await prisma.take.update({
    where: { id: takeId },
    data: parsed.data,
    include: { asset: true },
  });

  await saveRevision({ before, after: await capturePage(existing.pageId), action: "images", actor });

  await recordEvent({
    projectId: existing.page.book.projectId,
    bookId: existing.page.book.id,
    pageId: existing.pageId,
    eventType: "take_updated",
    message: `Updated ${take.label || "take"} on "${existing.page.title}"`,
    actor,
  });

  return NextResponse.json({ take });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ takeId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { takeId } = await context.params;
  const existing = await prisma.take.findUnique({ where: { id: takeId } });
  if (!existing) {
    return NextResponse.json({ error: "Take not found" }, { status: 404 });
  }

  const actor = extractActor(req);
  const before = await capturePage(existing.pageId);
  await prisma.take.delete({ where: { id: takeId } });
  await saveRevision({ before, action: "images", actor });
  return NextResponse.json({ deleted: true, id: takeId });
}

