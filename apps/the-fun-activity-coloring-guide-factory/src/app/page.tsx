"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, FolderKanban, MessageSquare, BookOpen } from "lucide-react";
import { TopBar } from "@/components/TopBar";

interface ProjectSummary {
  id: string;
  title: string;
  description: string | null;
  personas: { id: string; name: string; characterName: string; isActive: boolean }[];
  books: { id: string; title: string; pages: { id: string; status: string; visible: boolean }[] }[];
  _count: { assets: number; comments: number };
}

export default function ProjectsHubPage() {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  async function load() {
    const res = await fetch("/api/projects");
    if (res.ok) {
      const data = await res.json();
      setProjects(data.projects || []);
    }
    setLoading(false);
  }

  useEffect(() => {
    load();
    const es = new EventSource("/api/events/stream");
    es.onmessage = () => load();
    return () => es.close();
  }, []);

  async function createProject(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const res = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Client-Source": "ui" },
      body: JSON.stringify({ title: title.trim(), description: description.trim() || undefined }),
    });
    if (res.ok) {
      setTitle("");
      setDescription("");
      setShowModal(false);
      load();
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <TopBar
        actions={
          <button
            onClick={() => setShowModal(true)}
            title="Create a new brand or book series project"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800"
          >
            <Plus className="w-3.5 h-3.5" /> New Project
          </button>
        }
      />

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Your Projects</h1>
            <p className="text-sm text-gray-500 mt-0.5">
              Group books by brand or series — each project holds its Personas, Media Library, and standing comments.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-green-50 text-green-700 border border-green-200">
              ● Local Server Connected
            </span>
            <Link
              href="/api/openapi.json"
              target="_blank"
              title="View OpenAPI 3.1 REST Specification"
              className="px-2.5 py-1 rounded-full text-xs font-medium bg-white text-gray-600 border border-gray-200 hover:bg-gray-50"
            >
              OpenAPI Spec
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="text-sm text-gray-500">Loading projects...</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {projects.map((proj) => {
              const allPages = proj.books.flatMap((b) => b.pages.filter((p) => p.visible));
              const approved = allPages.filter((p) => p.status === "approved").length;
              const pct = allPages.length > 0 ? Math.round((approved / allPages.length) * 100) : 0;
              const activePersona = proj.personas.find((p) => p.isActive) || proj.personas[0];

              return (
                <Link
                  key={proj.id}
                  href={`/projects/${proj.id}`}
                  className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm hover:border-blue-300 hover:shadow-md transition flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="font-bold text-gray-900 text-base">{proj.title}</h2>
                        {proj.description && (
                          <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{proj.description}</p>
                        )}
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 shrink-0">
                        {proj.books.length} {proj.books.length === 1 ? "Book" : "Books"}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5 mt-4">
                      {activePersona && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 text-gray-700">
                          Persona: {activePersona.characterName}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 text-gray-700">
                        {proj._count.assets} Assets
                      </span>
                      {proj._count.comments > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700">
                          <MessageSquare className="w-3 h-3" /> {proj._count.comments} Open
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-gray-100">
                    <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden mb-1.5">
                      <div className="h-full bg-green-600 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="flex items-center justify-between text-xs text-gray-500">
                      <span className="inline-flex items-center gap-1 truncate">
                        <BookOpen className="w-3 h-3" />
                        {proj.books[0]?.title || "No books yet"}
                      </span>
                      <span className="font-semibold text-gray-700">{pct}% Approved</span>
                    </div>
                  </div>
                </Link>
              );
            })}

            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="border-2 border-dashed border-gray-300 rounded-xl p-6 flex flex-col items-center justify-center text-center bg-white/60 hover:bg-white hover:border-blue-400 transition min-h-[180px]"
            >
              <FolderKanban className="w-7 h-7 text-gray-400 mb-2" />
              <span className="font-semibold text-sm text-gray-800">Create a New Project</span>
              <span className="text-xs text-gray-500 mt-1">Start a new brand series or standalone book line</span>
            </button>
          </div>
        )}
      </main>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form onSubmit={createProject} className="bg-white rounded-xl border border-gray-200 shadow-xl max-w-md w-full p-5 space-y-4">
            <h2 className="font-bold text-gray-900">Create New Project</h2>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Project / Brand Name</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="e.g., Cryptid Guides"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Description (optional)</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                placeholder="What kind of books belong in this series?"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-3.5 py-2 rounded-lg border border-gray-300 text-xs font-medium text-gray-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800"
              >
                Create Project
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

