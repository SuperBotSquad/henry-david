import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkAgentAuth } from "@/server/context";
import { renderBookPrintHtml } from "@/server/printHtml";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ bookId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { bookId } = await context.params;
  const book = await prisma.book.findUnique({
    where: { id: bookId },
    include: {
      pages: {
        orderBy: { order: "asc" },
        include: {
          takes: {
            include: { asset: { select: { id: true, name: true, fileUrl: true } } },
          },
        },
      },
    },
  });

  if (!book) {
    return NextResponse.json({ error: "Book not found" }, { status: 404 });
  }

  const html = renderBookPrintHtml(book);
  return new Response(html, {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

