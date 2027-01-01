"use client";

import { useState } from "react";
import { FlipHorizontal, FlipVertical, RotateCw, Scissors, Sparkles, X } from "lucide-react";

export function ImageEditorModal({
  asset,
  pageId,
  slot,
  onClose,
  onSaved,
}: {
  asset: { id: string; name: string; fileUrl: string };
  pageId?: string;
  slot?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [rotate, setRotate] = useState<0 | 90 | 180 | 270>(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [brightness, setBrightness] = useState(1);
  const [contrast, setContrast] = useState(1);
  const [saturation, setSaturation] = useState(1);
  const [cleanEdges, setCleanEdges] = useState(false);
  const [trimAndSquare, setTrimAndSquare] = useState(false);
  const [saving, setSaving] = useState(false);

  async function saveEdit() {
    setSaving(true);
    try {
      const res = await fetch(`/api/media/${asset.id}/edit`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Client-Source": "ui" },
        body: JSON.stringify({
          rotate,
          flipH,
          flipV,
          brightness,
          contrast,
          saturation,
          cleanEdges,
          trimAndSquare,
          stageOnPageId: pageId,
          slot: slot || "main",
          setActive: true,
        }),
      });
      if (res.ok) {
        onSaved();
        onClose();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl border border-gray-200 shadow-2xl max-w-3xl w-full overflow-hidden">
        <div className="px-5 py-3.5 border-b border-gray-200 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-gray-900 text-sm">Non-Destructive Image Editor</h2>
            <p className="text-xs text-gray-500">
              Edits save as a new candidate take — your original image is never overwritten.
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 p-5">
          <div className="bg-gray-100 rounded-lg border border-gray-200 flex items-center justify-center p-4 min-h-[280px] overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={asset.fileUrl}
              alt={asset.name}
              className="max-h-64 max-w-full object-contain transition-transform"
              style={{
                transform: `rotate(${rotate}deg) scaleX(${flipH ? -1 : 1}) scaleY(${flipV ? -1 : 1})`,
                filter: `brightness(${brightness}) contrast(${contrast}) saturate(${cleanEdges ? 0 : saturation})`,
              }}
            />
          </div>

          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setRotate(((rotate + 90) % 360) as 0 | 90 | 180 | 270)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-medium hover:bg-gray-50"
              >
                <RotateCw className="w-3.5 h-3.5" /> Rotate 90° ({rotate}°)
              </button>
              <button
                type="button"
                onClick={() => setFlipH(!flipH)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium ${
                  flipH ? "bg-blue-50 border-blue-300 text-blue-700" : "bg-white border-gray-300 hover:bg-gray-50"
                }`}
              >
                <FlipHorizontal className="w-3.5 h-3.5" /> Flip H
              </button>
              <button
                type="button"
                onClick={() => setFlipV(!flipV)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium ${
                  flipV ? "bg-blue-50 border-blue-300 text-blue-700" : "bg-white border-gray-300 hover:bg-gray-50"
                }`}
              >
                <FlipVertical className="w-3.5 h-3.5" /> Flip V
              </button>
            </div>

            <div className="space-y-2.5">
              <label className="block text-xs font-medium text-gray-700">
                Brightness ({brightness.toFixed(2)})
                <input
                  type="range"
                  min={0.5}
                  max={1.5}
                  step={0.05}
                  value={brightness}
                  onChange={(e) => setBrightness(Number(e.target.value))}
                  className="w-full mt-1"
                />
              </label>
              <label className="block text-xs font-medium text-gray-700">
                Contrast ({contrast.toFixed(2)})
                <input
                  type="range"
                  min={0.5}
                  max={2.0}
                  step={0.05}
                  value={contrast}
                  onChange={(e) => setContrast(Number(e.target.value))}
                  className="w-full mt-1"
                />
              </label>
              <label className="block text-xs font-medium text-gray-700">
                Saturation ({saturation.toFixed(2)})
                <input
                  type="range"
                  min={0}
                  max={2.0}
                  step={0.05}
                  value={saturation}
                  onChange={(e) => setSaturation(Number(e.target.value))}
                  className="w-full mt-1"
                />
              </label>
            </div>

            <div className="space-y-2 pt-1 border-t border-gray-200">
              <label className="flex items-center gap-2 text-xs font-medium text-gray-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cleanEdges}
                  onChange={(e) => setCleanEdges(e.target.checked)}
                />
                <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                Clean B&amp;W Coloring Edges (High-contrast line art)
              </label>
              <label className="flex items-center gap-2 text-xs font-medium text-gray-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={trimAndSquare}
                  onChange={(e) => setTrimAndSquare(e.target.checked)}
                />
                <Scissors className="w-3.5 h-3.5 text-blue-600" />
                Trim Whitespace &amp; Pad to 1:1 Square
              </label>
            </div>
          </div>
        </div>

        <div className="px-5 py-3 bg-gray-50 border-t border-gray-200 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-gray-300 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={saveEdit}
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 disabled:opacity-50"
          >
            {saving ? "Saving New Take..." : "Save as New Take ★"}
          </button>
        </div>
      </div>
    </div>
  );
}

