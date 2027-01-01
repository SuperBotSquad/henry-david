import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkAgentAuth, extractActor } from "@/server/context";
import { undoLastChange } from "@/server/history";

/** POST /api/pages/:pageId/undo — revert the most recent recorded change to this page (call again to redo). */
export async function POST(req: NextRequest, context: { params: Promise<{ pageId: string }> }) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { pageId } = await context.params;
  const result = await undoLastChange(pageId, extractActor(req));
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  const page = await prisma.page.findUnique({
    where: { id: pageId },
    include: { takes: { include: { asset: true }, orderBy: [{ isActive: "desc" }, { takeNumber: "desc" }] }, comments: true },
  });
  return NextResponse.json({ restored: result.kind, pageId, title: result.title, skippedImages: result.skippedImages, page });
}
