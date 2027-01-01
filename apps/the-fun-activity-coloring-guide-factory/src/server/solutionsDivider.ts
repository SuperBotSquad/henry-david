import { prisma } from "@/lib/prisma";
import type { ActorContext } from "@/server/context";
import { recordEvent } from "@/server/events";

/**
 * When a book groups its solutions at the back, the section heading is a real, editable page
 * (pageType "solutions_divider"). Create it once if the book doesn't have one yet.
 * Called from the book PATCH route so the UI and the REST API behave identically.
 */
export async function ensureSolutionsDivider(bookId: string, actor: ActorContext): Promise<boolean> {
  const existing = await prisma.page.findFirst({ where: { bookId, pageType: "solutions_divider" } });
  if (existing) return false;
  const book = await prisma.book.findUnique({ where: { id: bookId } });
  if (!book) return false;
  const maxOrder = await prisma.page.aggregate({ where: { bookId }, _max: { order: true } });
  const page = await prisma.page.create({
    data: {
      bookId,
      section: "back_matter",
      pageType: "solutions_divider",
      order: (maxOrder._max.order ?? 0) + 1,
      title: "Puzzle Solutions",
      bodyText: "Answers to every puzzle in this book. No peeking until you’ve given it your best try!",
      layout: book.defaultLayout,
      showQuote: false,
      showChibis: false,
      includeInToc: true,
      visible: true,
      status: "draft",
      statusUpdatedBy: actor.authorName,
      statusUpdatedVia: actor.source,
    },
  });
  await recordEvent({
    projectId: book.projectId,
    bookId,
    pageId: page.id,
    eventType: "page_created",
    message: `Added editable "Solutions Divider" page (solutions are grouped at the back)`,
    actor,
  });
  return true;
}
