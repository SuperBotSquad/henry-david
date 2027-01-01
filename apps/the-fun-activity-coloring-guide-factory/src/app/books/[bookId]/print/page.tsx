"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, BookOpen, CheckCircle2, Download, Eye, EyeOff, Printer, Wand2, XCircle } from "lucide-react";
import { TopBar } from "@/components/TopBar";
import { getBookSizeSpec } from "@/lib/constants";

interface AssemblyBook {
  id: string;
  projectId: string;
  project: { id: string; title: string };
  title: string;
  bookSize: string;
  alternatingGutters: boolean;
  includeToc: boolean;
  pages: {
    id: string;
    section: string;
    pageType: string;
    order: number;
    title: string;
    visible: boolean;
    status: string;
    comments: { id: string; resolved: boolean }[];
  }[];
}

interface PreflightCheck {
  id: string;
  level: "error" | "warning" | "ok";
  title: string;
  message: string;
  items?: string[];
}
interface PreflightResult {
  ok: boolean;
  pageCount: number;
  checks: PreflightCheck[];
  counts: { errors: number; warnings: number };
}

const LEVEL_ICON = {
  error: <XCircle className="w-4 h-4 text-red-600 shrink-0" />,
  warning: <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />,
  ok: <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />,
};

export default function PrintAssemblyPage({ params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = use(params);
  const [book, setBook] = useState<AssemblyBook | null>(null);
  const [preflight, setPreflight] = useState<PreflightResult | null>(null);
  const [prepBusy, setPrepBusy] = useState(false);
  const [prepNote, setPrepNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/books/${bookId}`);
    if (res.ok) {
      const data = await res.json();
      setBook(data.book);
    }
    const pf = await fetch(`/api/books/${bookId}/preflight`);
    if (pf.ok) setPreflight(await pf.json());
  }, [bookId]);

  async function runPrintPrep() {
    setPrepNote(null);
    const plan = await (await fetch(`/api/books/${bookId}/print-prep`, { method: "POST", headers: { "Content-Type": "application/json", "X-Client-Source": "ui" }, body: JSON.stringify({ dryRun: true }) })).json();
    const n = plan.images?.length ?? 0;
    if (!n) {
      setPrepNote("Every image is already print-ready.");
      return;
    }
    if (!confirm(`Print Prep will make print-ready copies of ${n} image(s): upscaled toward 300 DPI, converted to greyscale, and near-white backgrounds whitened. Each becomes the new active take; the originals stay as earlier takes you can switch back to. Continue?`)) return;
    setPrepBusy(true);
    const res = await fetch(`/api/books/${bookId}/print-prep`, { method: "POST", headers: { "Content-Type": "application/json", "X-Client-Source": "ui" }, body: JSON.stringify({}) });
    const data = await res.json();
    setPrepBusy(false);
    const done = (data.prepared ?? []).filter((r: { error?: string }) => !r.error).length;
    setPrepNote(`Print Prep finished: ${done} image(s) updated.`);
    load();
  }

  useEffect(() => {
    load();
  }, [load]);

  async function toggleVisible(pageId: string, current: boolean) {
    await fetch(`/api/pages/${pageId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "X-Client-Source": "ui" },
      body: JSON.stringify({ visible: !current }),
    });
    load();
  }

  if (!book) {
    return (
      <div className="min-h-screen flex flex-col">
        <TopBar breadcrumbs={[{ label: "Loading Print Assembly..." }]} />
        <div className="p-8 text-sm text-gray-500">Loading...</div>
      </div>
    );
  }

  const size = getBookSizeSpec(book.bookSize);
  const visiblePages = book.pages.filter((p) => p.visible);
  const unapproved = visiblePages.filter((p) => p.status !== "approved").length;

  return (
    <div className="min-h-screen flex flex-col">
      <TopBar
        breadcrumbs={[
          { label: "Projects", href: "/" },
          { label: book.project.title, href: `/projects/${book.projectId}` },
          { label: book.title, href: `/books/${book.id}` },
          { label: "Print Assembly" },
        ]}
        actions={
          <>
            <Link
              href={`/books/${book.id}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Studio
            </Link>
            <a
              href={`/api/books/${book.id}/export?format=zip`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <Download className="w-3.5 h-3.5" /> Export Backup (ZIP)
            </a>
            <a
              href={`/api/books/${book.id}/cover?guides=1`}
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50"
              title="Back + spine + front at KDP's exact size. Write the back-cover text on the Cover page."
            >
              <BookOpen className="w-3.5 h-3.5" /> Open KDP Cover
            </a>
            <a
              href={`/api/books/${book.id}/print`}
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800"
            >
              <Printer className="w-3.5 h-3.5" /> Open Print-Ready HTML / Save PDF
            </a>
          </>
        }
      />

      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-8 space-y-6">
        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold text-gray-900">Print &amp; KDP Pre-Flight Check</h1>
            <p className="text-xs text-gray-500 mt-0.5">
              Trim Size: <strong>{size.label}</strong> •{" "}
              {book.alternatingGutters ? "Alternating Odd/Even Gutters Enabled" : "Uniform Margins"} •{" "}
              {visiblePages.length} Visible Sections
            </p>
          </div>
          <div className="flex items-center gap-2">
            {book.includeToc && (
              <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-green-50 text-green-700">
                ✓ TOC Auto-Numbered
              </span>
            )}
            {unapproved > 0 ? (
              <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700">
                {unapproved} Not Yet Approved
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-green-50 text-green-700">
                ✓ All Pages Approved
              </span>
            )}
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-gray-900">KDP Checks (black &amp; white paperback)</h2>
              <p className="text-xs text-gray-500 mt-0.5">
                {preflight
                  ? `${preflight.pageCount} printed pages • ${preflight.counts.errors} to fix • ${preflight.counts.warnings} to review`
                  : "Checking…"}
              </p>
            </div>
            <button
              onClick={runPrintPrep}
              disabled={prepBusy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              title="Upscale low-resolution images toward 300 DPI, convert to greyscale, and whiten faint grey backgrounds"
            >
              <Wand2 className="w-3.5 h-3.5" /> {prepBusy ? "Preparing images…" : "Print Prep Images"}
            </button>
          </div>
          {prepNote && <p className="text-xs text-gray-700 bg-gray-50 border border-gray-200 rounded px-3 py-2">{prepNote}</p>}
          <ul className="space-y-2">
            {preflight?.checks.map((c) => (
              <li key={c.id} className="flex gap-2 text-xs">
                {LEVEL_ICON[c.level]}
                <div className="flex-1">
                  <span className="font-semibold text-gray-900">{c.title}:</span> <span className="text-gray-700">{c.message}</span>
                  {c.items && c.items.length > 0 && (
                    <details className="mt-1">
                      <summary className="cursor-pointer text-gray-500">{c.items.length} item(s)</summary>
                      <ul className="mt-1 ml-4 list-disc text-gray-600 space-y-0.5">
                        {c.items.map((it, i) => (
                          <li key={i}>{it}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Section</th>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Include in Print</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {book.pages.map((p, idx) => (
                <tr key={p.id} className={!p.visible ? "opacity-50 bg-gray-50/50" : ""}>
                  <td className="px-4 py-2.5 font-mono text-gray-500">{idx + 1}</td>
                  <td className="px-4 py-2.5 capitalize text-gray-600">{p.section.replace("_", " ")}</td>
                  <td className="px-4 py-2.5 font-semibold text-gray-900">{p.title}</td>
                  <td className="px-4 py-2.5 text-gray-500">{p.pageType}</td>
                  <td className="px-4 py-2.5 capitalize">{p.status.replace("_", " ")}</td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      onClick={() => toggleVisible(p.id, p.visible)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-gray-300 bg-white hover:bg-gray-50"
                    >
                      {p.visible ? (
                        <>
                          <Eye className="w-3.5 h-3.5 text-green-600" /> Visible
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3.5 h-3.5 text-gray-400" /> Hidden
                        </>
                      )}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}

