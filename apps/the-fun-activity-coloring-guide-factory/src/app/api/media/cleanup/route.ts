import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkAgentAuth, safeJsonParse } from "@/server/context";
import { deleteStorageFile, sweepOrphanFiles } from "@/server/storage";

/** Every value stored under an "assetId" key anywhere in a JSON value. */
function collectAssetIds(value: unknown, out: Set<string>): void {
  if (Array.isArray(value)) {
    value.forEach((v) => collectAssetIds(v, out));
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      if (k === "assetId" && typeof v === "string" && v) out.add(v);
      else collectAssetIds(v, out);
    }
  }
}

/**
 * POST /api/media/cleanup  { projectId? }
 * Removes images nothing uses: not on any page as a take, not a persona's default image, and not
 * referenced from page data. Fonts are never removed here. Also deletes files left on disk that no
 * media record points to (older than 10 minutes). Page history may still refer to a removed
 * image; restoring that history entry then skips the missing image and says so.
 */
export async function POST(req: NextRequest) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const body = (await req.json().catch(() => ({}))) as { projectId?: string };

  const keep = new Set<string>();
  for (const p of await prisma.persona.findMany({ select: { defaultImagesJson: true } })) {
    const map = safeJsonParse<Record<string, unknown>>(p.defaultImagesJson, {});
    for (const v of Object.values(map)) if (typeof v === "string" && v) keep.add(v);
  }
  for (const pg of await prisma.page.findMany({ where: { dataJson: { contains: "assetId" } }, select: { dataJson: true } })) {
    collectAssetIds(safeJsonParse(pg.dataJson, null), keep);
  }

  const where: Record<string, unknown> = {
    mediaType: "image",
    takes: { none: {} },
    id: { notIn: [...keep] },
  };
  if (body.projectId) {
    where.projectId = body.projectId;
  }

  const unused = await prisma.asset.findMany({ where });
  for (const asset of unused) {
    deleteStorageFile(asset.filePath);
    await prisma.asset.delete({ where: { id: asset.id } });
  }

  const known = new Set((await prisma.asset.findMany({ select: { filePath: true } })).map((a) => a.filePath));
  const orphanFiles = sweepOrphanFiles(known);

  return NextResponse.json({
    removedCount: unused.length,
    removedIds: unused.map((a) => a.id),
    orphanFilesRemoved: orphanFiles.length,
  });
}
