import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkAgentAuth, extractActor } from "@/server/context";
import { recordEvent } from "@/server/events";
import { capturePage, saveRevision } from "@/server/history";
import { slotProblem } from "@/lib/constants";

const createTakeSchema = z.object({
  assetId: z.string().min(1),
  slot: z.string().min(1).default("main"),
  label: z.string().max(120).nullable().optional(),
  isActive: z.boolean().default(true),
  rating: z.enum(["winner", "candidate", "needs_work"]).nullable().optional(),
  feedback: z.string().max(1000).nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ pageId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { pageId } = await context.params;
  const takes = await prisma.take.findMany({
    where: { pageId },
    include: { asset: true },
    orderBy: [{ isActive: "desc" }, { takeNumber: "desc" }],
  });
  return NextResponse.json({ takes });
}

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

  const body = await req.json().catch(() => null);
  const parsed = createTakeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  // Only slots this page prints (the same list the editor shows).
  const problem = slotProblem(page, parsed.data.slot);
  if (problem) {
    return NextResponse.json({ error: problem }, { status: 400 });
  }

  const asset = await prisma.asset.findUnique({ where: { id: parsed.data.assetId } });
  if (!asset) {
    return NextResponse.json({ error: "Asset not found" }, { status: 404 });
  }

  const actor = extractActor(req);
  const before = await capturePage(pageId);
  const maxTake = await prisma.take.aggregate({
    where: { pageId, slot: parsed.data.slot },
    _max: { takeNumber: true },
  });
  const takeNumber = (maxTake._max.takeNumber ?? 0) + 1;

  if (parsed.data.isActive) {
    await prisma.take.updateMany({
      where: { pageId, slot: parsed.data.slot },
      data: { isActive: false },
    });
  }

  const take = await prisma.take.create({
    data: {
      pageId,
      assetId: asset.id,
      slot: parsed.data.slot,
      takeNumber,
      label: parsed.data.label || `Take #${takeNumber}`,
      isActive: parsed.data.isActive,
      rating: parsed.data.rating ?? (parsed.data.isActive ? "winner" : "candidate"),
      feedback: parsed.data.feedback ?? null,
      notes: parsed.data.notes ?? null,
      createdBy: actor.authorName,
      createdVia: actor.source,
    },
    include: { asset: true },
  });

  await saveRevision({ before, after: await capturePage(pageId), action: "images", actor });

  await recordEvent({
    projectId: page.book.projectId,
    bookId: page.book.id,
    pageId,
    eventType: "take_staged",
    message: `Staged ${take.label} on "${page.title}" (${take.slot})`,
    actor,
  });

  return NextResponse.json({ take }, { status: 201 });
}

