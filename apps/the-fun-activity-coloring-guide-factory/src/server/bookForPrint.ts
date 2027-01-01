import { prisma } from "@/lib/prisma";
import type { PreflightBook } from "./preflight";

/** A book with everything the print renderer and the pre-flight need. */
export async function loadBookForPrint(bookId: string): Promise<(PreflightBook & { projectId: string }) | null> {
  return prisma.book.findUnique({
    where: { id: bookId },
    include: {
      pages: {
        orderBy: { order: "asc" },
        include: {
          takes: {
            include: { asset: { select: { id: true, name: true, fileUrl: true, filePath: true, width: true, height: true, mediaType: true } } },
          },
        },
      },
    },
  });
}
