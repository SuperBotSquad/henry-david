import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkAgentAuth, extractActor } from "@/server/context";
import { recordEvent } from "@/server/events";
import { checkPageShape } from "@/server/pageRules";
import { migrateRetiredPage } from "@/lib/constants";

const createPageSchema = z.object({
  section: z.enum(["front_matter", "chapter", "activity", "back_matter"]).default("chapter"),
  pageType: z.string().min(1).default("chapter"),
  title: z.string().min(1).max(200),
  subTitle: z.string().max(300).nullable().optional(),
  bodyText: z.string().nullable().optional(),
  characterQuote: z.string().max(1000).nullable().optional(),
  layout: z.string().nullable().optional(),
  showQuote: z.boolean().optional(),
  showChibis: z.boolean().optional(),
  includeInToc: z.boolean().optional(),
  visible: z.boolean().optional(),
  order: z.number().int().optional(),
  data: z.record(z.string(), z.unknown()).nullable().optional(),
  status: z.enum(["draft", "ready_for_review", "approved", "needs_revision"]).optional(),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ bookId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { bookId } = await context.params;
  const pages = await prisma.page.findMany({
    where: { bookId },
    orderBy: { order: "asc" },
    include: {
      takes: { include: { asset: true }, orderBy: [{ isActive: "desc" }, { takeNumber: "desc" }] },
      comments: { orderBy: { createdAt: "desc" } },
    },
  });
  return NextResponse.json({ pages });
}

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
  const parsed = createPageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const shape = checkPageShape(parsed.data.section, parsed.data.pageType, parsed.data.layout);
  if ("error" in shape) {
    return NextResponse.json({ error: shape.error }, { status: 400 });
  }

  const actor = extractActor(req);
  let order = parsed.data.order;
  if (order === undefined) {
    const maxOrder = await prisma.page.aggregate({
      where: { bookId },
      _max: { order: true },
    });
    order = (maxOrder._max.order ?? 0) + 1;
  }

  const page = await prisma.page.create({
    data: {
      bookId,
      section: parsed.data.section,
      pageType: shape.pageType,
      order,
      title: parsed.data.title.trim(),
      subTitle: parsed.data.subTitle?.trim() || null,
      bodyText: parsed.data.bodyText ?? null,
      characterQuote: parsed.data.characterQuote ?? null,
      layout: parsed.data.layout ?? book.defaultLayout,
      showQuote: parsed.data.showQuote ?? true,
      showChibis: parsed.data.showChibis ?? false,
      includeInToc: parsed.data.includeInToc ?? parsed.data.section !== "front_matter",
      visible: parsed.data.visible ?? true,
      // A retired type (e.g. "copyright") gets the same defaults as the startup conversion.
      dataJson:
        migrateRetiredPage({ pageType: parsed.data.pageType, dataJson: parsed.data.data ? JSON.stringify(parsed.data.data) : null })?.dataJson ??
        (parsed.data.data ? JSON.stringify(parsed.data.data) : null),
      status: parsed.data.status ?? "draft",
      statusUpdatedBy: actor.authorName,
      statusUpdatedVia: actor.source,
    },
    include: { takes: { include: { asset: true } }, comments: true },
  });

  await recordEvent({
    projectId: book.projectId,
    bookId: book.id,
    pageId: page.id,
    eventType: "page_created",
    message: `Added ${page.pageType} page "${page.title}"`,
    actor,
  });

  return NextResponse.json({ page }, { status: 201 });
}

