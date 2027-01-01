import { migrateRetiredPage, RETIRED_PAGE_TYPE_IDS } from "@/lib/constants";
import { prisma } from "@/lib/prisma";

/**
 * Pages of a retired type become their replacement (Copyright Page -> Plain Page, text kept).
 * Runs once when the server starts (src/instrumentation.ts); safe to run again. Returns how many changed.
 */
export async function migrateRetiredPages(): Promise<number> {
  const pages = await prisma.page.findMany({
    where: { pageType: { in: RETIRED_PAGE_TYPE_IDS } },
    select: { id: true, pageType: true, dataJson: true },
  });
  for (const p of pages) {
    const m = migrateRetiredPage(p);
    if (m) await prisma.page.update({ where: { id: p.id }, data: { pageType: m.pageType, dataJson: m.dataJson } });
  }
  return pages.length;
}
