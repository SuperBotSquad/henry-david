import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkAgentAuth, extractActor, slugify } from "@/server/context";
import { recordEvent } from "@/server/events";

const createProjectSchema = z.object({
  title: z.string().min(1).max(160),
  description: z.string().max(2000).nullable().optional(),
  tags: z.array(z.string()).optional(),
});

export async function GET(req: NextRequest) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const projects = await prisma.project.findMany({
    orderBy: { updatedAt: "desc" },
    include: {
      personas: { select: { id: true, name: true, characterName: true, isActive: true } },
      books: {
        orderBy: { updatedAt: "desc" },
        include: {
          pages: { select: { id: true, status: true, visible: true } },
        },
      },
      _count: {
        select: {
          assets: true,
          comments: { where: { resolved: false } },
        },
      },
    },
  });

  return NextResponse.json({ projects });
}

export async function POST(req: NextRequest) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const body = await req.json().catch(() => null);
  const parsed = createProjectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const actor = extractActor(req);
  const baseSlug = slugify(parsed.data.title);
  let slug = baseSlug;
  let suffix = 2;
  while (await prisma.project.findUnique({ where: { slug } })) {
    slug = `${baseSlug}-${suffix++}`;
  }

  const project = await prisma.project.create({
    data: {
      title: parsed.data.title.trim(),
      slug,
      description: parsed.data.description?.trim() || null,
      tags: parsed.data.tags ? JSON.stringify(parsed.data.tags) : null,
    },
  });

  await recordEvent({
    projectId: project.id,
    eventType: "project_created",
    message: `Created project "${project.title}"`,
    actor,
  });

  return NextResponse.json({ project }, { status: 201 });
}

