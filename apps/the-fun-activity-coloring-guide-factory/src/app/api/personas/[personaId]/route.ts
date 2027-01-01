import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkAgentAuth, extractActor } from "@/server/context";
import { recordEvent } from "@/server/events";

const updatePersonaSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  characterName: z.string().min(1).max(120).optional(),
  characterDescription: z.string().max(4000).nullable().optional(),
  constitution: z.string().max(8000).nullable().optional(),
  website: z.string().max(300).nullable().optional(),
  themePresets: z.array(z.object({ label: z.string(), theme: z.string(), abbreviatedTheme: z.string().optional() })).optional(),
  defaultImages: z.record(z.string(), z.string()).optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ personaId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { personaId } = await context.params;
  const existing = await prisma.persona.findUnique({ where: { id: personaId } });
  if (!existing) {
    return NextResponse.json({ error: "Persona not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = updatePersonaSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  if (parsed.data.isActive) {
    await prisma.persona.updateMany({
      where: { projectId: existing.projectId, id: { not: personaId } },
      data: { isActive: false },
    });
  }

  const actor = extractActor(req);
  const persona = await prisma.persona.update({
    where: { id: personaId },
    data: {
      ...(parsed.data.name !== undefined ? { name: parsed.data.name.trim() } : {}),
      ...(parsed.data.characterName !== undefined ? { characterName: parsed.data.characterName.trim() } : {}),
      ...(parsed.data.characterDescription !== undefined ? { characterDescription: parsed.data.characterDescription } : {}),
      ...(parsed.data.constitution !== undefined ? { constitution: parsed.data.constitution } : {}),
      ...(parsed.data.website !== undefined ? { website: parsed.data.website } : {}),
      ...(parsed.data.themePresets !== undefined ? { themePresetsJson: JSON.stringify(parsed.data.themePresets) } : {}),
      ...(parsed.data.defaultImages !== undefined ? { defaultImagesJson: JSON.stringify(parsed.data.defaultImages) } : {}),
      ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
    },
  });

  await recordEvent({
    projectId: existing.projectId,
    eventType: "persona_updated",
    message: `Updated persona "${persona.name}"`,
    actor,
  });

  return NextResponse.json({ persona });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ personaId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { personaId } = await context.params;
  const existing = await prisma.persona.findUnique({ where: { id: personaId } });
  if (!existing) {
    return NextResponse.json({ error: "Persona not found" }, { status: 404 });
  }

  await prisma.persona.delete({ where: { id: personaId } });
  return NextResponse.json({ deleted: true, id: personaId });
}

