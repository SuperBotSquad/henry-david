/**
 * Book backup & restore — a complete, portable copy of one book that can be moved to
 * another machine (or restored on this one) with nothing lost.
 *
 * A backup (format "facgf-book-backup", version 2) carries:
 *   - the book's settings (every field), its persona, every page (status included),
 *   - every image take on every page,
 *   - every media file the book refers to: take images, persona default images, local
 *     font files, and images referenced only by page history (so Undo keeps working),
 *   - book and page comments (with their resolution state),
 *   - page history (undo / Trash).
 *
 * ZIP layout: book.json (the manifest below), print.html (opens offline: images point at
 * the bundled files), media/<assetId>-<name> (one file per asset).
 * JSON export = the same manifest without files (restores fully only where the media
 * already exists, e.g. on the same machine).
 *
 * Import accepts version 2, and version 1 (the 0.4.x ZIP / JSON, which had the same
 * media layout but no explicit asset list), normalised to version 2 first.
 *
 * IDs: kept as they are when they are free on the target (moving between machines),
 * so history snapshots stay valid. When the book already exists here (restoring a
 * second copy), every book-owned id (book, pages, takes, comments, revisions, and ids
 * inside history snapshots) gets a fresh id, and ids inside JSON fields are rewritten
 * to match. Media identical to a file already in the library is reused, not duplicated.
 */
import crypto from "node:crypto";
import JSZip from "jszip";
import { prisma } from "@/lib/prisma";
import { migrateRetiredPage } from "@/lib/constants";
import { APP_VERSION } from "@/lib/version";
import type { ActorContext } from "./context";
import { recordEvent } from "./events";
import { renderBookPrintHtml } from "./printHtml";
import { deleteStorageFile, readStorageFile, saveMediaFile, sha256Buffer } from "./storage";

export const BACKUP_FORMAT = "facgf-book-backup";
export const BACKUP_VERSION = 2;

type Row = Record<string, unknown>;

export interface BookBackupManifest {
  format: typeof BACKUP_FORMAT;
  version: number;
  appVersion: string;
  exportedAt: string;
  project: { title: string; description: string | null } | null;
  book: Row;
  persona: Row | null;
  pages: (Row & { takes: Row[] })[];
  comments: Row[];
  revisions: Row[];
  assets: (Row & { file: string | null })[];
  warnings?: string[];
}

export interface ImportSummary {
  book: Row;
  imported: {
    pages: number;
    takes: number;
    comments: number;
    revisions: number;
    assetsCreated: number;
    assetsReused: number;
    personaCreated: boolean;
  };
  idsRemapped: boolean;
  warnings: string[];
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function newId(): string {
  return `c${Date.now().toString(36)}${crypto.randomBytes(8).toString("hex")}`;
}

function safeFileName(name: string): string {
  return name.replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 80) || "file";
}

/** Collect every value stored under an "assetId" key anywhere in a JSON value. */
function collectAssetIds(value: unknown, out: Set<string>): void {
  if (Array.isArray(value)) {
    value.forEach((v) => collectAssetIds(v, out));
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      if (k === "assetId" && typeof v === "string" && v) out.add(v);
      else collectAssetIds(v, out);
    }
  }
}

function parseJson(raw: unknown): unknown {
  if (typeof raw !== "string" || !raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Rewrite every old id in a string to its new id (ids are unique cuid-style strings). */
function remapText<T extends string | null | undefined>(text: T, map: Map<string, string>): T {
  if (typeof text !== "string" || !text || map.size === 0) return text;
  let out: string = text;
  for (const [from, to] of map) {
    if (from !== to && out.includes(from)) out = out.split(from).join(to);
  }
  return out as T;
}

function asDate(v: unknown): Date | undefined {
  if (!v) return undefined;
  const d = new Date(v as string);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

function str(v: unknown): string | null {
  return v === undefined || v === null ? null : String(v);
}

function pick<T>(v: unknown, fallback: T): T {
  return v === undefined || v === null ? fallback : (v as T);
}

// ---------------------------------------------------------------------------
// export
// ---------------------------------------------------------------------------

const BOOK_INCLUDE = {
  project: { select: { title: true, description: true } },
  persona: true,
  pages: { orderBy: { order: "asc" as const }, include: { takes: { include: { asset: true } }, comments: true } },
  comments: true,
  pageRevisions: { orderBy: { createdAt: "asc" as const } },
};

export async function buildBookBackup(bookId: string): Promise<{
  manifest: BookBackupManifest;
  files: Map<string, Buffer>;
  printHtml: string;
  title: string;
} | null> {
  const book = await prisma.book.findUnique({ where: { id: bookId }, include: BOOK_INCLUDE });
  if (!book) return null;

  const warnings: string[] = [];
  const assetIds = new Set<string>();
  for (const p of book.pages) {
    for (const t of p.takes) assetIds.add(t.assetId);
    collectAssetIds(parseJson(p.dataJson), assetIds);
  }
  collectAssetIds(parseJson(book.fontsJson), assetIds);
  const personaImages = parseJson(book.persona?.defaultImagesJson);
  if (personaImages && typeof personaImages === "object") {
    for (const v of Object.values(personaImages as Row)) if (typeof v === "string" && v) assetIds.add(v);
  }
  for (const r of book.pageRevisions) collectAssetIds(parseJson(r.snapshotJson), assetIds);

  const assets = await prisma.asset.findMany({ where: { id: { in: [...assetIds] } } });
  const files = new Map<string, Buffer>();
  const assetRows: BookBackupManifest["assets"] = [];
  for (const a of assets) {
    const buf = readStorageFile(a.filePath);
    let file: string | null = null;
    if (buf) {
      file = `media/${a.id}-${safeFileName(a.name)}`;
      files.set(file, buf);
    } else {
      warnings.push(`Media file missing on disk for asset ${a.id} (${a.name}); exported without its file.`);
    }
    const { filePath: _fp, ...rest } = a;
    assetRows.push({ ...rest, file });
  }
  const found = new Set(assets.map((a) => a.id));
  for (const id of assetIds) if (!found.has(id)) warnings.push(`Asset ${id} is referenced but no longer exists; skipped.`);

  const { project, persona, pages, comments, pageRevisions, ...bookRow } = book;
  const manifest: BookBackupManifest = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    appVersion: APP_VERSION,
    exportedAt: new Date().toISOString(),
    project: project ? { title: project.title, description: project.description } : null,
    book: bookRow,
    persona: persona ?? null,
    pages: pages.map(({ takes, comments: _c, ...p }) => ({
      ...p,
      takes: takes.map(({ asset: _a, ...t }) => t),
    })),
    comments: [...comments, ...pages.flatMap((p) => p.comments)],
    revisions: pageRevisions,
    assets: assetRows,
    ...(warnings.length ? { warnings } : {}),
  };

  // print.html that opens offline from the unzipped folder
  let printHtml = renderBookPrintHtml(book);
  for (const a of assetRows) {
    if (a.file) printHtml = printHtml.split(`/api/media/${a.id}/file`).join(a.file);
  }

  return { manifest, files, printHtml, title: book.title };
}

export async function buildBookBackupZip(bookId: string): Promise<{ bytes: Uint8Array; title: string } | null> {
  const built = await buildBookBackup(bookId);
  if (!built) return null;
  const zip = new JSZip();
  zip.file("book.json", JSON.stringify(built.manifest, null, 2));
  zip.file("print.html", built.printHtml);
  for (const [name, buf] of built.files) zip.file(name, buf);
  const bytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE", compressionOptions: { level: 6 } });
  return { bytes, title: built.title };
}

// ---------------------------------------------------------------------------
// import
// ---------------------------------------------------------------------------

/** Read a backup from ZIP bytes or JSON text. */
export async function readBackup(input: Buffer): Promise<{ manifest: BookBackupManifest; files: Map<string, Buffer> }> {
  const isZip = input.length > 4 && input[0] === 0x50 && input[1] === 0x4b;
  if (!isZip) return { manifest: normaliseManifest(JSON.parse(input.toString("utf-8"))), files: new Map() };

  const zip = await JSZip.loadAsync(input);
  const entry = zip.file("book.json");
  if (!entry) throw new BackupError("ZIP has no book.json - is this a Book Factory backup?");
  const manifest = normaliseManifest(JSON.parse(await entry.async("string")));
  const files = new Map<string, Buffer>();
  for (const a of manifest.assets) {
    if (a.file) {
      const f = zip.file(a.file);
      if (f) files.set(a.file, Buffer.from(await f.async("uint8array")));
    }
  }
  return { manifest, files };
}

export class BackupError extends Error {}

/** Accept version 2 as-is; convert the 0.4.x format ({ book: {..., pages, persona, comments}, pages }). */
export function normaliseManifest(raw: unknown): BookBackupManifest {
  if (!raw || typeof raw !== "object") throw new BackupError("Backup is not a JSON object.");
  const data = raw as Row;
  if (data.format === BACKUP_FORMAT) {
    if (Number(data.version) > BACKUP_VERSION) {
      throw new BackupError(`Backup version ${data.version} is newer than this app understands (${BACKUP_VERSION}). Update the app.`);
    }
    const m = data as unknown as BookBackupManifest;
    if (!m.book || !m.book.title) throw new BackupError("Backup has no book title.");
    return { ...m, pages: m.pages ?? [], comments: m.comments ?? [], revisions: m.revisions ?? [], assets: m.assets ?? [] };
  }

  // version 1
  const book = data.book as Row | undefined;
  if (!book || !book.title) {
    throw new BackupError("Invalid book backup (expected { book: { title, ... }, pages: [...] }).");
  }
  const rawPages = (Array.isArray(book.pages) ? book.pages : Array.isArray(data.pages) ? data.pages : []) as Row[];
  const assets = new Map<string, Row & { file: string | null }>();
  const comments: Row[] = Array.isArray(book.comments) ? [...(book.comments as Row[])] : [];
  const pages = rawPages.map((p) => {
    const takes = (Array.isArray(p.takes) ? p.takes : []) as Row[];
    for (const t of takes) {
      const a = t.asset as Row | undefined;
      if (a && typeof a.id === "string" && !assets.has(a.id)) {
        const { filePath: _fp, ...rest } = a;
        assets.set(a.id, { ...rest, file: `media/${a.id}-${a.name}` });
      }
    }
    if (Array.isArray(p.comments)) comments.push(...(p.comments as Row[]));
    const { comments: _c, ...pageRest } = p;
    return { ...pageRest, takes: takes.map(({ asset: _a, ...t }) => t) };
  });
  const { pages: _p, persona, comments: _bc, ...bookRow } = book;
  return {
    format: BACKUP_FORMAT,
    version: 1,
    appVersion: "0.4.x",
    exportedAt: String(data.exportedAt || ""),
    project: null,
    book: bookRow,
    persona: (persona as Row) || null,
    pages: pages as BookBackupManifest["pages"],
    comments,
    revisions: [],
    assets: [...assets.values()],
  };
}

/** Restore a backup into a project. Everything is created in one transaction. */
export async function importBookBackup(
  projectId: string,
  manifest: BookBackupManifest,
  files: Map<string, Buffer>,
  actor: ActorContext
): Promise<ImportSummary> {
  const warnings: string[] = [...(manifest.warnings ?? [])];
  const map = new Map<string, string>(); // old id -> new id (only where it changes)
  const src = manifest.book;
  const oldBookId = String(src.id ?? "");

  // ---- which ids are taken on this machine? --------------------------------
  const pageIds = new Set<string>(manifest.pages.map((p) => String(p.id)).filter(Boolean));
  const takeIds = new Set<string>(manifest.pages.flatMap((p) => p.takes.map((t) => String(t.id))).filter(Boolean));
  for (const r of manifest.revisions) {
    if (r.pageId) pageIds.add(String(r.pageId));
    const snap = parseJson(r.snapshotJson) as Row | null;
    if (snap && typeof snap.id === "string") pageIds.add(snap.id);
    if (snap && Array.isArray(snap.takes)) for (const t of snap.takes as Row[]) if (typeof t.id === "string") takeIds.add(t.id);
  }
  const commentIds = manifest.comments.map((c) => String(c.id)).filter(Boolean);
  const revisionIds = manifest.revisions.map((r) => String(r.id)).filter(Boolean);

  const bookExists = oldBookId ? Boolean(await prisma.book.findUnique({ where: { id: oldBookId }, select: { id: true } })) : false;
  const taken = async (ids: string[], find: (ids: string[]) => Promise<{ id: string }[]>) =>
    new Set(ids.length ? (await find(ids)).map((r) => r.id) : []);
  const [pagesTaken, takesTaken, commentsTaken, revisionsTaken] = await Promise.all([
    taken([...pageIds], (ids) => prisma.page.findMany({ where: { id: { in: ids } }, select: { id: true } })),
    taken([...takeIds], (ids) => prisma.take.findMany({ where: { id: { in: ids } }, select: { id: true } })),
    taken(commentIds, (ids) => prisma.comment.findMany({ where: { id: { in: ids } }, select: { id: true } })),
    taken(revisionIds, (ids) => prisma.pageRevision.findMany({ where: { id: { in: ids } }, select: { id: true } })),
  ]);
  // Restoring a second copy of a book that is already here: give every book-owned id a fresh one.
  const fresh = (id: string, isTaken: boolean) => {
    if (bookExists || isTaken) map.set(id, newId());
  };
  const bookId = bookExists || !oldBookId ? newId() : oldBookId;
  if (oldBookId && bookId !== oldBookId) map.set(oldBookId, bookId);
  pageIds.forEach((id) => fresh(id, pagesTaken.has(id)));
  takeIds.forEach((id) => fresh(id, takesTaken.has(id)));
  commentIds.forEach((id) => fresh(id, commentsTaken.has(id)));
  revisionIds.forEach((id) => fresh(id, revisionsTaken.has(id)));
  const id = (old: unknown) => {
    const s = String(old ?? "");
    return map.get(s) ?? s;
  };

  // ---- media: reuse identical files, otherwise write them -------------------
  const writtenFiles: string[] = [];
  const assetPlans: { create: boolean; data: Row }[] = [];
  const assetAvailable = new Set<string>();
  let assetsReused = 0;
  try {
    const existingAssets = await prisma.asset.findMany({
      where: { id: { in: manifest.assets.map((a) => String(a.id)) } },
      select: { id: true, hash: true, projectId: true, filePath: true },
    });
    const existingById = new Map(existingAssets.map((a) => [a.id, a]));
    for (const a of manifest.assets) {
      const oldId = String(a.id);
      const here = existingById.get(oldId);
      // Reuse an identical image only if this project owns it or it is shared: an image owned by
      // another project would vanish from the restored book if that project were deleted later.
      const reusable = here && (here.projectId === projectId || here.projectId === null);
      let buf = a.file ? files.get(a.file) : undefined;
      const hash = buf ? sha256Buffer(buf) : null;
      if (reusable && (!buf || here.hash === hash)) {
        assetsReused++;
        assetAvailable.add(oldId);
        continue;
      }
      if (!buf && here) buf = readStorageFile(here.filePath) ?? undefined; // JSON import: copy the file we already have
      if (!buf) {
        warnings.push(`No file for image "${a.name}" (${oldId}) in this backup and it is not in this library; its takes were skipped.`);
        continue;
      }
      const assetId = here ? newId() : oldId;
      if (assetId !== oldId) map.set(oldId, assetId);
      const saved = await saveMediaFile({
        buffer: buf,
        originalName: String(a.name || "image"),
        mimeType: String(a.mimeType || "image/png"),
        mediaType: a.mediaType === "font" ? "font" : "image",
      });
      writtenFiles.push(saved.filePath);
      assetAvailable.add(oldId);
      assetPlans.push({
        create: true,
        data: {
          id: assetId,
          projectId: a.projectId ? projectId : null,
          name: String(a.name || "image"),
          mediaType: a.mediaType === "font" ? "font" : "image",
          tags: str(a.tags),
          filePath: saved.filePath,
          fileUrl: `/api/media/${assetId}/file`,
          mimeType: String(a.mimeType || "image/png"),
          fileSize: saved.fileSize,
          width: saved.width,
          height: saved.height,
          hash: saved.hash,
          isArchived: Boolean(a.isArchived),
          uploadedBy: str(a.uploadedBy),
          uploadedVia: str(a.uploadedVia),
          notes: str(a.notes),
          sourceType: str(a.sourceType) ?? "uploaded",
          generatorModel: str(a.generatorModel),
          prompt: str(a.prompt),
          negativePrompt: str(a.negativePrompt),
          seed: str(a.seed),
          inputAssetIds: str(a.inputAssetIds),
          paramsJson: str(a.paramsJson),
          createdAt: asDate(a.createdAt),
        },
      });
    }

    // ---- persona -----------------------------------------------------------
    let personaId: string | null = null;
    let personaCreate: Row | null = null;
    const p = manifest.persona;
    if (p && p.id) {
      const here = await prisma.persona.findUnique({ where: { id: String(p.id) }, select: { id: true, projectId: true } });
      if (here && here.projectId === projectId) {
        personaId = here.id;
      } else {
        personaId = here ? newId() : String(p.id);
        if (personaId !== p.id) map.set(String(p.id), personaId);
        personaCreate = {
          id: personaId,
          projectId,
          name: String(p.name || "Persona"),
          characterName: String(p.characterName || p.name || "Character"),
          characterDescription: str(p.characterDescription),
          constitution: str(p.constitution),
          website: str(p.website),
          themePresetsJson: str(p.themePresetsJson),
          defaultImagesJson: str(p.defaultImagesJson),
          isActive: false,
          createdAt: asDate(p.createdAt),
        };
      }
    }

    // ---- write everything in one transaction -------------------------------
    const bookOrder = await prisma.book.count({ where: { projectId } });
    const counts = { pages: 0, takes: 0, comments: 0, revisions: 0 };
    await prisma.$transaction(
      async (tx) => {
        for (const plan of assetPlans) {
          const d = plan.data;
          await tx.asset.create({
            data: { ...d, inputAssetIds: remapText(d.inputAssetIds as string | null, map), paramsJson: remapText(d.paramsJson as string | null, map) } as never,
          });
        }
        if (personaCreate) {
          await tx.persona.create({ data: { ...personaCreate, defaultImagesJson: remapText(personaCreate.defaultImagesJson as string | null, map) } as never });
        }
        await tx.book.create({
          data: {
            id: bookId,
            projectId,
            personaId,
            title: bookExists ? `${String(src.title)} (restored copy)` : String(src.title),
            subTitle: str(src.subTitle),
            theme: str(src.theme),
            abbreviatedTheme: str(src.abbreviatedTheme),
            bookType: pick(src.bookType, "coloring_activity"),
            bookSize: pick(src.bookSize, "letter"),
            bylineLabel: pick(src.bylineLabel, "Written & Illustrated by"),
            bylines: str(src.bylines),
            publisher: str(src.publisher),
            copyright: str(src.copyright),
            insideGutterIn: typeof src.insideGutterIn === "number" ? src.insideGutterIn : 0.75,
            outsideMarginIn: typeof src.outsideMarginIn === "number" ? src.outsideMarginIn : 0.5,
            topMarginIn: typeof src.topMarginIn === "number" ? src.topMarginIn : 0.5,
            bottomMarginIn: typeof src.bottomMarginIn === "number" ? src.bottomMarginIn : 0.5,
            alternatingGutters: pick(src.alternatingGutters, true),
            showPageNumbers: pick(src.showPageNumbers, true),
            includeToc: pick(src.includeToc, true),
            defaultLayout: pick(src.defaultLayout, "spread_text_left"),
            fontsJson: remapText(str(src.fontsJson), map),
            status: pick(src.status, "draft"),
            order: bookOrder,
            createdAt: asDate(src.createdAt),
          },
        });

        for (let i = 0; i < manifest.pages.length; i++) {
          const pg = manifest.pages[i];
          const pageId = pg.id ? id(pg.id) : newId();
          let dataJson = typeof pg.dataJson === "string" ? pg.dataJson : pg.data ? JSON.stringify(pg.data) : null;
          let pageType = String(pg.pageType || "chapter");
          // Backups made before a page type was retired come back as its replacement (Copyright -> Plain Page).
          const migrated = migrateRetiredPage({ pageType, dataJson });
          if (migrated) ({ pageType, dataJson } = migrated);
          await tx.page.create({
            data: {
              id: pageId,
              bookId,
              section: String(pg.section || "chapter"),
              pageType,
              order: typeof pg.order === "number" ? pg.order : i + 1,
              title: String(pg.title || `Page ${i + 1}`),
              subTitle: str(pg.subTitle),
              bodyText: str(pg.bodyText),
              characterQuote: str(pg.characterQuote),
              layout: String(pg.layout || src.defaultLayout || "spread_text_left"),
              showQuote: pick(pg.showQuote, true),
              showChibis: pick(pg.showChibis, false),
              includeInToc: pick(pg.includeInToc, true),
              visible: pick(pg.visible, true),
              dataJson: remapText(dataJson, map),
              status: pick(pg.status, "draft"),
              statusUpdatedBy: str(pg.statusUpdatedBy) ?? actor.authorName,
              statusUpdatedVia: str(pg.statusUpdatedVia) ?? actor.source,
              createdAt: asDate(pg.createdAt),
            },
          });
          counts.pages++;
          for (const t of pg.takes) {
            if (!assetAvailable.has(String(t.assetId))) continue;
            await tx.take.create({
              data: {
                id: id(t.id),
                pageId,
                assetId: id(t.assetId),
                slot: pick(t.slot, "main"),
                takeNumber: typeof t.takeNumber === "number" ? t.takeNumber : 1,
                label: str(t.label),
                isActive: Boolean(t.isActive),
                rating: str(t.rating),
                feedback: str(t.feedback),
                notes: str(t.notes),
                createdBy: str(t.createdBy),
                createdVia: str(t.createdVia),
                createdAt: asDate(t.createdAt),
              },
            });
            counts.takes++;
          }
        }

        for (const c of manifest.comments) {
          await tx.comment.create({
            data: {
              id: id(c.id),
              projectId: c.projectId ? projectId : null,
              bookId: c.bookId ? bookId : null,
              pageId: c.pageId ? id(c.pageId) : null,
              authorName: String(c.authorName || "Operator"),
              authorType: pick(c.authorType, "human"),
              source: pick(c.source, "ui"),
              content: String(c.content || ""),
              resolved: Boolean(c.resolved),
              resolvedBy: str(c.resolvedBy),
              resolvedVia: str(c.resolvedVia),
              resolvedAt: asDate(c.resolvedAt) ?? null,
              createdAt: asDate(c.createdAt),
            },
          });
          counts.comments++;
        }

        for (const r of manifest.revisions) {
          await tx.pageRevision.create({
            data: {
              id: id(r.id),
              bookId,
              pageId: r.pageId ? id(r.pageId) : "",
              action: String(r.action || "update"),
              title: String(r.title || ""),
              pageType: String(r.pageType || ""),
              snapshotJson: remapText(String(r.snapshotJson || "{}"), map),
              authorName: String(r.authorName || "Operator"),
              authorType: pick(r.authorType, "human"),
              source: pick(r.source, "ui"),
              restoredAt: asDate(r.restoredAt) ?? null,
              createdAt: asDate(r.createdAt),
            },
          });
          counts.revisions++;
        }
      },
      { timeout: 120_000, maxWait: 30_000 }
    );

    await recordEvent({
      projectId,
      bookId,
      eventType: "book_imported",
      message: `Imported book "${String(src.title)}" (${counts.pages} pages, ${counts.takes} images)`,
      actor,
    });

    const book = await prisma.book.findUnique({ where: { id: bookId }, include: { pages: { orderBy: { order: "asc" } } } });
    return {
      book: book as unknown as Row,
      imported: {
        ...counts,
        assetsCreated: assetPlans.length,
        assetsReused,
        personaCreated: Boolean(personaCreate),
      },
      idsRemapped: map.size > 0,
      warnings,
    };
  } catch (err) {
    for (const f of writtenFiles) deleteStorageFile(f);
    throw err;
  }
}
