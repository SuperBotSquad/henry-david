"use client";

import { useState } from "react";
import { CheckCircle2, RotateCcw, Send, Trash2 } from "lucide-react";

export interface CommentRecord {
  id: string;
  authorName: string;
  authorType: string;
  source: string;
  content: string;
  resolved: boolean;
  resolvedBy: string | null;
  resolvedVia: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export function CommentPanel({
  target,
  comments,
  onChanged,
  placeholder = "Leave feedback for Henry David or a note for yourself...",
}: {
  target: { projectId?: string; bookId?: string; pageId?: string };
  comments: CommentRecord[];
  onChanged: () => void;
  placeholder?: string;
}) {
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function postComment(e: React.FormEvent) {
    e.preventDefault();
    if (!content.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Client-Source": "ui" },
        body: JSON.stringify({ ...target, content: content.trim() }),
      });
      if (res.ok) {
        setContent("");
        onChanged();
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleResolved(c: CommentRecord) {
    await fetch(`/api/comments/${c.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "X-Client-Source": "ui" },
      body: JSON.stringify({ resolved: !c.resolved }),
    });
    onChanged();
  }

  async function removeComment(id: string) {
    await fetch(`/api/comments/${id}`, { method: "DELETE" });
    onChanged();
  }

  return (
    <div className="space-y-3">
      {comments.length === 0 && (
        <div className="text-xs text-gray-500 bg-gray-50 border border-dashed border-gray-200 rounded-lg p-3 text-center">
          No comments yet. Add a note or revision request below.
        </div>
      )}

      {comments.map((c) => (
        <div
          key={c.id}
          className={`border rounded-lg p-3 text-sm ${
            c.resolved ? "bg-gray-50 border-gray-200 opacity-80" : "bg-white border-gray-200"
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <strong className="text-xs font-semibold text-gray-900">{c.authorName}</strong>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${
                  c.authorType === "agent"
                    ? "bg-purple-50 text-purple-700"
                    : "bg-blue-50 text-blue-700"
                }`}
              >
                {c.authorType === "agent" ? "Agent" : "Human"} • {c.source.toUpperCase()}
              </span>
            </div>
            {c.resolved && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-green-50 text-green-700">
                Resolved
              </span>
            )}
          </div>

          <p className="text-gray-800 text-[13px] whitespace-pre-wrap mb-2">{c.content}</p>

          <div className="flex items-center justify-between gap-2 text-[11px] text-gray-500">
            <span>
              {c.resolved && c.resolvedBy
                ? `Resolved by ${c.resolvedBy} (via ${(c.resolvedVia || "ui").toUpperCase()})`
                : new Date(c.createdAt).toLocaleString()}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => toggleResolved(c)}
                title={c.resolved ? "Reopen this comment" : "Mark this comment resolved"}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 text-[11px] font-medium"
              >
                {c.resolved ? (
                  <>
                    <RotateCcw className="w-3 h-3" /> Reopen
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3 h-3 text-green-600" /> Resolve
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => removeComment(c.id)}
                title="Delete comment"
                className="p-1 rounded border border-gray-200 bg-white text-gray-400 hover:text-red-600 hover:border-red-200"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      ))}

      <form onSubmit={postComment} className="pt-2 space-y-2">
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={placeholder}
          rows={3}
          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button
          type="submit"
          disabled={submitting || !content.trim()}
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 disabled:opacity-50"
        >
          <Send className="w-3.5 h-3.5" />
          {submitting ? "Posting..." : "Post Comment"}
        </button>
      </form>
    </div>
  );
}

