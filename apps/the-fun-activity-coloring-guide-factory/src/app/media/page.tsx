"use client";

import { useCallback, useEffect, useState } from "react";
import { Trash2, Upload } from "lucide-react";
import { TopBar } from "@/components/TopBar";

interface AssetItem {
  id: string;
  name: string;
  mediaType: string;
  fileUrl: string;
  sourceType: string | null;
  generatorModel: string | null;
  seed: string | null;
  project: { id: string; title: string } | null;
  _count: { takes: number };
}

export default function MediaLibraryPage() {
  const [scope, setScope] = useState<"all" | "shared">("all");
  const [assets, setAssets] = useState<AssetItem[]>([]);

  const load = useCallback(async () => {
    const res = await fetch(`/api/media?scope=${scope}`);
    if (res.ok) {
      const data = await res.json();
      setAssets(data.assets || []);
    }
  }, [scope]);

  useEffect(() => {
    load();
  }, [load]);

  async function uploadShared(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    fd.append("sourceType", "uploaded");
    await fetch("/api/media", { method: "POST", headers: { "X-Client-Source": "ui" }, body: fd });
    e.target.value = "";
    load();
  }

  async function removeAsset(id: string) {
    await fetch(`/api/media/${id}`, { method: "DELETE" });
    load();
  }

  return (
    <div className="min-h-screen flex flex-col">
      <TopBar breadcrumbs={[{ label: "Projects", href: "/" }, { label: "Media Library" }]} />
      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Studio Media Library</h1>
            <p className="text-sm text-gray-500">All uploaded references, shared artwork, and ComfyUI takes across the studio.</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setScope("all")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                scope === "all" ? "bg-blue-50 border-blue-300 text-blue-700" : "bg-white border-gray-300 text-gray-700"
              }`}
            >
              All Studio Media
            </button>
            <button
              onClick={() => setScope("shared")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                scope === "shared" ? "bg-blue-50 border-blue-300 text-blue-700" : "bg-white border-gray-300 text-gray-700"
              }`}
            >
              Shared Only
            </button>
            <label className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-semibold cursor-pointer hover:bg-blue-800">
              <Upload className="w-3.5 h-3.5" /> Upload Shared Image
              <input type="file" accept="image/*" onChange={uploadShared} className="hidden" />
            </label>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {assets.map((a) => (
            <div key={a.id} className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
              <div className="h-36 bg-gray-50 flex items-center justify-center p-2">
                {a.mediaType === "image" ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.fileUrl} alt={a.name} className="max-h-full max-w-full object-contain" />
                ) : (
                  <span className="text-xs font-mono text-gray-500">FONT FILE</span>
                )}
              </div>
              <div className="p-3 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <strong className="truncate text-gray-900">{a.name}</strong>
                  <button
                    onClick={() => removeAsset(a.id)}
                    title="Delete asset"
                    className="text-gray-400 hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="text-[11px] text-gray-500">
                  {a.project ? a.project.title : "Shared"} • Used in {a._count.takes} takes
                </div>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

