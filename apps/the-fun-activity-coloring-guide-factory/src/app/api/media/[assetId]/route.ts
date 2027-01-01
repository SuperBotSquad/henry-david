import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkAgentAuth } from "@/server/context";
import { deleteStorageFile } from "@/server/storage";

const updateAssetSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  tags: z.array(z.string()).optional(),
  notes: z.string().max(2000).nullable().optional(),
  isArchived: z.boolean().optional(),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ assetId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { assetId } = await context.params;
  const asset = await prisma.asset.findUnique({
    where: { id: assetId },
    include: { takes: { include: { page: { select: { id: true, title: true, bookId: true } } } } },
  });
  if (!asset) {
    return NextResponse.json({ error: "Asset not found" }, { status: 404 });
  }
  return NextResponse.json({ asset });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ assetId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { assetId } = await context.params;
  const existing = await prisma.asset.findUnique({ where: { id: assetId } });
  if (!existing) {
    return NextResponse.json({ error: "Asset not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = updateAssetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const asset = await prisma.asset.update({
    where: { id: assetId },
    data: {
      ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
      ...(parsed.data.tags !== undefined ? { tags: JSON.stringify(parsed.data.tags) } : {}),
      ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
      ...(parsed.data.isArchived !== undefined ? { isArchived: parsed.data.isArchived } : {}),
    },
  });
  return NextResponse.json({ asset });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ assetId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { assetId } = await context.params;
  const existing = await prisma.asset.findUnique({ where: { id: assetId } });
  if (!existing) {
    return NextResponse.json({ error: "Asset not found" }, { status: 404 });
  }

  deleteStorageFile(existing.filePath);
  await prisma.asset.delete({ where: { id: assetId } });
  return NextResponse.json({ deleted: true, id: assetId });
}

