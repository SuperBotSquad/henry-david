import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkAgentAuth, extractActor } from "@/server/context";
import { recordEvent } from "@/server/events";
import { deleteStorageFile } from "@/server/storage";

const updateProjectSchema = z.object({
  title: z.string().min(1).max(160).optional(),
  description: z.string().max(2000).nullable().optional(),
  status: z.enum(["active", "archived"]).optional(),
  tags: z.array(z.string()).optional(),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { projectId } = await context.params;
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: {
      personas: { orderBy: { createdAt: "asc" } },
      books: {
        orderBy: [{ order: "asc" }, { updatedAt: "desc" }],
        include: {
          pages: { select: { id: true, status: true, visible: true } },
          _count: { select: { comments: { where: { resolved: false } } } },
        },
      },
      assets: { where: { isArchived: false }, orderBy: { createdAt: "desc" } },
      comments: { orderBy: { createdAt: "desc" } },
    },
  });

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  return NextResponse.json({ project });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { projectId } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = updateProjectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const existing = await prisma.project.findUnique({ where: { id: projectId } });
  if (!existing) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const actor = extractActor(req);
  const project = await prisma.project.update({
    where: { id: projectId },
    data: {
      ...(parsed.data.title !== undefined ? { title: parsed.data.title.trim() } : {}),
      ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
      ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
      ...(parsed.data.tags !== undefined ? { tags: JSON.stringify(parsed.data.tags) } : {}),
    },
  });

  await recordEvent({
    projectId: project.id,
    eventType: "project_updated",
    message: `Updated project "${project.title}"`,
    actor,
  });

  return NextResponse.json({ project });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { projectId } = await context.params;
  const existing = await prisma.project.findUnique({ where: { id: projectId } });
  if (!existing) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  // The project's media rows go with it (cascade); remove their files from disk too.
  const files = await prisma.asset.findMany({ where: { projectId }, select: { filePath: true } });
  await prisma.project.delete({ where: { id: projectId } });
  for (const f of files) deleteStorageFile(f.filePath);
  return NextResponse.json({ deleted: true, id: projectId, filesRemoved: files.length });
}

