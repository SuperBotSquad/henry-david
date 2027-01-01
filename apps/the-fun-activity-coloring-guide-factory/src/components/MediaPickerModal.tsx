"use client";

import { useCallback, useEffect, useState } from "react";
import { Search, X } from "lucide-react";

interface LibraryAsset {
  id: string;
  name: string;
  fileUrl: string;
  mediaType: string;
  sourceType: string | null;
  generatorModel: string | null;
  prompt: string | null;
  seed: string | null;
  project: { id: string; title: string } | null;
}

export function MediaPickerModal({
  projectId,
  slotLabel,
  onPick,
  onClose,
}: {
  projectId: string;
  slotLabel: string;
  onPick: (assetId: string) => Promise<void>;
  onClose: () => void;
}) {
  const [scope, setScope] = useState<"project" | "shared" | "all">("project");
  const [query, setQuery] = useState("");
  const [assets, setAssets] = useState<LibraryAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [pickingId, setPickingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ scope, mediaType: "image" });
      if (scope === "project") qs.set("projectId", projectId);
      const res = await fetch(`/api/media?${qs.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setAssets(data.assets || []);
      }
    } finally {
      setLoading(false);
    }
  }, [scope, projectId]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = assets.filter((a) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      a.name.toLowerCase().includes(q) ||
      (a.prompt || "").toLowerCase().includes(q) ||
      (a.generatorModel || "").toLowerCase().includes(q)
    );
  });

  async function handleSelect(assetId: string) {
    setPickingId(assetId);
    try {
      await onPick(assetId);
      onClose();
    } finally {
      setPickingId(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl border border-gray-200 shadow-2xl max-w-4xl w-full max-h-[85vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-gray-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-gray-900 text-sm">Pick Image from Library</h2>
            <p className="text-xs text-gray-500">
              Select an existing image to stage into <strong>{slotLabel}</strong> (reusable across any number of pages).
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-gray-100 bg-gray-50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            {(
              [
                ["project", "This Project"],
                ["shared", "Shared Only"],
                ["all", "All Studio Media"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setScope(id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                  scope === id
                    ? "bg-blue-50 border-blue-400 text-blue-700"
                    : "bg-white border-gray-300 text-gray-600 hover:bg-gray-50"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[220px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search filename, prompt, model..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-gray-300 bg-white text-xs"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="text-xs text-gray-500 text-center py-12">Loading library...</div>
          ) : filtered.length === 0 ? (
            <div className="text-xs text-gray-500 text-center py-12">
              No matching images found in this scope. Try switching to <strong>All Studio Media</strong> or upload a new image.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {filtered.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  disabled={pickingId !== null}
                  onClick={() => handleSelect(a.id)}
                  className="group text-left bg-white border border-gray-200 rounded-xl overflow-hidden hover:border-blue-500 hover:shadow-md transition flex flex-col"
                >
                  <div className="h-32 w-full bg-gray-50 flex items-center justify-center p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={a.fileUrl} alt={a.name} className="max-h-full max-w-full object-contain" />
                  </div>
                  <div className="p-2.5 text-xs border-t border-gray-100 w-full">
                    <div className="font-semibold text-gray-900 truncate group-hover:text-blue-700">{a.name}</div>
                    <div className="text-[10px] text-gray-500 truncate mt-0.5">
                      {pickingId === a.id ? "Staging..." : a.generatorModel || a.sourceType || "uploaded"}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

