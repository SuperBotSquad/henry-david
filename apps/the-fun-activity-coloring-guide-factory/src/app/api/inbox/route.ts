import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkAgentAuth } from "@/server/context";

export async function GET(req: NextRequest) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get("projectId");
  const bookId = searchParams.get("bookId");

  const commentWhere: Record<string, unknown> = { resolved: false };
  const pageWhere: Record<string, unknown> = { status: "needs_revision" };

  if (bookId) {
    const pages = await prisma.page.findMany({ where: { bookId }, select: { id: true } });
    const pageIds = pages.map((p) => p.id);
    commentWhere.OR = [{ bookId }, { pageId: { in: pageIds } }];
    pageWhere.bookId = bookId;
  } else if (projectId) {
    const books = await prisma.book.findMany({ where: { projectId }, select: { id: true } });
    const bookIds = books.map((b) => b.id);
    const pages = await prisma.page.findMany({ where: { bookId: { in: bookIds } }, select: { id: true } });
    const pageIds = pages.map((p) => p.id);
    commentWhere.OR = [{ projectId }, { bookId: { in: bookIds } }, { pageId: { in: pageIds } }];
    pageWhere.bookId = { in: bookIds };
  }

  const [openComments, revisionPages] = await Promise.all([
    prisma.comment.findMany({
      where: commentWhere,
      orderBy: { createdAt: "desc" },
      include: {
        project: { select: { id: true, title: true } },
        book: { select: { id: true, title: true } },
        page: { select: { id: true, title: true, bookId: true, section: true } },
      },
    }),
    prisma.page.findMany({
      where: pageWhere,
      orderBy: [{ bookId: "asc" }, { order: "asc" }],
      select: {
        id: true,
        bookId: true,
        title: true,
        section: true,
        pageType: true,
        status: true,
        statusUpdatedBy: true,
        statusUpdatedVia: true,
        updatedAt: true,
      },
    }),
  ]);

  return NextResponse.json({
    openComments,
    revisionPages,
    counts: {
      openComments: openComments.length,
      revisionPages: revisionPages.length,
    },
  });
}

