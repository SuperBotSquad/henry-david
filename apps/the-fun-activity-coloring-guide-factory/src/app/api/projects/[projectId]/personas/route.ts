import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkAgentAuth, extractActor } from "@/server/context";
import { recordEvent } from "@/server/events";

const createPersonaSchema = z.object({
  name: z.string().min(1).max(120),
  characterName: z.string().min(1).max(120),
  characterDescription: z.string().max(4000).nullable().optional(),
  constitution: z.string().max(8000).nullable().optional(),
  website: z.string().max(300).nullable().optional(),
  themePresets: z.array(z.object({ label: z.string(), theme: z.string(), abbreviatedTheme: z.string().optional() })).optional(),
  defaultImages: z.record(z.string(), z.string()).optional(),
  isActive: z.boolean().optional(),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { projectId } = await context.params;
  const personas = await prisma.persona.findMany({
    where: { projectId },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json({ personas });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { projectId } = await context.params;
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = createPersonaSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const actor = extractActor(req);
  const existingCount = await prisma.persona.count({ where: { projectId } });
  const isActive = parsed.data.isActive ?? existingCount === 0;

  if (isActive) {
    await prisma.persona.updateMany({ where: { projectId }, data: { isActive: false } });
  }

  const persona = await prisma.persona.create({
    data: {
      projectId,
      name: parsed.data.name.trim(),
      characterName: parsed.data.characterName.trim(),
      characterDescription: parsed.data.characterDescription?.trim() || null,
      constitution: parsed.data.constitution?.trim() || null,
      website: parsed.data.website?.trim() || null,
      themePresetsJson: parsed.data.themePresets ? JSON.stringify(parsed.data.themePresets) : null,
      defaultImagesJson: parsed.data.defaultImages ? JSON.stringify(parsed.data.defaultImages) : null,
      isActive,
    },
  });

  await recordEvent({
    projectId,
    eventType: "persona_created",
    message: `Created persona "${persona.name}" (${persona.characterName})`,
    actor,
  });

  return NextResponse.json({ persona }, { status: 201 });
}

