import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { DEFAULT_BOOK_FONTS, PAGE_LAYOUT_IDS } from "@/lib/constants";
import { checkAgentAuth, extractActor } from "@/server/context";
import { recordEvent } from "@/server/events";

const createBookSchema = z.object({
  title: z.string().min(1).max(200),
  subTitle: z.string().max(300).nullable().optional(),
  theme: z.string().max(200).nullable().optional(),
  abbreviatedTheme: z.string().max(100).nullable().optional(),
  personaId: z.string().nullable().optional(),
  bookType: z.string().default("coloring_activity"),
  bookSize: z.enum(["letter", "trade", "novel", "digest", "a4", "landscape", "square"]).default("letter"),
  bylineLabel: z.string().max(120).nullable().optional(),
  bylines: z.string().max(200).nullable().optional(),
  publisher: z.string().max(200).nullable().optional(),
  copyright: z.string().max(200).nullable().optional(),
  defaultLayout: z.enum(PAGE_LAYOUT_IDS as [string, ...string[]]).default("spread_text_left"),
  includeStarterPages: z.boolean().default(true),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { projectId } = await context.params;
  const books = await prisma.book.findMany({
    where: { projectId },
    orderBy: [{ order: "asc" }, { updatedAt: "desc" }],
    include: {
      pages: { select: { id: true, status: true, visible: true } },
    },
  });
  return NextResponse.json({ books });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { projectId } = await context.params;
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: { personas: { where: { isActive: true }, take: 1 } },
  });
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = createBookSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const actor = extractActor(req);
  const defaultPersona = project.personas[0];

  const book = await prisma.book.create({
    data: {
      projectId,
      personaId: parsed.data.personaId ?? defaultPersona?.id ?? null,
      title: parsed.data.title.trim(),
      subTitle: parsed.data.subTitle?.trim() || null,
      theme: parsed.data.theme?.trim() || null,
      abbreviatedTheme: parsed.data.abbreviatedTheme?.trim() || null,
      bookType: parsed.data.bookType,
      bookSize: parsed.data.bookSize,
      bylineLabel: parsed.data.bylineLabel?.trim() || "Written & Illustrated by",
      bylines: parsed.data.bylines?.trim() || defaultPersona?.characterName || null,
      publisher: parsed.data.publisher?.trim() || (defaultPersona?.website ? `Published by ${defaultPersona.website}` : null),
      copyright: parsed.data.copyright?.trim() || `© ${new Date().getFullYear()} All Rights Reserved`,
      defaultLayout: parsed.data.defaultLayout,
      fontsJson: JSON.stringify(DEFAULT_BOOK_FONTS),
    },
  });

  if (parsed.data.includeStarterPages) {
    const starterPages = [
      { section: "front_matter", pageType: "cover", order: 1, title: "Cover Page", includeInToc: false },
      { section: "front_matter", pageType: "welcome", order: 2, title: "Welcome", includeInToc: false },
      { section: "front_matter", pageType: "toc", order: 3, title: "Table of Contents", includeInToc: false },
      { section: "back_matter", pageType: "about", order: 100, title: "About", includeInToc: true },
    ];
    await prisma.page.createMany({
      data: starterPages.map((p) => ({
        bookId: book.id,
        section: p.section,
        pageType: p.pageType,
        order: p.order,
        title: p.title,
        layout: parsed.data.defaultLayout,
        includeInToc: p.includeInToc,
        status: "draft",
        statusUpdatedBy: actor.authorName,
        statusUpdatedVia: actor.source,
      })),
    });
  }

  await recordEvent({
    projectId,
    bookId: book.id,
    eventType: "book_created",
    message: `Created book "${book.title}"`,
    actor,
  });

  const fullBook = await prisma.book.findUnique({
    where: { id: book.id },
    include: { pages: { orderBy: { order: "asc" } } },
  });

  return NextResponse.json({ book: fullBook }, { status: 201 });
}

