import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkAgentAuth, extractActor } from "@/server/context";
import { recordEvent } from "@/server/events";
import { captureOrders, saveOrderRevision } from "@/server/history";

const reorderSchema = z.object({
  pageIds: z.array(z.string().min(1)).min(1),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ bookId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { bookId } = await context.params;
  const book = await prisma.book.findUnique({ where: { id: bookId } });
  if (!book) {
    return NextResponse.json({ error: "Book not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = reorderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const actor = extractActor(req);
  const beforeOrders = await captureOrders(bookId);
  await prisma.$transaction(
    parsed.data.pageIds.map((id, index) =>
      prisma.page.updateMany({
        where: { id, bookId },
        data: { order: index + 1 },
      })
    )
  );

  await saveOrderRevision(bookId, beforeOrders, actor);

  await recordEvent({
    projectId: book.projectId,
    bookId,
    eventType: "pages_reordered",
    message: `Reordered ${parsed.data.pageIds.length} pages`,
    actor,
  });

  const pages = await prisma.page.findMany({ where: { bookId }, orderBy: { order: "asc" } });
  return NextResponse.json({ pages });
}

