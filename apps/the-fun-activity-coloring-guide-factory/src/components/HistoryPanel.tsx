"use client";

import { useCallback, useEffect, useState } from "react";
import { Bot, History, RotateCcw, Trash2, User, X } from "lucide-react";
import { IMAGE_SLOTS, PAGE_TEXT_FIELDS } from "@/lib/constants";

interface Revision {
  id: string;
  pageId: string;
  action: "update" | "images" | "puzzle" | "delete" | "restore" | "reorder";
  title: string;
  pageType: string;
  authorName: string;
  authorType: string;
  source: string;
  createdAt: string;
  restoredAt: string | null;
  pageExists: boolean;
  changed: string[];
}

const ACTION_LABEL: Record<Revision["action"], string> = {
  update: "Edited",
  images: "Image change",
  puzzle: "Puzzle rebuilt",
  delete: "Deleted",
  restore: "Before a restore",
  reorder: "Pages reordered",
};

const FIELD_LABEL: Record<string, string> = {
  title: "Title",
  subTitle: "Subtitle",
  bodyText: "Body text",
  characterQuote: "Quote",
  layout: "Layout",
  showQuote: "Show quote",
  showChibis: "Accent placeholders",
  includeInToc: "In table of contents",
  visible: "Visibility",
  status: "Status",
  order: "Position",
  section: "Section",
  pageType: "Page type",
};

function fieldLabel(key: string): string {
  if (FIELD_LABEL[key]) return FIELD_LABEL[key];
  if (key.startsWith("image:")) {
    const slot = key.slice(6);
    return `Image (${IMAGE_SLOTS.find((s) => s.id === slot)?.label ?? slot})`;
  }
  if (key.startsWith("data.")) {
    const k = key.slice(5);
    const known = (PAGE_TEXT_FIELDS as Record<string, { label: string }>)[k];
    if (known) return known.label;
    if (k.endsWith("SizePt")) return "Font size";
    if (k === "attribution") return "Quote attribution";
    if (k === "dedication") return "Dedication";
    if (k.startsWith("include")) return "Pages this activity prints";
    if (k === "generated" || k === "words" || k === "wordCount" || k === "width" || k === "height") return "Puzzle";
    return k;
  }
  return key;
}

function summarize(changed: string[]): string {
  const labels = [...new Set(changed.map(fieldLabel))];
  if (labels.length === 0) return "";
  const shown = labels.slice(0, 4).join(", ");
  return labels.length > 4 ? `${shown} +${labels.length - 4} more` : shown;
}

function ago(iso: string): string {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

export function HistoryPanel({
  bookId,
  pageFilter,
  version,
  onClose,
  onRestored,
}: {
  bookId: string;
  /** When set, offer a "this page only" filter for the page currently selected in the editor. */
  pageFilter: { id: string; title: string } | null;
  /** Bumped by the editor whenever the book reloads, so this list stays live. */
  version: number;
  onClose: () => void;
  /** Called after a successful restore (pageId is "" for a page-order restore). */
  onRestored: (pageId: string) => void;
}) {
  const [tab, setTab] = useState<"trash" | "all">("trash");
  const [thisPageOnly, setThisPageOnly] = useState(Boolean(pageFilter));
  const [trash, setTrash] = useState<Revision[]>([]);
  const [all, setAll] = useState<Revision[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const q = thisPageOnly && pageFilter ? `&pageId=${encodeURIComponent(pageFilter.id)}` : "";
    const [t, a] = await Promise.all([
      fetch(`/api/books/${bookId}/history?deleted=true&limit=100`).then((r) => (r.ok ? r.json() : { revisions: [] })),
      fetch(`/api/books/${bookId}/history?limit=100${q}`).then((r) => (r.ok ? r.json() : { revisions: [] })),
    ]);
    setTrash(t.revisions || []);
    setAll(a.revisions || []);
    setLoading(false);
  }, [bookId, thisPageOnly, pageFilter]);

  useEffect(() => {
    load();
  }, [load, version]);

  async function restore(rev: Revision) {
    const what =
      rev.action === "delete"
        ? `Restore the deleted page "${rev.title}"?`
        : rev.action === "reorder"
          ? "Put the pages back in the order they were in before this change?"
          : `Set "${rev.title}" back to how it was before this change?\n\nAnything changed since is saved in history too, so you can undo this.`;
    if (!window.confirm(what)) return;
    setBusyId(rev.id);
    setMessage(null);
    try {
      const res = await fetch(`/api/history/${rev.id}/restore`, { method: "POST", headers: { "X-Client-Source": "ui" } });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage(data.error || "Could not restore.");
        return;
      }
      setMessage(
        data.restored === "unchanged"
          ? "Already matches that version — nothing to change."
          : `Restored "${data.title}".${data.skippedImages ? ` ${data.skippedImages} image(s) could not be re-linked because the image was deleted from the library.` : ""}`
      );
      onRestored(data.pageId || "");
      await load();
    } finally {
      setBusyId(null);
    }
  }

  const rows = tab === "trash" ? trash : all;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={onClose}>
      <aside
        className="w-[480px] max-w-full h-full bg-white shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
        aria-label="Page history"
      >
        <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-gray-900">
            <History className="w-4 h-4 text-blue-700" /> Page History
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-gray-100" title="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 pt-3 flex gap-2 text-xs">
          <button
            onClick={() => setTab("trash")}
            className={`px-3 py-1.5 rounded-lg border font-semibold ${tab === "trash" ? "bg-blue-700 text-white border-blue-700" : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"}`}
          >
            Recently deleted ({trash.length})
          </button>
          <button
            onClick={() => setTab("all")}
            className={`px-3 py-1.5 rounded-lg border font-semibold ${tab === "all" ? "bg-blue-700 text-white border-blue-700" : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"}`}
          >
            All changes
          </button>
        </div>

        {tab === "all" && pageFilter && (
          <label className="px-4 pt-3 flex items-center gap-2 text-xs text-gray-700">
            <input type="checkbox" checked={thisPageOnly} onChange={(e) => setThisPageOnly(e.target.checked)} />
            Only “{pageFilter.title}”
          </label>
        )}

        <p className="px-4 pt-3 text-[11px] text-gray-500">
          {tab === "trash"
            ? "Deleted pages come back in their old position with their text, settings and images."
            : "Each entry is the page as it was before that change. Restoring one puts the page back to that version — and keeps what you had, so you can undo the undo."}
        </p>

        {message && <div className="mx-4 mt-3 px-3 py-2 rounded-lg bg-green-50 text-green-800 text-xs whitespace-pre-wrap">{message}</div>}

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {loading && <p className="text-xs text-gray-500">Loading…</p>}
          {!loading && rows.length === 0 && (
            <p className="text-xs text-gray-500 italic">{tab === "trash" ? "Nothing deleted. 🎉" : "No recorded changes yet."}</p>
          )}
          {rows.map((r) => (
            <div key={r.id} className="border border-gray-200 rounded-lg p-3 text-xs flex items-start gap-3">
              <div className="mt-0.5">
                {r.action === "delete" ? <Trash2 className="w-4 h-4 text-red-600" /> : <History className="w-4 h-4 text-gray-400" />}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-gray-900 truncate">
                  {r.action === "reorder" ? "Page order" : r.title}
                  <span className="ml-2 font-normal text-gray-500">{ACTION_LABEL[r.action]}</span>
                </div>
                {r.changed.length > 0 && <div className="text-gray-700 mt-0.5">Changed: {summarize(r.changed)}</div>}
                {r.action !== "delete" && r.action !== "reorder" && !r.pageExists && <div className="text-red-600 mt-0.5">Page is now deleted</div>}
                {r.action === "delete" && r.restoredAt && <div className="text-green-700 mt-0.5">Restored {ago(r.restoredAt)}</div>}
                <div className="mt-1 flex items-center gap-1.5 text-gray-500" title={new Date(r.createdAt).toLocaleString()}>
                  {r.authorType === "agent" ? <Bot className="w-3 h-3" /> : <User className="w-3 h-3" />}
                  {r.authorName} · {r.source === "api" ? "API" : "UI"} · {ago(r.createdAt)}
                </div>
              </div>
              <button
                onClick={() => restore(r)}
                disabled={busyId === r.id || (r.action !== "delete" && r.action !== "reorder" && !r.pageExists)}
                title={
                  r.action === "delete"
                    ? "Bring this page back"
                    : "Put it back to how it was before this change"
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-300 text-blue-800 font-semibold hover:bg-blue-50 disabled:opacity-40 shrink-0"
              >
                <RotateCcw className="w-3 h-3" /> {r.action === "delete" ? "Restore page" : "Restore"}
              </button>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
