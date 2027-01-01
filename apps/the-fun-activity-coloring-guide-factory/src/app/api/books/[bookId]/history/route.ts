import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkAgentAuth } from "@/server/context";
import { listRevisions } from "@/server/history";

/**
 * GET /api/books/:bookId/history
 *   ?deleted=true   only deleted pages that can still be restored (the Trash)
 *   ?pageId=...     only that page's history (works for deleted pages too)
 *   ?limit=50       1-200, newest first
 * Each entry is a page as it was BEFORE a change; POST /api/history/:id/restore puts it back.
 */
export async function GET(req: NextRequest, context: { params: Promise<{ bookId: string }> }) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { bookId } = await context.params;
  const book = await prisma.book.findUnique({ where: { id: bookId }, select: { id: true } });
  if (!book) return NextResponse.json({ error: "Book not found" }, { status: 404 });

  const sp = req.nextUrl.searchParams;
  const limit = Number(sp.get("limit"));
  const revisions = await listRevisions(bookId, {
    pageId: sp.get("pageId") ?? undefined,
    deleted: sp.get("deleted") === "true",
    limit: Number.isFinite(limit) && limit > 0 ? limit : undefined,
  });
  return NextResponse.json({ revisions });
}
