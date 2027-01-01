import { NextRequest, NextResponse } from "next/server";
import { slotProblem } from "@/lib/constants";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkAgentAuth, extractActor } from "@/server/context";
import { recordEvent } from "@/server/events";
import { createEditedImage } from "@/server/imageEdits";

const editSchema = z.object({
  rotate: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).optional(),
  flipH: z.boolean().optional(),
  flipV: z.boolean().optional(),
  brightness: z.number().min(0.2).max(2.5).optional(),
  contrast: z.number().min(0.2).max(3.0).optional(),
  saturation: z.number().min(0).max(2.5).optional(),
  cleanEdges: z.boolean().optional(),
  trimAndSquare: z.boolean().optional(),
  grayscale: z.boolean().optional(),
  whiten: z.number().int().min(200).max(254).optional(),
  upscaleTo: z.number().int().min(256).max(8000).optional(),
  crop: z
    .object({
      left: z.number().min(0),
      top: z.number().min(0),
      width: z.number().min(1),
      height: z.number().min(1),
    })
    .optional(),
  stageOnPageId: z.string().optional(),
  slot: z.string().default("main"),
  setActive: z.boolean().default(true),
  label: z.string().optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ assetId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { assetId } = await context.params;
  const source = await prisma.asset.findUnique({ where: { id: assetId } });
  if (!source) {
    return NextResponse.json({ error: "Asset not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = editSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const actor = extractActor(req);
  const { stageOnPageId, slot, setActive, label, ...ops } = parsed.data;
  if (stageOnPageId) {
    const page = await prisma.page.findUnique({ where: { id: stageOnPageId }, select: { pageType: true, section: true, layout: true } });
    if (!page) return NextResponse.json({ error: "Page not found" }, { status: 404 });
    const problem = slotProblem(page, slot);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  }
  let result;
  try {
    result = await createEditedImage(source, ops, actor, stageOnPageId ? [{ pageId: stageOnPageId, slot, setActive, label }] : []);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 404 });
  }
  const { asset, steps } = result;
  const take = result.takes[0] ?? null;

  await recordEvent({
    projectId: source.projectId,
    pageId: stageOnPageId ?? null,
    eventType: "asset_edited",
    message: `Edited image "${source.name}" (${steps.join(", ") || "copy"})`,
    actor,
  });

  return NextResponse.json({ asset, take, steps }, { status: 201 });
}

