/**
 * Page history ("undo") — one snapshot of a page is saved BEFORE every change to it
 * (edit, image/take change, puzzle regeneration, delete, restore, and book-level reorder),
 * so any change can be reverted and a deleted page can be brought back (the "Trash").
 *
 * Scope: pages (their text/settings/data, their image takes, their position, and deletion).
 * Not covered: book settings, the media library, comments.
 *
 * The same functions back the UI (History panel, Undo toast) and the REST API (/api/.../history).
 */
import { prisma } from "@/lib/prisma";
import type { ActorContext } from "./context";
import { recordEvent } from "./events";

export type RevisionAction = "update" | "images" | "puzzle" | "delete" | "restore" | "reorder";

/** How many revisions to keep per page (delete entries are never pruned: they ARE the trash). */
export const MAX_REVISIONS_PER_PAGE = 100;

export interface TakeSnapshot {
  id: string;
  assetId: string;
  slot: string;
  takeNumber: number;
  label: string | null;
  isActive: boolean;
  rating: string | null;
  feedback: string | null;
  notes: string | null;
  createdBy: string | null;
  createdVia: string | null;
  createdAt: string;
}

export interface PageSnapshot {
  id: string;
  bookId: string;
  section: string;
  pageType: string;
  order: number;
  title: string;
  subTitle: string | null;
  bodyText: string | null;
  characterQuote: string | null;
  layout: string;
  showQuote: boolean;
  showChibis: boolean;
  includeInToc: boolean;
  visible: boolean;
  dataJson: string | null;
  status: string;
  takes: TakeSnapshot[];
}

export interface OrderSnapshot {
  orders: { id: string; order: number }[];
}

// ---------------------------------------------------------------------------
// Capture + compare
// ---------------------------------------------------------------------------

export async function capturePage(pageId: string): Promise<PageSnapshot | null> {
  const p = await prisma.page.findUnique({ where: { id: pageId }, include: { takes: true } });
  if (!p) return null;
  return {
    id: p.id,
    bookId: p.bookId,
    section: p.section,
    pageType: p.pageType,
    order: p.order,
    title: p.title,
    subTitle: p.subTitle,
    bodyText: p.bodyText,
    characterQuote: p.characterQuote,
    layout: p.layout,
    showQuote: p.showQuote,
    showChibis: p.showChibis,
    includeInToc: p.includeInToc,
    visible: p.visible,
    dataJson: p.dataJson,
    status: p.status,
    takes: p.takes
      .map((t) => ({
        id: t.id,
        assetId: t.assetId,
        slot: t.slot,
        takeNumber: t.takeNumber,
        label: t.label,
        isActive: t.isActive,
        rating: t.rating,
        feedback: t.feedback,
        notes: t.notes,
        createdBy: t.createdBy,
        createdVia: t.createdVia,
        createdAt: t.createdAt.toISOString(),
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  };
}

function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === "object") {
    return Object.fromEntries(
      Object.keys(v as Record<string, unknown>)
        .sort()
        .map((k) => [k, sortKeys((v as Record<string, unknown>)[k])])
    );
  }
  return v;
}

function parseObj(raw: string | null): Record<string, unknown> {
  if (!raw) return {};
  try {
    const v = JSON.parse(raw);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function canon(s: PageSnapshot): string {
  return JSON.stringify({ ...s, dataJson: sortKeys(parseObj(s.dataJson)) });
}

export function snapshotsEqual(a: PageSnapshot, b: PageSnapshot): boolean {
  return canon(a) === canon(b);
}

const SCALAR_FIELDS = [
  "title",
  "subTitle",
  "bodyText",
  "characterQuote",
  "layout",
  "showQuote",
  "showChibis",
  "includeInToc",
  "visible",
  "status",
  "section",
  "pageType",
  "order",
] as const;

/**
 * Names of what differs between two states of the same page, e.g.
 * ["bodyText", "data.instructionText", "image:character"]. Used to label history rows.
 */
export function changedFields(a: PageSnapshot | null, b: PageSnapshot | null): string[] {
  if (!a || !b) return [];
  const out: string[] = [];
  for (const f of SCALAR_FIELDS) if (a[f] !== b[f]) out.push(f);

  const da = parseObj(a.dataJson);
  const db = parseObj(b.dataJson);
  for (const k of [...new Set([...Object.keys(da), ...Object.keys(db)])].sort()) {
    if (JSON.stringify(sortKeys(da[k])) !== JSON.stringify(sortKeys(db[k]))) out.push(`data.${k}`);
  }

  const sig = (t: TakeSnapshot) => `${t.assetId}|${t.isActive}|${t.rating}|${t.label}|${t.slot}|${t.feedback}|${t.notes}`;
  const ta = new Map(a.takes.map((t) => [t.id, t]));
  const tb = new Map(b.takes.map((t) => [t.id, t]));
  const slots = new Set<string>();
  for (const [id, t] of ta) if (!tb.has(id) || sig(tb.get(id)!) !== sig(t)) slots.add(t.slot);
  for (const [id, t] of tb) if (!ta.has(id) || sig(ta.get(id)!) !== sig(t)) slots.add(t.slot);
  for (const s of [...slots].sort()) out.push(`image:${s}`);
  return out;
}

// ---------------------------------------------------------------------------
// Save
// ---------------------------------------------------------------------------

async function prune(bookId: string, pageId: string) {
  const old = await prisma.pageRevision.findMany({
    where: { bookId, pageId, action: { not: "delete" } },
    orderBy: { createdAt: "desc" },
    skip: MAX_REVISIONS_PER_PAGE,
    select: { id: true },
  });
  if (old.length) await prisma.pageRevision.deleteMany({ where: { id: { in: old.map((o) => o.id) } } });
}

/**
 * Save `before` (the page as it was before a change) as a revision.
 * If `after` is given and identical to `before`, nothing changed, so nothing is saved.
 * Returns the revision id, or null when skipped.
 */
export async function saveRevision(params: {
  before: PageSnapshot | null;
  after?: PageSnapshot | null;
  action: RevisionAction;
  actor: ActorContext;
}): Promise<string | null> {
  const { before, after, action, actor } = params;
  if (!before) return null;
  if (after && snapshotsEqual(before, after)) return null;
  const rev = await prisma.pageRevision.create({
    data: {
      bookId: before.bookId,
      pageId: before.id,
      action,
      title: before.title,
      pageType: before.pageType,
      snapshotJson: JSON.stringify(before),
      authorName: actor.authorName,
      authorType: actor.authorType,
      source: actor.source,
    },
  });
  await prune(before.bookId, before.id);
  return rev.id;
}

/** Convenience: capture a page's current state to use as a `before` for saveRevision. */
export const beforeChange = capturePage;

export async function captureOrders(bookId: string): Promise<OrderSnapshot> {
  const pages = await prisma.page.findMany({ where: { bookId }, orderBy: { order: "asc" }, select: { id: true, order: true } });
  return { orders: pages.map((p) => ({ id: p.id, order: p.order })) };
}

export async function saveOrderRevision(bookId: string, before: OrderSnapshot, actor: ActorContext): Promise<string | null> {
  const now = await captureOrders(bookId);
  if (JSON.stringify(now.orders) === JSON.stringify(before.orders)) return null;
  const rev = await prisma.pageRevision.create({
    data: {
      bookId,
      pageId: "",
      action: "reorder",
      title: "Page order",
      pageType: "book",
      snapshotJson: JSON.stringify(before),
      authorName: actor.authorName,
      authorType: actor.authorType,
      source: actor.source,
    },
  });
  await prune(bookId, "");
  return rev.id;
}

// ---------------------------------------------------------------------------
// List / read
// ---------------------------------------------------------------------------

export interface RevisionSummary {
  id: string;
  bookId: string;
  pageId: string;
  action: RevisionAction;
  title: string;
  pageType: string;
  authorName: string;
  authorType: string;
  source: string;
  createdAt: string;
  restoredAt: string | null;
  /** Does the page still exist in the book? (false = deleted → in the Trash until restored) */
  pageExists: boolean;
  /** What this change touched, e.g. ["title", "data.instructionText", "image:character"]. */
  changed: string[];
}

export async function listRevisions(
  bookId: string,
  opts: { pageId?: string; deleted?: boolean; limit?: number } = {}
): Promise<RevisionSummary[]> {
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  const where: Record<string, unknown> = { bookId };
  if (opts.pageId !== undefined) where.pageId = opts.pageId;
  if (opts.deleted) {
    where.action = "delete";
    where.restoredAt = null;
  }

  // For the trash we must filter AFTER checking the page is really gone, so over-fetch a little.
  const rows = await prisma.pageRevision.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: opts.deleted ? limit * 3 : limit,
  });

  const pageIds = [...new Set(rows.map((r) => r.pageId).filter(Boolean))];
  const existing = new Set(
    (await prisma.page.findMany({ where: { id: { in: pageIds } }, select: { id: true } })).map((p) => p.id)
  );

  // Newer revisions of the same pages, so we can say what each change actually changed.
  const minCreated = rows.length ? rows[rows.length - 1].createdAt : new Date();
  const newer = pageIds.length
    ? await prisma.pageRevision.findMany({
        where: { bookId, pageId: { in: pageIds }, createdAt: { gte: minCreated } },
        orderBy: { createdAt: "asc" },
        select: { id: true, pageId: true, createdAt: true, snapshotJson: true, action: true },
      })
    : [];
  const byPage = new Map<string, typeof newer>();
  for (const n of newer) {
    const arr = byPage.get(n.pageId) ?? [];
    arr.push(n);
    byPage.set(n.pageId, arr);
  }
  const liveCache = new Map<string, PageSnapshot | null>();

  const out: RevisionSummary[] = [];
  for (const r of rows) {
    const pageExists = r.pageId === "" ? true : existing.has(r.pageId);
    if (opts.deleted && pageExists) continue;

    let changed: string[] = [];
    if (r.pageId && r.action !== "delete") {
      const before = JSON.parse(r.snapshotJson) as PageSnapshot;
      const next = (byPage.get(r.pageId) ?? []).find(
        (n) => n.createdAt > r.createdAt || (n.createdAt.getTime() === r.createdAt.getTime() && n.id > r.id)
      );
      let after: PageSnapshot | null = null;
      if (next) after = JSON.parse(next.snapshotJson) as PageSnapshot;
      else if (pageExists) {
        if (!liveCache.has(r.pageId)) liveCache.set(r.pageId, await capturePage(r.pageId));
        after = liveCache.get(r.pageId) ?? null;
      }
      changed = changedFields(before, after);
    }

    out.push({
      id: r.id,
      bookId: r.bookId,
      pageId: r.pageId,
      action: r.action as RevisionAction,
      title: r.title,
      pageType: r.pageType,
      authorName: r.authorName,
      authorType: r.authorType,
      source: r.source,
      createdAt: r.createdAt.toISOString(),
      restoredAt: r.restoredAt ? r.restoredAt.toISOString() : null,
      pageExists,
      changed,
    });
    if (out.length >= limit) break;
  }
  return out;
}

export async function getRevisionDetail(revisionId: string) {
  const rev = await prisma.pageRevision.findUnique({ where: { id: revisionId } });
  if (!rev) return null;
  const snapshot = JSON.parse(rev.snapshotJson) as PageSnapshot | OrderSnapshot;
  const isPage = rev.pageId !== "";
  const current = isPage ? await capturePage(rev.pageId) : await captureOrders(rev.bookId);
  return {
    revision: {
      id: rev.id,
      bookId: rev.bookId,
      pageId: rev.pageId,
      action: rev.action as RevisionAction,
      title: rev.title,
      pageType: rev.pageType,
      authorName: rev.authorName,
      authorType: rev.authorType,
      source: rev.source,
      createdAt: rev.createdAt.toISOString(),
      restoredAt: rev.restoredAt ? rev.restoredAt.toISOString() : null,
    },
    snapshot,
    current,
    pageExists: isPage ? current !== null : true,
    changedSinceThen: isPage ? changedFields(snapshot as PageSnapshot, current as PageSnapshot | null) : [],
  };
}

// ---------------------------------------------------------------------------
// Restore
// ---------------------------------------------------------------------------

export type RestoreResult =
  | { ok: true; kind: "page_recreated" | "page_reverted" | "order_restored" | "unchanged"; pageId: string; title: string; skippedImages: number }
  | { ok: false; status: number; error: string };

export async function restoreRevision(revisionId: string, actor: ActorContext): Promise<RestoreResult> {
  const rev = await prisma.pageRevision.findUnique({ where: { id: revisionId } });
  if (!rev) return { ok: false, status: 404, error: "History entry not found" };
  const book = await prisma.book.findUnique({ where: { id: rev.bookId }, select: { id: true, projectId: true } });
  if (!book) return { ok: false, status: 404, error: "Book no longer exists" };

  // ---- book-level page order -------------------------------------------------
  if (rev.pageId === "") {
    const snap = JSON.parse(rev.snapshotJson) as OrderSnapshot;
    const before = await captureOrders(rev.bookId);
    const ids = new Set((await prisma.page.findMany({ where: { bookId: rev.bookId }, select: { id: true } })).map((p) => p.id));
    await prisma.$transaction(
      snap.orders.filter((o) => ids.has(o.id)).map((o) => prisma.page.update({ where: { id: o.id }, data: { order: o.order } }))
    );
    await saveOrderRevision(rev.bookId, before, actor);
    await recordEvent({
      projectId: book.projectId,
      bookId: book.id,
      eventType: "pages_reordered",
      message: "Restored an earlier page order",
      actor,
    });
    return { ok: true, kind: "order_restored", pageId: "", title: "Page order", skippedImages: 0 };
  }

  const snap = JSON.parse(rev.snapshotJson) as PageSnapshot;
  const current = await capturePage(rev.pageId);

  // ---- page is gone → bring it back -----------------------------------------
  if (!current) {
    const clash = await prisma.page.findFirst({ where: { bookId: rev.bookId, order: snap.order }, select: { id: true } });
    if (clash) {
      await prisma.page.updateMany({ where: { bookId: rev.bookId, order: { gte: snap.order } }, data: { order: { increment: 1 } } });
    }
    await prisma.page.create({
      data: {
        id: snap.id,
        bookId: rev.bookId,
        section: snap.section,
        pageType: snap.pageType,
        order: snap.order,
        title: snap.title,
        subTitle: snap.subTitle,
        bodyText: snap.bodyText,
        characterQuote: snap.characterQuote,
        layout: snap.layout,
        showQuote: snap.showQuote,
        showChibis: snap.showChibis,
        includeInToc: snap.includeInToc,
        visible: snap.visible,
        dataJson: snap.dataJson,
        status: snap.status,
        statusUpdatedBy: actor.authorName,
        statusUpdatedVia: actor.source,
      },
    });
    const skipped = await syncTakes(snap.id, snap.takes);
    await prisma.pageRevision.update({ where: { id: rev.id }, data: { restoredAt: new Date() } });
    await recordEvent({
      projectId: book.projectId,
      bookId: book.id,
      pageId: snap.id,
      eventType: "page_restored",
      message: `Restored deleted page "${snap.title}"`,
      actor,
    });
    return { ok: true, kind: "page_recreated", pageId: snap.id, title: snap.title, skippedImages: skipped };
  }

  // ---- page exists → revert it to that earlier state (itself undoable) -------
  if (snapshotsEqual(current, snap)) {
    return { ok: true, kind: "unchanged", pageId: current.id, title: current.title, skippedImages: 0 };
  }
  await saveRevision({ before: current, action: "restore", actor });
  await prisma.page.update({
    where: { id: snap.id },
    data: {
      section: snap.section,
      pageType: snap.pageType,
      order: snap.order,
      title: snap.title,
      subTitle: snap.subTitle,
      bodyText: snap.bodyText,
      characterQuote: snap.characterQuote,
      layout: snap.layout,
      showQuote: snap.showQuote,
      showChibis: snap.showChibis,
      includeInToc: snap.includeInToc,
      visible: snap.visible,
      dataJson: snap.dataJson,
      status: snap.status,
      statusUpdatedBy: actor.authorName,
      statusUpdatedVia: actor.source,
    },
  });
  const skipped = await syncTakes(snap.id, snap.takes);
  await recordEvent({
    projectId: book.projectId,
    bookId: book.id,
    pageId: snap.id,
    eventType: "page_restored",
    message: `Reverted page "${snap.title}" to an earlier version`,
    actor,
  });
  return { ok: true, kind: "page_reverted", pageId: snap.id, title: snap.title, skippedImages: skipped };
}

/** Make the page's takes exactly match `takes`. Returns how many could not be restored (image deleted). */
async function syncTakes(pageId: string, takes: TakeSnapshot[]): Promise<number> {
  const existing = await prisma.take.findMany({ where: { pageId }, select: { id: true } });
  const wanted = new Set(takes.map((t) => t.id));
  const stale = existing.filter((t) => !wanted.has(t.id)).map((t) => t.id);
  if (stale.length) await prisma.take.deleteMany({ where: { id: { in: stale } } });

  const have = new Set(existing.map((t) => t.id));
  const assetIds = [...new Set(takes.map((t) => t.assetId))];
  const assets = new Set((await prisma.asset.findMany({ where: { id: { in: assetIds } }, select: { id: true } })).map((a) => a.id));

  let skipped = 0;
  for (const t of takes) {
    if (!assets.has(t.assetId)) {
      skipped++;
      continue;
    }
    const fields = {
      assetId: t.assetId,
      slot: t.slot,
      takeNumber: t.takeNumber,
      label: t.label,
      isActive: t.isActive,
      rating: t.rating,
      feedback: t.feedback,
      notes: t.notes,
    };
    if (have.has(t.id)) {
      await prisma.take.update({ where: { id: t.id }, data: fields });
    } else {
      await prisma.take.create({
        data: { id: t.id, pageId, ...fields, createdBy: t.createdBy, createdVia: t.createdVia, createdAt: new Date(t.createdAt) },
      });
    }
  }
  return skipped;
}

/** Undo the most recent recorded change to a live page. */
export async function undoLastChange(pageId: string, actor: ActorContext): Promise<RestoreResult> {
  const last = await prisma.pageRevision.findFirst({
    where: { pageId, action: { not: "delete" } },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (!last) return { ok: false, status: 404, error: "Nothing to undo for this page" };
  return restoreRevision(last.id, actor);
}
