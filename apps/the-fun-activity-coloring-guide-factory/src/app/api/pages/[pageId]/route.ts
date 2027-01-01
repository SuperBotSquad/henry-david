import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkAgentAuth, extractActor } from "@/server/context";
import { recordEvent } from "@/server/events";
import { capturePage, saveRevision } from "@/server/history";
import { checkPageShape } from "@/server/pageRules";
import { migrateRetiredPage, PAGE_LAYOUT_IDS } from "@/lib/constants";

const updatePageSchema = z.object({
  section: z.enum(["front_matter", "chapter", "activity", "back_matter"]).optional(),
  pageType: z.string().min(1).optional(),
  order: z.number().int().optional(),
  title: z.string().min(1).max(200).optional(),
  subTitle: z.string().max(300).nullable().optional(),
  bodyText: z.string().nullable().optional(),
  characterQuote: z.string().max(1000).nullable().optional(),
  layout: z.string().optional(),
  showQuote: z.boolean().optional(),
  showChibis: z.boolean().optional(),
  includeInToc: z.boolean().optional(),
  visible: z.boolean().optional(),
  data: z.record(z.string(), z.unknown()).nullable().optional(),
  status: z.enum(["draft", "ready_for_review", "approved", "needs_revision"]).optional(),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ pageId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { pageId } = await context.params;
  const page = await prisma.page.findUnique({
    where: { id: pageId },
    include: {
      takes: { include: { asset: true }, orderBy: [{ isActive: "desc" }, { takeNumber: "desc" }] },
      comments: { orderBy: { createdAt: "desc" } },
    },
  });

  if (!page) {
    return NextResponse.json({ error: "Page not found" }, { status: 404 });
  }
  return NextResponse.json({ page });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ pageId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { pageId } = await context.params;
  const existing = await prisma.page.findUnique({
    where: { id: pageId },
    include: { book: { select: { id: true, projectId: true } } },
  });
  if (!existing) {
    return NextResponse.json({ error: "Page not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = updatePageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  // Section / type are checked only when one of them changes, and a layout only when it changes, so
  // ordinary saves of older pages (created before these checks) keep working.
  if (parsed.data.section !== undefined || parsed.data.pageType !== undefined) {
    const requestedType = parsed.data.pageType ?? existing.pageType;
    const shape = checkPageShape(parsed.data.section ?? existing.section, requestedType);
    if ("error" in shape) {
      return NextResponse.json({ error: shape.error }, { status: 400 });
    }
    parsed.data.pageType = shape.pageType;
    if (parsed.data.data === undefined) {
      const migrated = migrateRetiredPage({ pageType: requestedType, dataJson: existing.dataJson });
      if (migrated?.dataJson) parsed.data.data = JSON.parse(migrated.dataJson) as Record<string, unknown>;
    }
  }
  if (parsed.data.layout !== undefined && parsed.data.layout !== existing.layout && !PAGE_LAYOUT_IDS.includes(parsed.data.layout)) {
    return NextResponse.json({ error: `layout "${parsed.data.layout}" is not a layout. Valid: ${PAGE_LAYOUT_IDS.join(", ")}.` }, { status: 400 });
  }

  const actor = extractActor(req);
  const { data, status, ...rest } = parsed.data;
  const before = await capturePage(pageId);
  const page = await prisma.page.update({
    where: { id: pageId },
    data: {
      ...rest,
      ...(data !== undefined ? { dataJson: data === null ? null : JSON.stringify(data) } : {}),
      ...(status !== undefined
        ? {
            status,
            statusUpdatedBy: actor.authorName,
            statusUpdatedVia: actor.source,
          }
        : {}),
    },
    include: {
      takes: { include: { asset: true }, orderBy: [{ isActive: "desc" }, { takeNumber: "desc" }] },
      comments: { orderBy: { createdAt: "desc" } },
    },
  });

  // History: remember how the page looked before this edit (skipped automatically if nothing changed).
  await saveRevision({ before, after: await capturePage(pageId), action: "update", actor });

  await recordEvent({
    projectId: existing.book.projectId,
    bookId: existing.book.id,
    pageId: page.id,
    eventType: status ? "page_status_changed" : "page_updated",
    message: status ? `Marked "${page.title}" as ${status}` : `Updated page "${page.title}"`,
    actor,
  });

  return NextResponse.json({ page });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ pageId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { pageId } = await context.params;
  const existing = await prisma.page.findUnique({
    where: { id: pageId },
    include: { book: { select: { id: true, projectId: true } } },
  });
  if (!existing) {
    return NextResponse.json({ error: "Page not found" }, { status: 404 });
  }

  const actor = extractActor(req);
  // History: keep a full copy (text, settings, image links, position) so the page can be restored from the Trash.
  const before = await capturePage(pageId);
  const revisionId = await saveRevision({ before, action: "delete", actor });
  await prisma.page.delete({ where: { id: pageId } });

  await recordEvent({
    projectId: existing.book.projectId,
    bookId: existing.book.id,
    eventType: "page_deleted",
    message: `Deleted page "${existing.title}"`,
    actor,
  });

  return NextResponse.json({ deleted: true, id: pageId, revisionId, restore: revisionId ? `POST /api/history/${revisionId}/restore` : null });
}

