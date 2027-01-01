import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkAgentAuth, extractActor } from "@/server/context";
import { recordEvent } from "@/server/events";
import { saveMediaFile } from "@/server/storage";

export async function GET(req: NextRequest) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { searchParams } = new URL(req.url);
  const scope = searchParams.get("scope") || "all"; // all | project | shared | project_and_shared (needs projectId)
  const projectId = searchParams.get("projectId");
  const mediaType = searchParams.get("mediaType"); // image | font
  const includeArchived = searchParams.get("includeArchived") === "true";

  const where: Record<string, unknown> = {};
  if (!includeArchived) where.isArchived = false;
  if (mediaType) where.mediaType = mediaType;

  if (scope === "shared") {
    where.projectId = null;
  } else if (scope === "project" && projectId) {
    where.projectId = projectId;
  } else if (projectId && scope !== "all") {
    where.OR = [{ projectId }, { projectId: null }];
  }

  const assets = await prisma.asset.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: {
      project: { select: { id: true, title: true } },
      _count: { select: { takes: true } },
    },
  });

  return NextResponse.json({ assets });
}

export async function POST(req: NextRequest) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const contentType = req.headers.get("content-type") || "";
  if (!contentType.includes("multipart/form-data")) {
    return NextResponse.json({ error: "Expected multipart/form-data with a 'file' field" }, { status: 400 });
  }

  const formData = await req.formData();
  const file = formData.get("file");
  if (!file || !(file instanceof File)) {
    return NextResponse.json({ error: "Missing 'file' upload field" }, { status: 400 });
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const mediaType = formData.get("mediaType") === "font" ? "font" : "image";
  const projectId = (formData.get("projectId") as string | null)?.trim() || null;
  const name = (formData.get("name") as string | null)?.trim() || file.name || "upload";
  const mimeType = file.type || (mediaType === "font" ? "font/ttf" : "image/png");

  const saved = await saveMediaFile({
    buffer,
    originalName: name,
    mimeType,
    mediaType,
  });

  const actor = extractActor(req);
  const rawTags = (formData.get("tags") as string | null)?.trim();
  let tagsJson: string | null = null;
  if (rawTags) {
    try {
      const parsed = JSON.parse(rawTags);
      tagsJson = JSON.stringify(Array.isArray(parsed) ? parsed : [rawTags]);
    } catch {
      tagsJson = JSON.stringify(rawTags.split(",").map((t) => t.trim()).filter(Boolean));
    }
  }

  const tempAsset = await prisma.asset.create({
    data: {
      projectId,
      name,
      mediaType,
      tags: tagsJson,
      filePath: saved.filePath,
      fileUrl: "/api/media/pending/file",
      mimeType,
      fileSize: saved.fileSize,
      width: saved.width,
      height: saved.height,
      hash: saved.hash,
      uploadedBy: actor.authorName,
      uploadedVia: actor.source,
      notes: (formData.get("notes") as string | null) || null,
      sourceType: (formData.get("sourceType") as string | null) || "uploaded",
      generatorModel: (formData.get("generatorModel") as string | null) || null,
      prompt: (formData.get("prompt") as string | null) || null,
      negativePrompt: (formData.get("negativePrompt") as string | null) || null,
      seed: (formData.get("seed") as string | null) || null,
      inputAssetIds: (formData.get("inputAssetIds") as string | null) || null,
      paramsJson: (formData.get("paramsJson") as string | null) || null,
    },
  });

  const asset = await prisma.asset.update({
    where: { id: tempAsset.id },
    data: { fileUrl: `/api/media/${tempAsset.id}/file` },
  });

  await recordEvent({
    projectId,
    eventType: "asset_uploaded",
    message: `Uploaded ${mediaType} "${asset.name}"`,
    actor,
  });

  return NextResponse.json({ asset }, { status: 201 });
}

