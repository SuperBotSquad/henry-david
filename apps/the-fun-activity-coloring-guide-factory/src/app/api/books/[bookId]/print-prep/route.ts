import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkAgentAuth, extractActor } from "@/server/context";
import { recordEvent } from "@/server/events";
import { loadBookForPrint } from "@/server/bookForPrint";
import { createEditedImage } from "@/server/imageEdits";
import { KDP_TARGET_DPI, runPreflight } from "@/server/preflight";

const schema = z.object({
  dpi: z.number().int().min(150).max(600).default(KDP_TARGET_DPI),
  whiten: z.number().int().min(200).max(254).default(245),
  grayscale: z.boolean().default(true),
  /** Only these pages (default: every visible page). */
  pageIds: z.array(z.string()).optional(),
  dryRun: z.boolean().default(false),
});

/**
 * Print Prep: for every image that is under the target DPI, in colour, or on a faint grey box,
 * make a print-ready copy (upscale toward the DPI target, greyscale, whiten near-white) and stage it
 * as the new active take on each page/slot that uses it. Originals stay as earlier takes.
 */
export async function POST(req: NextRequest, context: { params: Promise<{ bookId: string }> }) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;
  const { bookId } = await context.params;
  const parsed = schema.safeParse((await req.json().catch(() => ({}))) ?? {});
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  const opts = parsed.data;

  const book = await loadBookForPrint(bookId);
  if (!book) return NextResponse.json({ error: "Book not found" }, { status: 404 });
  const pre = await runPreflight(book, { dpi: opts.dpi });

  // One print-ready copy per source image, big enough for its largest use.
  const plan = new Map<string, { assetId: string; name: string; upscaleTo?: number; reasons: Set<string>; uses: { pageId: string; slot: string; pageTitle: string }[] }>();
  for (const img of pre.images) {
    if (opts.pageIds && !opts.pageIds.includes(img.pageId)) continue;
    const longPx = Math.max(img.widthPx ?? 0, img.heightPx ?? 0);
    const reasons: string[] = [];
    if (img.dpi !== null && img.dpi < opts.dpi) reasons.push(`${img.dpi} DPI`);
    if (img.colour && opts.grayscale) reasons.push("colour");
    if (img.greyBackground) reasons.push("grey box");
    if (!reasons.length) continue;
    const entry = plan.get(img.assetId) ?? { assetId: img.assetId, name: img.assetName, reasons: new Set<string>(), uses: [] };
    reasons.forEach((r) => entry.reasons.add(r));
    if (img.neededPx > longPx) entry.upscaleTo = Math.min(6000, Math.max(entry.upscaleTo ?? 0, img.neededPx));
    entry.uses.push({ pageId: img.pageId, slot: img.slot, pageTitle: img.pageTitle });
    plan.set(img.assetId, entry);
  }
  const planned = [...plan.values()].map((p) => ({ ...p, reasons: [...p.reasons] }));
  if (opts.dryRun) return NextResponse.json({ dryRun: true, images: planned });

  const actor = extractActor(req);
  const results = [];
  for (const p of planned) {
    const source = await prisma.asset.findUnique({ where: { id: p.assetId } });
    if (!source) continue;
    try {
      const r = await createEditedImage(
        source,
        { upscaleTo: p.upscaleTo, grayscale: opts.grayscale, whiten: opts.whiten },
        actor,
        p.uses.map((u) => ({ pageId: u.pageId, slot: u.slot, label: `Print prep (${p.reasons.join(", ")})` })),
        "print"
      );
      results.push({ sourceAssetId: p.assetId, assetId: r.asset.id, width: r.asset.width, height: r.asset.height, steps: r.steps, uses: p.uses.length });
    } catch (e) {
      results.push({ sourceAssetId: p.assetId, error: (e as Error).message });
    }
  }
  await recordEvent({
    projectId: book.projectId,
    bookId: book.id,
    eventType: "print_prep",
    message: `Print prep: ${results.filter((r) => !("error" in r)).length} image(s) made print-ready for "${book.title}"`,
    actor,
  });
  return NextResponse.json({ prepared: results }, { status: 201 });
}
