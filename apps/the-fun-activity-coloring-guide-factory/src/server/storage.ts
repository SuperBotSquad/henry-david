import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

export function getStorageRoot(): string {
  const configured = process.env.STORAGE_DIR || "./storage";
  const resolved = path.isAbsolute(configured) ? configured : path.resolve(process.cwd(), configured);
  for (const sub of ["", "media", "fonts", "exports"]) {
    const dir = sub ? path.join(resolved, sub) : resolved;
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  }
  return resolved;
}

export function sha256Buffer(buf: Buffer): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

export function safeExtension(filename: string, mimeType?: string): string {
  const ext = path.extname(filename).toLowerCase().replace(/[^.a-z0-9]/g, "");
  if (ext) return ext;
  if (mimeType?.includes("png")) return ".png";
  if (mimeType?.includes("jpeg") || mimeType?.includes("jpg")) return ".jpg";
  if (mimeType?.includes("webp")) return ".webp";
  if (mimeType?.includes("svg")) return ".svg";
  if (mimeType?.includes("woff2")) return ".woff2";
  if (mimeType?.includes("ttf") || mimeType?.includes("truetype")) return ".ttf";
  if (mimeType?.includes("otf") || mimeType?.includes("opentype")) return ".otf";
  return ".bin";
}

export async function saveMediaFile(params: {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  mediaType: "image" | "font";
}): Promise<{
  filePath: string;
  fileSize: number;
  hash: string;
  width: number | null;
  height: number | null;
}> {
  const root = getStorageRoot();
  const hash = sha256Buffer(params.buffer);
  const ext = safeExtension(params.originalName, params.mimeType);
  const folder = params.mediaType === "font" ? "fonts" : "media";
  const relPath = `${folder}/${hash.slice(0, 16)}-${Date.now()}${ext}`;
  const absPath = path.join(root, relPath);

  fs.writeFileSync(absPath, params.buffer);

  let width: number | null = null;
  let height: number | null = null;
  if (params.mediaType === "image" && !params.mimeType.includes("svg")) {
    try {
      const meta = await sharp(params.buffer).metadata();
      width = meta.width ?? null;
      height = meta.height ?? null;
    } catch {
      // Non-raster or unreadable metadata; keep null
    }
  }

  return {
    filePath: relPath,
    fileSize: params.buffer.length,
    hash,
    width,
    height,
  };
}

export function readStorageFile(relPath: string): Buffer | null {
  const root = getStorageRoot();
  const absPath = path.resolve(root, relPath);
  if (!absPath.startsWith(root)) return null;
  if (!fs.existsSync(absPath)) return null;
  return fs.readFileSync(absPath);
}

export function deleteStorageFile(relPath: string): void {
  const root = getStorageRoot();
  const absPath = path.resolve(root, relPath);
  if (absPath.startsWith(root) && fs.existsSync(absPath)) {
    fs.unlinkSync(absPath);
  }
}

export interface ImageEditOps {
  rotate?: 0 | 90 | 180 | 270;
  flipH?: boolean;
  flipV?: boolean;
  brightness?: number; // 0.5 to 1.5 (1 = normal)
  contrast?: number; // 0.5 to 2.0 (1 = normal)
  saturation?: number; // 0 to 2.0 (1 = normal)
  cleanEdges?: boolean; // crisp B&W line art threshold cleanup
  trimAndSquare?: boolean; // trim whitespace/transparent border & pad to 1:1 white square
  crop?: { left: number; top: number; width: number; height: number };
  /** Print prep for black & white books: */
  grayscale?: boolean; // drop colour (KDP B&W interiors print grey anyway; this controls how)
  whiten?: number; // 200-254: everything this light or lighter becomes pure white (removes faint grey boxes/paper texture)
  upscaleTo?: number; // long edge in px; enlarges smaller images (Lanczos + light sharpen) toward 300 DPI at print size
}

export async function applyImageEdits(sourceBuffer: Buffer, ops: ImageEditOps): Promise<{
  buffer: Buffer;
  width: number | null;
  height: number | null;
  steps: string[];
}> {
  let pipeline = sharp(sourceBuffer);
  const steps: string[] = [];

  if (ops.crop && ops.crop.width > 0 && ops.crop.height > 0) {
    pipeline = pipeline.extract({
      left: Math.max(0, Math.round(ops.crop.left)),
      top: Math.max(0, Math.round(ops.crop.top)),
      width: Math.max(1, Math.round(ops.crop.width)),
      height: Math.max(1, Math.round(ops.crop.height)),
    });
    steps.push(`crop(${ops.crop.left},${ops.crop.top},${ops.crop.width}x${ops.crop.height})`);
  }

  if (ops.rotate) {
    pipeline = pipeline.rotate(ops.rotate);
    steps.push(`rotate(${ops.rotate})`);
  }

  if (ops.flipH) {
    pipeline = pipeline.flop();
    steps.push("flipH");
  }

  if (ops.flipV) {
    pipeline = pipeline.flip();
    steps.push("flipV");
  }

  if (
    (ops.brightness !== undefined && ops.brightness !== 1) ||
    (ops.saturation !== undefined && ops.saturation !== 1)
  ) {
    pipeline = pipeline.modulate({
      brightness: ops.brightness ?? 1,
      saturation: ops.saturation ?? 1,
    });
    steps.push(`modulate(b=${ops.brightness ?? 1},s=${ops.saturation ?? 1})`);
  }

  if (ops.contrast !== undefined && ops.contrast !== 1) {
    const a = ops.contrast;
    const b = -(128 * a) + 128;
    pipeline = pipeline.linear(a, b);
    steps.push(`contrast(${a})`);
  }

  if (ops.cleanEdges) {
    pipeline = pipeline
      .flatten({ background: { r: 255, g: 255, b: 255 } })
      .grayscale()
      .normalize()
      .threshold(185);
    steps.push("cleanEdges(bw-threshold)");
  }

  let outBuffer = await pipeline.png().toBuffer();

  if (ops.trimAndSquare) {
    const trimmed = await sharp(outBuffer)
      .flatten({ background: { r: 255, g: 255, b: 255 } })
      .trim()
      .toBuffer();
    const meta = await sharp(trimmed).metadata();
    const side = Math.max(meta.width ?? 512, meta.height ?? 512) + 32;
    outBuffer = await sharp(trimmed)
      .resize({
        width: side,
        height: side,
        fit: "contain",
        background: { r: 255, g: 255, b: 255, alpha: 1 },
      })
      .png()
      .toBuffer();
    steps.push("trimAndSquare");
  }

  if (ops.upscaleTo || ops.grayscale || ops.whiten) {
    const meta = await sharp(outBuffer).metadata();
    let prep = sharp(outBuffer).flatten({ background: { r: 255, g: 255, b: 255 } });
    const longEdge = Math.max(meta.width ?? 0, meta.height ?? 0);
    if (ops.upscaleTo && longEdge > 0 && ops.upscaleTo > longEdge) {
      const scale = ops.upscaleTo / longEdge;
      prep = prep.resize({ width: Math.round((meta.width ?? 0) * scale), height: Math.round((meta.height ?? 0) * scale), kernel: "lanczos3" }).sharpen({ sigma: 0.7 });
      steps.push(`upscale(${longEdge}->${ops.upscaleTo}px)`);
    }
    if (ops.grayscale) {
      prep = prep.grayscale();
      steps.push("grayscale");
    }
    if (ops.whiten) {
      const t = Math.max(200, Math.min(254, ops.whiten));
      prep = prep.linear(255 / t, 0);
      steps.push(`whiten(>=${t})`);
    }
    outBuffer = await (ops.grayscale ? prep.toColourspace("b-w") : prep).png({ compressionLevel: 9 }).toBuffer();
  }

  const finalMeta = await sharp(outBuffer).metadata();
  return {
    buffer: outBuffer,
    width: finalMeta.width ?? null,
    height: finalMeta.height ?? null,
    steps,
  };
}

/**
 * Delete media/font files on disk that no asset row refers to (left behind by older versions,
 * crashes, or deletes that bypassed the file). Files younger than `minAgeMs` are kept so an
 * upload that is still being saved is never touched. Returns the removed relative paths.
 */
export function sweepOrphanFiles(knownPaths: Set<string>, minAgeMs = 10 * 60 * 1000): string[] {
  const root = getStorageRoot();
  const removed: string[] = [];
  const now = Date.now();
  for (const folder of ["media", "fonts"]) {
    const dir = path.join(root, folder);
    for (const name of fs.readdirSync(dir)) {
      const rel = `${folder}/${name}`;
      if (knownPaths.has(rel)) continue;
      const abs = path.join(dir, name);
      const stat = fs.statSync(abs);
      if (!stat.isFile() || now - stat.mtimeMs < minAgeMs) continue;
      fs.unlinkSync(abs);
      removed.push(rel);
    }
  }
  return removed;
}
