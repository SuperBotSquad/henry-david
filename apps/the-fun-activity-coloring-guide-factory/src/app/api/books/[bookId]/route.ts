import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkAgentAuth, extractActor } from "@/server/context";
import { recordEvent } from "@/server/events";
import { ensureSolutionsDivider } from "@/server/solutionsDivider";
import { FONT_ROLE_KEYS, fontFamilyFromFileName, PAGE_LAYOUT_IDS, parseBookFonts, type FontStyleConfig } from "@/lib/constants";

const fontRolePatch = z
  .object({
    family: z.string().min(1).max(120).optional(),
    source: z.enum(["google", "local"]).optional(),
    assetId: z.string().optional(),
    sizePt: z.number().min(4).max(200).optional(),
    weight: z.number().min(100).max(900).optional(),
    strokeWidthPx: z.number().min(0).max(20).optional(),
    strokeColor: z.string().max(40).optional(),
    hollowFill: z.boolean().optional(),
  })
  .strict();

const updateBookSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  subTitle: z.string().max(300).nullable().optional(),
  theme: z.string().max(200).nullable().optional(),
  abbreviatedTheme: z.string().max(100).nullable().optional(),
  personaId: z.string().nullable().optional(),
  bookType: z.string().optional(),
  bookSize: z.enum(["letter", "trade", "novel", "digest", "a4", "landscape", "square"]).optional(),
  bylineLabel: z.string().max(120).optional(),
  bylines: z.string().max(200).nullable().optional(),
  publisher: z.string().max(200).nullable().optional(),
  copyright: z.string().max(200).nullable().optional(),
  insideGutterIn: z.number().min(0.25).max(2.0).optional(),
  outsideMarginIn: z.number().min(0.25).max(2.0).optional(),
  topMarginIn: z.number().min(0.25).max(2.0).optional(),
  bottomMarginIn: z.number().min(0.25).max(2.0).optional(),
  alternatingGutters: z.boolean().optional(),
  showPageNumbers: z.boolean().optional(),
  includeToc: z.boolean().optional(),
  defaultLayout: z.enum(PAGE_LAYOUT_IDS as [string, ...string[]]).optional(),
  fonts: z.record(z.string(), z.unknown()).optional(),
  /** Change individual text roles without resending the whole fonts object:
   *  { heading: { source: "local", assetId: "<font asset>" }, body: { family: "Lora", sizePt: 11 } } */
  fontRoles: z.partialRecord(z.enum(FONT_ROLE_KEYS), fontRolePatch).optional(),
  status: z.enum(["draft", "in_review", "approved", "published", "archived"]).optional(),
});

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
      project: { select: { id: true, title: true, slug: true } },
      persona: true,
      pages: {
        orderBy: { order: "asc" },
        include: {
          takes: {
            orderBy: [{ isActive: "desc" }, { takeNumber: "desc" }],
            include: { asset: true },
          },
          comments: { orderBy: { createdAt: "desc" } },
        },
      },
      comments: { orderBy: { createdAt: "desc" } },
    },
  });

  if (!book) {
    return NextResponse.json({ error: "Book not found" }, { status: 404 });
  }

  return NextResponse.json({ book });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ bookId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { bookId } = await context.params;
  const existing = await prisma.book.findUnique({ where: { id: bookId } });
  if (!existing) {
    return NextResponse.json({ error: "Book not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = updateBookSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const actor = extractActor(req);
  const { fonts: fontsIn, fontRoles, ...rest } = parsed.data;
  let fonts = fontsIn;
  if (fontRoles) {
    const merged: Record<string, unknown> = { ...parseBookFonts(fontsIn ? JSON.stringify(fontsIn) : existing.fontsJson) };
    for (const [role, patch] of Object.entries(fontRoles)) {
      const next: FontStyleConfig = { ...(merged[role] as FontStyleConfig), ...patch };
      if (patch.assetId) {
        const asset = await prisma.asset.findUnique({ where: { id: patch.assetId }, select: { name: true, mediaType: true } });
        if (!asset || asset.mediaType !== "font") {
          return NextResponse.json({ error: `fontRoles.${role}.assetId is not an uploaded font` }, { status: 400 });
        }
        next.source = "local";
        if (!patch.family) next.family = fontFamilyFromFileName(asset.name);
      } else if (patch.family && !patch.source) {
        next.source = "google";
      }
      if (next.source === "google") delete next.assetId;
      merged[role] = next;
    }
    fonts = merged;
  }
  const book = await prisma.book.update({
    where: { id: bookId },
    data: {
      ...rest,
      ...(fonts !== undefined ? { fontsJson: JSON.stringify(fonts) } : {}),
    },
  });

  if (fonts && fonts.solutionPlacement === "grouped_at_back") {
    await ensureSolutionsDivider(book.id, actor);
  }

  await recordEvent({
    projectId: existing.projectId,
    bookId: book.id,
    eventType: "book_updated",
    message: `Updated settings for book "${book.title}"`,
    actor,
  });

  return NextResponse.json({ book });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ bookId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { bookId } = await context.params;
  const existing = await prisma.book.findUnique({ where: { id: bookId } });
  if (!existing) {
    return NextResponse.json({ error: "Book not found" }, { status: 404 });
  }

  await prisma.book.delete({ where: { id: bookId } });
  return NextResponse.json({ deleted: true, id: bookId });
}

