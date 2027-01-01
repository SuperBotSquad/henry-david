"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Check, Pencil, Plus, Sparkles, Trash2, Upload } from "lucide-react";
import { TopBar } from "@/components/TopBar";
import { CommentPanel, type CommentRecord } from "@/components/CommentPanel";
import { BOOK_SIZES } from "@/lib/constants";

interface PersonaRecord {
  id: string;
  name: string;
  characterName: string;
  characterDescription: string | null;
  constitution: string | null;
  website: string | null;
  isActive: boolean;
}

interface BookRecord {
  id: string;
  title: string;
  subTitle: string | null;
  bookSize: string;
  bookType: string;
  status: string;
  pages: { id: string; status: string; visible: boolean }[];
}

interface AssetRecord {
  id: string;
  name: string;
  fileUrl: string;
  mediaType: string;
  sourceType: string | null;
  generatorModel: string | null;
  seed: string | null;
}

interface ProjectDetail {
  id: string;
  title: string;
  description: string | null;
  personas: PersonaRecord[];
  books: BookRecord[];
  assets: AssetRecord[];
  comments: CommentRecord[];
}

export default function ProjectDashboardPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = use(params);
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [tab, setTab] = useState<"books" | "personas" | "media" | "comments">("books");
  const [showBookModal, setShowBookModal] = useState(false);
  const [showPersonaModal, setShowPersonaModal] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importNotice, setImportNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const [bookTitle, setBookTitle] = useState("");
  const [bookSub, setBookSub] = useState("");
  const [bookSize, setBookSize] = useState("letter");
  const [bookType, setBookType] = useState("coloring_activity");

  const [editingPersonaId, setEditingPersonaId] = useState<string | null>(null);
  const [pName, setPName] = useState("");
  const [pChar, setPChar] = useState("");
  const [pDesc, setPDesc] = useState("");
  const [pConst, setPConst] = useState("");
  const [pWeb, setPWeb] = useState("");

  const load = useCallback(async () => {
    const res = await fetch(`/api/projects/${projectId}`);
    if (res.ok) {
      const data = await res.json();
      setProject(data.project);
    }
  }, [projectId]);

  useEffect(() => {
    load();
    const es = new EventSource("/api/events/stream");
    es.onmessage = () => load();
    return () => es.close();
  }, [load]);

  async function createBook(e: React.FormEvent) {
    e.preventDefault();
    if (!bookTitle.trim()) return;
    const res = await fetch(`/api/projects/${projectId}/books`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Client-Source": "ui" },
      body: JSON.stringify({
        title: bookTitle.trim(),
        subTitle: bookSub.trim() || undefined,
        bookSize,
        bookType,
      }),
    });
    if (res.ok) {
      setBookTitle("");
      setBookSub("");
      setShowBookModal(false);
      load();
    }
  }

  function openNewPersonaModal() {
    setEditingPersonaId(null);
    setPName("");
    setPChar("");
    setPDesc("");
    setPConst("");
    setPWeb("");
    setShowPersonaModal(true);
  }

  function openEditPersonaModal(p: PersonaRecord) {
    setEditingPersonaId(p.id);
    setPName(p.name);
    setPChar(p.characterName);
    setPDesc(p.characterDescription || "");
    setPConst(p.constitution || "");
    setPWeb(p.website || "");
    setShowPersonaModal(true);
  }

  async function savePersona(e: React.FormEvent) {
    e.preventDefault();
    if (!pName.trim() || !pChar.trim()) return;
    const url = editingPersonaId
      ? `/api/personas/${editingPersonaId}`
      : `/api/projects/${projectId}/personas`;
    const method = editingPersonaId ? "PATCH" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json", "X-Client-Source": "ui" },
      body: JSON.stringify({
        name: pName.trim(),
        characterName: pChar.trim(),
        characterDescription: pDesc.trim() || null,
        constitution: pConst.trim() || null,
        website: pWeb.trim() || null,
        ...(editingPersonaId ? {} : { isActive: true }),
      }),
    });
    if (res.ok) {
      setEditingPersonaId(null);
      setShowPersonaModal(false);
      load();
    }
  }

  async function setPersonaActive(personaId: string) {
    await fetch(`/api/personas/${personaId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "X-Client-Source": "ui" },
      body: JSON.stringify({ isActive: true }),
    });
    load();
  }

  async function deletePersona(personaId: string) {
    await fetch(`/api/personas/${personaId}`, { method: "DELETE" });
    load();
  }

  async function uploadProjectMedia(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    fd.append("projectId", projectId);
    fd.append("sourceType", "uploaded");
    await fetch("/api/media", { method: "POST", headers: { "X-Client-Source": "ui" }, body: fd });
    e.target.value = "";
    load();
  }

  async function importBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setImporting(true);
    setImportNotice(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`/api/projects/${projectId}/books/import`, {
        method: "POST",
        headers: { "X-Client-Source": "ui" },
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const n = data.imported || {};
        const warn = data.warnings?.length ? ` ${data.warnings.length} warning(s): ${data.warnings[0]}` : "";
        setImportNotice({
          ok: true,
          text: `Imported "${data.book?.title}": ${n.pages ?? 0} pages, ${n.takes ?? 0} image takes, ${n.comments ?? 0} comments, ${n.revisions ?? 0} history entries.${warn}`,
        });
        setTab("books");
        load();
      } else {
        setImportNotice({ ok: false, text: `Import failed: ${data.error || res.statusText}` });
      }
    } finally {
      setImporting(false);
    }
  }

  async function cleanupUnused() {
    await fetch("/api/media/cleanup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId }),
    });
    load();
  }

  if (!project) {
    return (
      <div className="min-h-screen flex flex-col">
        <TopBar breadcrumbs={[{ label: "Loading..." }]} />
        <div className="p-8 text-sm text-gray-500">Loading project...</div>
      </div>
    );
  }

  const openProjectComments = project.comments.filter((c) => !c.resolved).length;

  return (
    <div className="min-h-screen flex flex-col">
      <TopBar
        breadcrumbs={[{ label: "Projects", href: "/" }, { label: project.title }]}
        actions={
          <div className="flex items-center gap-2">
            <label
              title="Restore a book from a backup (.zip restores everything: pages, images, persona, comments and history)"
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer ${importing ? "opacity-60 pointer-events-none" : ""}`}
            >
              <Upload className="w-3.5 h-3.5" /> {importing ? "Importing..." : "Import Backup"}
              <input type="file" accept=".zip,.json,application/zip,application/json" className="hidden" onChange={importBackup} />
            </label>
            <button
              onClick={() => setShowBookModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800"
            >
              <Plus className="w-3.5 h-3.5" /> New Book
            </button>
          </div>
        }
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-7">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{project.title}</h1>
            {project.description && <p className="text-sm text-gray-500 mt-0.5">{project.description}</p>}
          </div>
          <button
            onClick={openNewPersonaModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            <Sparkles className="w-3.5 h-3.5 text-purple-600" /> + Add Persona
          </button>
        </div>

        {importNotice && (
          <div
            className={`mb-4 rounded-lg border px-4 py-2.5 text-xs flex items-start justify-between gap-3 ${
              importNotice.ok ? "border-green-200 bg-green-50 text-green-800" : "border-red-200 bg-red-50 text-red-800"
            }`}
          >
            <span>{importNotice.text}</span>
            <button onClick={() => setImportNotice(null)} className="font-semibold">Dismiss</button>
          </div>
        )}

        <div className="flex gap-1 border-b border-gray-200 mb-6">
          {(
            [
              ["books", `Books (${project.books.length})`],
              ["personas", `Personas & Voice (${project.personas.length})`],
              ["media", `Reference & Media Library (${project.assets.length})`],
              ["comments", `Project Comments (${openProjectComments} open)`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition ${
                tab === id
                  ? "border-blue-700 text-blue-700"
                  : "border-transparent text-gray-500 hover:text-gray-800"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "books" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {project.books.map((book) => {
              const visible = book.pages.filter((p) => p.visible);
              const approved = visible.filter((p) => p.status === "approved").length;
              const rev = visible.filter((p) => p.status === "needs_revision").length;
              const pct = visible.length > 0 ? Math.round((approved / visible.length) * 100) : 0;

              return (
                <Link
                  key={book.id}
                  href={`/books/${book.id}`}
                  className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm hover:border-blue-300 hover:shadow-md transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-bold text-gray-900 text-base">{book.title}</h2>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {book.subTitle || book.bookType.replace("_", " ")} • {book.bookSize.toUpperCase()}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-gray-100 text-gray-700">
                      {visible.length} Pages
                    </span>
                  </div>
                  <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden my-3">
                    <div className="h-full bg-green-600 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="flex items-center justify-between text-xs text-gray-500">
                    <span>
                      {approved}/{visible.length} Approved {rev > 0 ? `• ${rev} Needs Revision` : ""}
                    </span>
                    <span className="text-blue-700 font-semibold">Open Studio →</span>
                  </div>
                </Link>
              );
            })}
            {project.books.length === 0 && (
              <div className="col-span-full bg-white border border-dashed border-gray-300 rounded-xl p-10 text-center text-sm text-gray-500">
                No books in this project yet. Click <strong>+ New Book</strong>, <strong>Import Backup</strong> to restore one, or ask Henry David to create one via REST.
              </div>
            )}
          </div>
        )}

        {tab === "personas" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {project.personas.map((p) => (
              <div key={p.id} className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-2.5 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-gray-900">{p.name}</h3>
                      <div className="text-xs text-gray-500">Character: {p.characterName}</div>
                    </div>
                    {p.isActive ? (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-purple-50 text-purple-700">
                        Active Persona
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPersonaActive(p.id)}
                        title="Make this the active default persona for new books"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border border-gray-300 text-gray-600 hover:bg-gray-50"
                      >
                        <Check className="w-3 h-3" /> Set Active
                      </button>
                    )}
                  </div>
                  {p.characterDescription && (
                    <p className="text-xs text-gray-700">
                      <strong>Visuals:</strong> {p.characterDescription}
                    </p>
                  )}
                  {p.constitution && (
                    <p className="text-xs text-gray-600 bg-gray-50 p-2.5 rounded-lg border border-gray-100 whitespace-pre-wrap">
                      {p.constitution}
                    </p>
                  )}
                  {p.website && <div className="text-xs text-blue-700">{p.website}</div>}
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                  <button
                    type="button"
                    onClick={() => openEditPersonaModal(p)}
                    title="Edit this brand persona"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Edit Persona
                  </button>
                  <button
                    type="button"
                    onClick={() => deletePersona(p.id)}
                    title="Delete this persona"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 bg-white text-xs font-medium text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === "media" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold cursor-pointer hover:bg-blue-800">
                <Upload className="w-3.5 h-3.5" /> Upload Image
                <input type="file" accept="image/*" onChange={uploadProjectMedia} className="hidden" />
              </label>
              <button
                onClick={cleanupUnused}
                title="Remove images in this project not attached to any page take"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50"
              >
                <Trash2 className="w-3.5 h-3.5" /> Clean Unused Media
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {project.assets.map((a) => (
                <div key={a.id} className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
                  <div className="h-36 bg-gray-50 flex items-center justify-center p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={a.fileUrl} alt={a.name} className="max-h-full max-w-full object-contain" />
                  </div>
                  <div className="p-2.5 text-xs">
                    <div className="font-semibold text-gray-900 truncate">{a.name}</div>
                    <div className="text-[11px] text-gray-500">
                      {a.generatorModel || a.sourceType || "uploaded"} {a.seed ? `• seed ${a.seed}` : ""}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "comments" && (
          <div className="max-w-2xl bg-white border border-gray-200 rounded-xl p-5">
            <h2 className="font-bold text-sm text-gray-900 mb-3">Project-Level Standing Comments</h2>
            <CommentPanel
              target={{ projectId: project.id }}
              comments={project.comments}
              onChanged={load}
              placeholder="Add standing series instructions (applies to every book in this project)..."
            />
          </div>
        )}
      </main>

      {showBookModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form onSubmit={createBook} className="bg-white rounded-xl border border-gray-200 shadow-xl max-w-md w-full p-5 space-y-3.5">
            <h2 className="font-bold text-gray-900">Create New Book</h2>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Book Title</label>
              <input value={bookTitle} onChange={(e) => setBookTitle(e.target.value)} required className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" placeholder="e.g., Bigfoot Across America" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Subtitle</label>
              <input value={bookSub} onChange={(e) => setBookSub(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" placeholder="Optional subtitle" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">KDP Trim Size</label>
                <select value={bookSize} onChange={(e) => setBookSize(e.target.value)} className="w-full rounded-lg border border-gray-300 px-2.5 py-2 text-xs">
                  {BOOK_SIZES.map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Book Style</label>
                <select value={bookType} onChange={(e) => setBookType(e.target.value)} className="w-full rounded-lg border border-gray-300 px-2.5 py-2 text-xs">
                  <option value="coloring_activity">Coloring & Activity</option>
                  <option value="illustrated_guide">Illustrated Guide / Atlas</option>
                  <option value="puzzle_book">All-Puzzle Book</option>
                  <option value="text_book">Text / History Book</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowBookModal(false)} className="px-3.5 py-2 rounded-lg border border-gray-300 text-xs font-medium">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold">Create Book</button>
            </div>
          </form>
        </div>
      )}

      {showPersonaModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form onSubmit={savePersona} className="bg-white rounded-xl border border-gray-200 shadow-xl max-w-lg w-full p-5 space-y-3">
            <h2 className="font-bold text-gray-900">
              {editingPersonaId ? "Edit Brand Persona" : "Create Brand Persona"}
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Persona Name</label>
                <input value={pName} onChange={(e) => setPName(e.target.value)} required className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" placeholder="Field Guide Host" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Character Name</label>
                <input value={pChar} onChange={(e) => setPChar(e.target.value)} required className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" placeholder="Ranger Maple" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Visual Character Description</label>
              <textarea value={pDesc} onChange={(e) => setPDesc(e.target.value)} rows={2} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" placeholder="Used for consistent ComfyUI character art..." />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Voice Constitution</label>
              <textarea value={pConst} onChange={(e) => setPConst(e.target.value)} rows={3} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" placeholder="Tone, humor style, rules..." />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Website</label>
              <input value={pWeb} onChange={(e) => setPWeb(e.target.value)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" placeholder="https://..." />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowPersonaModal(false)} className="px-3.5 py-2 rounded-lg border border-gray-300 text-xs font-medium">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold">Save Persona</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

