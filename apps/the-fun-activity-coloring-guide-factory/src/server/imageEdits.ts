import type { Asset } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { applyImageEdits, readStorageFile, saveMediaFile, type ImageEditOps } from "./storage";

export interface EditActor {
  authorName: string;
  source: string;
}

export interface StageTarget {
  pageId: string;
  slot: string;
  setActive?: boolean;
  label?: string;
}

/**
 * Apply `ops` to an image asset, save the result as a new asset (provenance: inputAssetIds + steps),
 * and optionally stage it as a new take on one or more page slots. The original asset and takes are untouched.
 */
export async function createEditedImage(source: Asset, ops: ImageEditOps, actor: EditActor, stage: StageTarget[] = [], nameSuffix = "edited") {
  const rawBuf = readStorageFile(source.filePath);
  if (!rawBuf) throw new Error(`Source image file missing for asset ${source.id}`);
  const edited = await applyImageEdits(rawBuf, ops);
  const newName = `${source.name.replace(/\.[^.]+$/, "")}-${nameSuffix}.png`;
  const saved = await saveMediaFile({ buffer: edited.buffer, originalName: newName, mimeType: "image/png", mediaType: "image" });

  const created = await prisma.asset.create({
    data: {
      projectId: source.projectId,
      name: newName,
      mediaType: "image",
      tags: source.tags,
      filePath: saved.filePath,
      fileUrl: "/api/media/pending/file",
      mimeType: "image/png",
      fileSize: saved.fileSize,
      width: edited.width,
      height: edited.height,
      hash: saved.hash,
      uploadedBy: actor.authorName,
      uploadedVia: actor.source,
      sourceType: "edited",
      generatorModel: "sharp-editor",
      prompt: source.prompt,
      seed: source.seed,
      inputAssetIds: JSON.stringify([source.id]),
      paramsJson: JSON.stringify({ steps: edited.steps }),
    },
  });
  const asset = await prisma.asset.update({ where: { id: created.id }, data: { fileUrl: `/api/media/${created.id}/file` } });

  const takes = [];
  for (const t of stage) {
    const setActive = t.setActive ?? true;
    const maxTake = await prisma.take.aggregate({ where: { pageId: t.pageId, slot: t.slot }, _max: { takeNumber: true } });
    const takeNumber = (maxTake._max.takeNumber ?? 0) + 1;
    if (setActive) await prisma.take.updateMany({ where: { pageId: t.pageId, slot: t.slot }, data: { isActive: false } });
    takes.push(
      await prisma.take.create({
        data: {
          pageId: t.pageId,
          assetId: asset.id,
          slot: t.slot,
          takeNumber,
          label: t.label || `Take #${takeNumber} (Edited)`,
          isActive: setActive,
          rating: setActive ? "winner" : "candidate",
          createdBy: actor.authorName,
          createdVia: actor.source,
        },
        include: { asset: true },
      })
    );
  }
  return { asset, takes, steps: edited.steps };
}
