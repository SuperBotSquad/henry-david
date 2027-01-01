import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkAgentAuth, extractActor } from "@/server/context";
import { restoreRevision } from "@/server/history";

/**
 * POST /api/history/:revisionId/restore
 *  - page was deleted  -> it is re-created (same id, position, text, settings, images)
 *  - page still exists -> it is reverted to that earlier state; the state it had just before is
 *                         itself saved to history, so a restore can be undone too
 *  - reorder entry     -> the earlier page order is re-applied
 */
export async function POST(req: NextRequest, context: { params: Promise<{ revisionId: string }> }) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { revisionId } = await context.params;
  const result = await restoreRevision(revisionId, extractActor(req));
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });

  const page = result.pageId
    ? await prisma.page.findUnique({
        where: { id: result.pageId },
        include: { takes: { include: { asset: true }, orderBy: [{ isActive: "desc" }, { takeNumber: "desc" }] }, comments: true },
      })
    : null;
  return NextResponse.json({ restored: result.kind, pageId: result.pageId, title: result.title, skippedImages: result.skippedImages, page });
}
