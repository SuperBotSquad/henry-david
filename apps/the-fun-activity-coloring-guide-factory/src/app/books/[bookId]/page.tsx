"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Eye,
  EyeOff,
  Flag,
  History,
  Images,
  MessageSquare,
  Plus,
  Printer,
  Scissors,
  Settings,
  Star,
  Trash2,
  Upload,
  Wand2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { TopBar } from "@/components/TopBar";
import { CommentPanel, type CommentRecord } from "@/components/CommentPanel";
import { HistoryPanel } from "@/components/HistoryPanel";
import { ImageEditorModal } from "@/components/ImageEditorModal";
import { MediaPickerModal } from "@/components/MediaPickerModal";
import { PagePreview, type ActivityPreviewTab, type StudioBookMeta, type StudioPage } from "@/components/PagePreview";
import { FONT_SIZE_KEYS, getBookSizeSpec, getFontSizeFields, getPageSpec, getSubPageSlots, IMAGE_SLOTS, normalizePageType, QUOTE_PUZZLE_TYPES, SUBPAGE_LABELS, SUBPAGE_VIEWS, type ExtraEditor, type SubPageView, PAGE_LAYOUTS, PAGE_TEXT_FIELDS, PAGE_TEXT_KEYS, PAGE_SECTIONS, PAGE_TYPES_BY_SECTION, parseBookFonts, COVER_TEXT_KEYS } from "@/lib/constants";
import { formatQuiz, listFormats, parseQuiz } from "@/lib/pageLists";
import { NOTEBOOK_LINE_DEFAULT } from "@/lib/printArt";

type ListKey = "glossary" | "facts" | "books" | "quiz";

interface FullPage extends StudioPage {
  comments: CommentRecord[];
}

interface FullBook extends StudioBookMeta {
  id: string;
  projectId: string;
  project: { id: string; title: string };
  pages: FullPage[];
  comments: CommentRecord[];
}

function statusDotClass(status: string) {
  if (status === "approved") return "bg-green-600";
  if (status === "needs_revision") return "bg-amber-500";
  if (status === "ready_for_review") return "bg-blue-600";
  return "bg-gray-300";
}

export default function BookStudioPage({ params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = use(params);
  const [book, setBook] = useState<FullBook | null>(null);
  const [selectedPageId, setSelectedPageId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<"comments" | "takes" | "content">("comments");
  const [showGuides, setShowGuides] = useState(true);
  const [spreadMode, setSpreadMode] = useState(true);
  const [zoom, setZoom] = useState<number | "fit">("fit");
  const [activityTab, setActivityTab] = useState<ActivityPreviewTab>("puzzle");
  const [showBookComments, setShowBookComments] = useState(false);
  // Page history / undo
  const [showHistory, setShowHistory] = useState(false);
  const [historyTick, setHistoryTick] = useState(0);
  const [undoToast, setUndoToast] = useState<{ revisionId: string; title: string } | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showLibraryPicker, setShowLibraryPicker] = useState(false);
  const [editingAsset, setEditingAsset] = useState<{ id: string; name: string; fileUrl: string; slot: string } | null>(null);

  // Add page modal state
  const [newSection, setNewSection] = useState("chapter");
  const [newPageType, setNewPageType] = useState("chapter");
  const [newTitle, setNewTitle] = useState("");

  // Selected page editable fields
  const [editTitle, setEditTitle] = useState("");
  const [editSubTitle, setEditSubTitle] = useState("");
  const [editBody, setEditBody] = useState("");
  const [editQuote, setEditQuote] = useState("");
  const [editLayout, setEditLayout] = useState("spread_text_left");
  const [editShowQuote, setEditShowQuote] = useState(true);
  const [editShowChibis, setEditShowChibis] = useState(false);
  const [editIncludeToc, setEditIncludeToc] = useState(true);
  const [editNotebookStyle, setEditNotebookStyle] = useState("lined");
  const [editFontSizes, setEditFontSizes] = useState<Record<string, string>>({});
  const [editText, setEditText] = useState<Record<string, string>>({});
  const [editAttribution, setEditAttribution] = useState("");
  const [editDedication, setEditDedication] = useState("");
  const [selectedSlot, setSelectedSlot] = useState<string>("main");
  // List settings (glossary, facts, other books, quiz) edited as plain text, and number settings
  const [editLists, setEditLists] = useState<Record<ListKey, string>>({ glossary: "", facts: "", books: "", quiz: "" });
  const [editNums, setEditNums] = useState<Record<string, string>>({});
  const [editLineColor, setEditLineColor] = useState("");
  const [listProblems, setListProblems] = useState<string[]>([]);
  // What the list / number fields held when the page was opened: only fields the user changed are saved,
  // so live updates from agents are not overwritten and untouched data is never re-parsed.
  const listBase = useRef<Record<string, string>>({});
  const numBase = useRef<Record<string, string>>({});
  const [puzzleInput, setPuzzleInput] = useState("");
  const [mazeW, setMazeW] = useState(12);
  const [mazeH, setMazeH] = useState(12);
  const [savingPage, setSavingPage] = useState(false);

  // Cover page (book-level) metadata fields
  const [coverTitle, setCoverTitle] = useState("");
  const [coverSubTitle, setCoverSubTitle] = useState("");
  const [coverBylineLabel, setCoverBylineLabel] = useState("");
  const [coverBylines, setCoverBylines] = useState("");
  const [coverPublisher, setCoverPublisher] = useState("");
  const [coverCopyright, setCoverCopyright] = useState("");

  const load = useCallback(async () => {
    const res = await fetch(`/api/books/${bookId}`);
    if (res.ok) {
      const data = await res.json();
      const loaded: FullBook = data.book;
      setBook(loaded);
      setHistoryTick((t) => t + 1); // keep an open History panel live
      setSelectedPageId((prev) => {
        if (prev && loaded.pages.some((p) => p.id === prev)) return prev;
        return loaded.pages[0]?.id ?? null;
      });
    }
  }, [bookId]);

  useEffect(() => {
    load();
    const es = new EventSource("/api/events/stream");
    es.onmessage = () => load();
    return () => es.close();
  }, [load]);

  const selectedPage = book?.pages.find((p) => p.id === selectedPageId) ?? null;
  // What this page type prints (one table for editor, API, preview and print: src/lib/pageSpecs.ts).
  // The form follows the layout picked in the editor; the image slots follow the saved layout.
  const sup = selectedPage ? getPageSpec(selectedPage.pageType, selectedPage.section, editLayout) : null;
  const savedSpec = selectedPage ? getPageSpec(selectedPage.pageType, selectedPage.section, selectedPage.layout) : null;
  const hasExtra = (x: ExtraEditor) => Boolean(sup?.extras.includes(x));
  const pageData = parseJsonObject(selectedPage?.dataJson);
  const isPuzzle5 = selectedPage ? QUOTE_PUZZLE_TYPES.includes(selectedPage.pageType) : false;
  const subPage: SubPageView | null =
    selectedPage?.section === "activity" && (SUBPAGE_VIEWS as string[]).includes(activityTab) ? (activityTab as SubPageView) : null;
  const ctxSlots = subPage ? getSubPageSlots(subPage) : savedSpec?.slots ?? [];
  // Images sitting in slots this page does not print (e.g. after a page type or layout change).
  const printableSlotIds = new Set([...(savedSpec?.slots ?? []), ...(savedSpec?.subPages ?? []).flatMap((v) => getSubPageSlots(v))].map((s) => s.id));
  if (printableSlotIds.has("main")) printableSlotIds.add("cover"); // old books: "cover" prints as the main picture
  const strayTakes = selectedPage ? selectedPage.takes.filter((t) => !printableSlotIds.has(t.slot)) : [];
  const pendingTabRef = useRef<ActivityPreviewTab | null>(null);

  useEffect(() => {
    if (!selectedPage) return;
    setEditTitle(selectedPage.title);
    setEditSubTitle(selectedPage.subTitle || "");
    setEditBody(selectedPage.bodyText || "");
    setEditQuote(selectedPage.characterQuote || "");
    setEditLayout(selectedPage.layout);
    setEditShowQuote(selectedPage.showQuote);
    setEditShowChibis(selectedPage.showChibis);
    setEditIncludeToc(selectedPage.includeInToc);
    setActivityTab(pendingTabRef.current ?? (selectedPage.pageType === "draw_by_grid" ? "grid_ref" : "puzzle"));
    pendingTabRef.current = null;
    if (book && selectedPage.pageType === "cover") {
      setCoverTitle(book.title || "");
      setCoverSubTitle(book.subTitle || "");
      setCoverBylineLabel(book.bylineLabel || "");
      setCoverBylines(book.bylines || "");
      setCoverPublisher(book.publisher || "");
      setCoverCopyright(book.copyright || "");
    }

    try {
      const d = selectedPage.dataJson ? JSON.parse(selectedPage.dataJson) : {};
      setEditNotebookStyle(String(d.notebookStyle || "lined"));
      setEditFontSizes(Object.fromEntries(FONT_SIZE_KEYS.map((k) => [k, typeof d[k] === "number" ? String(d[k]) : ""])));
      setEditText(Object.fromEntries(PAGE_TEXT_KEYS.map((k) => [k, typeof d[k] === "string" ? (d[k] as string) : ""])));
      setEditAttribution(typeof d.attribution === "string" ? d.attribution : "");
      setEditDedication(typeof d.dedication === "string" ? d.dedication : "");
      if (selectedPage.pageType === "crossword" && Array.isArray(d.entries)) {
        setPuzzleInput(d.entries.map((e: { word: string; clue: string }) => `${e.word} | ${e.clue}`).join("\n"));
      } else if (Array.isArray(d.words)) {
        setPuzzleInput(d.words.join("\n"));
      } else {
        setPuzzleInput("");
      }
      setMazeW(typeof d.width === "number" ? d.width : 12);
      setMazeH(typeof d.height === "number" ? d.height : 12);
      const lists = {
        glossary: listFormats.glossary.toText(d.glossary),
        facts: listFormats.facts.toText(d.facts),
        books: listFormats.books.toText(d.books),
        quiz: formatQuiz(d.questions),
      };
      setEditLists(lists);
      listBase.current = { ...lists };
      const nums = Object.fromEntries(
        ["gridSize", "wordCount", "rows", "cols"].map((k) => [k, (typeof d[k] === "number" || (typeof d[k] === "string" && d[k] !== "")) && Number.isFinite(Number(d[k])) ? String(d[k]) : ""])
      );
      setEditNums(nums);
      numBase.current = { ...nums };
      setEditLineColor(typeof d.lineColor === "string" ? d.lineColor : "");
      setListProblems([]);
    } catch {
      setPuzzleInput("");
    }
    // Load the editor fields only when the user switches pages, not on every live update of the book.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPage?.id]);

  useEffect(() => {
    if (ctxSlots.length && !ctxSlots.some((sl) => sl.id === selectedSlot)) setSelectedSlot(ctxSlots[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subPage, selectedPage?.id, ctxSlots.map((sl) => sl.id).join(",")]);

  /** Shows the API's message when a change is refused (so nothing fails silently). Returns res.ok. */
  async function reportFailure(res: Response, what: string): Promise<boolean> {
    if (res.ok) return true;
    const body = await res.json().catch(() => null);
    const err = body?.error;
    window.alert(`${what} failed: ${typeof err === "string" ? err : JSON.stringify(err ?? res.status)}`);
    return false;
  }

  function parseJsonObject(raw: string | null | undefined): Record<string, unknown> {
    try {
      return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }

  const SUB_FLAG: Record<string, string> = { instruction: "includeInstruction", solution: "includeSolution", award: "includeAward" };

  function subPageEnabled(d: Record<string, unknown>, pageType: string, v: SubPageView): boolean {
    if (v === "instruction") return d.includeInstruction === true;
    if (v === "award") return d.includeAward === true;
    if (v === "solution") return QUOTE_PUZZLE_TYPES.includes(pageType) && d.includeSolution !== false;
    return pageType === "draw_by_grid";
  }

  async function setDataFlag(page: FullPage, patch: Record<string, unknown>) {
    const existing = parseJsonObject(page.dataJson);
    await fetch(`/api/pages/${page.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "X-Client-Source": "ui" },
      body: JSON.stringify({ data: { ...existing, ...patch } }),
    });
    await load();
  }

  function backToParent() {
    if (!selectedPage) return;
    setActivityTab(selectedPage.pageType === "draw_by_grid" ? "grid_ref" : "puzzle");
  }

  function openSub(pageId: string, view: SubPageView) {
    if (pageId !== selectedPageId) {
      pendingTabRef.current = view;
      setSelectedPageId(pageId);
    } else {
      setActivityTab(view);
    }
    setInspectorTab("content");
    setSpreadMode(false);
  }

  async function addSubPage(page: FullPage, view: SubPageView) {
    await setDataFlag(page, { [SUB_FLAG[view]]: true });
    openSub(page.id, view);
  }

  async function removeSubPage(view: SubPageView) {
    if (!selectedPage || !SUB_FLAG[view]) return;
    backToParent();
    await setDataFlag(selectedPage, { [SUB_FLAG[view]]: false });
  }

  function renderFontSizes() {
    if (!selectedPage) return null;
    const fields = getFontSizeFields(selectedPage.pageType, selectedPage.section, subPage, pageData, editLayout);
    if (fields.length === 0) return null;
    return (
      <div className="p-2.5 rounded-lg bg-gray-50 border border-gray-200 space-y-1.5">
        <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Font Sizes (pt — blank = book default)</div>
        <div className="grid grid-cols-2 gap-2">
          {fields.map((f) => (
            <div key={f.key}>
              <label className="block text-[10px] font-semibold text-gray-600 mb-0.5">{f.label}</label>
              <input
                type="number"
                step="0.5"
                min={6}
                max={120}
                placeholder="Default"
                value={editFontSizes[f.key] ?? ""}
                onChange={(e) => setEditFontSizes((prev) => ({ ...prev, [f.key]: e.target.value }))}
                className="w-full rounded border border-gray-300 bg-white px-2 py-1 text-xs"
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  function renderTextField(key: string, tone: "blue" | "gray" = "blue") {
    const f = PAGE_TEXT_FIELDS[key];
    const cls =
      tone === "blue"
        ? "w-full rounded border border-blue-200 bg-white px-2 py-1.5 text-xs"
        : "w-full rounded-lg border border-gray-300 px-3 py-1.5 text-xs";
    const labelCls =
      tone === "blue"
        ? "block text-[11px] font-semibold text-blue-900 mb-0.5"
        : "block font-bold uppercase tracking-wider text-gray-500 text-[10px] mb-1";
    return (
      <div key={key}>
        <label className={labelCls}>{f.label}</label>
        {f.kind === "textarea" ? (
          <textarea
            value={editText[key] ?? ""}
            onChange={(e) => setEditText((prev) => ({ ...prev, [key]: e.target.value }))}
            rows={3}
            placeholder={f.placeholder}
            className={cls}
          />
        ) : (
          <input
            value={editText[key] ?? ""}
            onChange={(e) => setEditText((prev) => ({ ...prev, [key]: e.target.value }))}
            placeholder={f.placeholder}
            className={cls}
          />
        )}
      </div>
    );
  }

  async function savePageChanges(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPage || !book) return;
    setSavingPage(true);
    try {
      let existing: Record<string, unknown> = {};
      try {
        existing = selectedPage.dataJson ? JSON.parse(selectedPage.dataJson) : {};
      } catch {
        existing = {};
      }
      const nextData: Record<string, unknown> = { ...existing };
      for (const k of FONT_SIZE_KEYS) {
        const raw = (editFontSizes[k] ?? "").trim();
        const n = Number(raw);
        if (raw !== "" && Number.isFinite(n) && n >= 6 && n <= 120) nextData[k] = n;
        else delete nextData[k];
      }
      for (const k of PAGE_TEXT_KEYS) {
        // Keep the text exactly as typed (leading spaces / blank lines are layout); only a
        // whitespace-only value counts as "empty" and falls back to the default.
        const v = editText[k] ?? "";
        if (v.trim()) nextData[k] = v;
        else delete nextData[k];
      }
      if (selectedPage.pageType === "cover") {
        await Promise.all([
          fetch(`/api/books/${book.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json", "X-Client-Source": "ui" },
            body: JSON.stringify({
              title: coverTitle.trim() || book.title,
              subTitle: coverSubTitle.trim() || null,
              bylineLabel: coverBylineLabel.trim() || "",
              bylines: coverBylines.trim() || null,
              publisher: coverPublisher.trim() || null,
              copyright: coverCopyright.trim() || null,
            }),
          }),
          fetch(`/api/pages/${selectedPage.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json", "X-Client-Source": "ui" },
            body: JSON.stringify({ showChibis: editShowChibis, data: nextData }),
          }),
        ]);
        await load();
        return;
      }
      if (selectedPage.pageType === "epigraph") {
        if (editAttribution.trim()) nextData.attribution = editAttribution;
        else delete nextData.attribution;
        if (editDedication.trim()) nextData.dedication = editDedication;
        else delete nextData.dedication;
      }

      // List settings: only for the page types that print them (others keep their data untouched).
      const problems: string[] = [];
      const setList = (key: string, items: unknown[]) => {
        if (items.length) nextData[key] = items;
        else delete nextData[key];
      };
      const listChanged = (k: ListKey) => editLists[k] !== listBase.current[k];
      if (hasExtra("glossary") && listChanged("glossary")) setList("glossary", listFormats.glossary.fromText(editLists.glossary));
      if (hasExtra("facts") && listChanged("facts")) setList("facts", listFormats.facts.fromText(editLists.facts));
      if (hasExtra("books") && listChanged("books")) setList("books", listFormats.books.fromText(editLists.books));
      if (hasExtra("quiz") && listChanged("quiz")) {
        const q = parseQuiz(editLists.quiz);
        if (q.problems.length) {
          // Nothing is saved until the questions read cleanly, so no question is silently dropped.
          setListProblems(q.problems);
          return;
        }
        setList("questions", q.questions);
      }
      const setNum = (key: string, min: number, max: number) => {
        if ((editNums[key] ?? "") === (numBase.current[key] ?? "")) return; // untouched: keep what is stored
        const n = Number((editNums[key] ?? "").trim());
        if ((editNums[key] ?? "").trim() !== "" && Number.isFinite(n)) nextData[key] = Math.round(Math.max(min, Math.min(max, n)));
        else delete nextData[key];
      };
      if (hasExtra("drawByGrid")) setNum("gridSize", 3, 12);
      if (hasExtra("dotsAndBoxes")) {
        setNum("rows", 2, 20);
        setNum("cols", 2, 20);
      }
      if (hasExtra("notebook")) {
        nextData.notebookStyle = editNotebookStyle;
        if (/^#[0-9a-f]{3,8}$/i.test(editLineColor.trim())) nextData.lineColor = editLineColor.trim();
        else delete nextData.lineColor;
      }
      setListProblems(problems);
      const mergedData = nextData;
      const saveRes = await fetch(`/api/pages/${selectedPage.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "X-Client-Source": "ui" },
        body: JSON.stringify({
          title: editTitle.trim() || selectedPage.title,
          subTitle: editSubTitle.trim() || null,
          bodyText: editBody,
          characterQuote: editQuote || null,
          layout: editLayout,
          showQuote: editShowQuote,
          showChibis: editShowChibis,
          includeInToc: editIncludeToc,
          ...(mergedData !== undefined ? { data: mergedData } : {}),
        }),
      });
      if (await reportFailure(saveRes, "Saving the page")) {
        listBase.current = { ...editLists };
        numBase.current = { ...editNums };
      }
      load();
    } finally {
      setSavingPage(false);
    }
  }

  async function updatePageStatus(status: "draft" | "ready_for_review" | "approved" | "needs_revision") {
    if (!selectedPage) return;
    await fetch(`/api/pages/${selectedPage.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "X-Client-Source": "ui" },
      body: JSON.stringify({ status }),
    });
    load();
  }

  async function toggleVisibility(page: FullPage) {
    await fetch(`/api/pages/${page.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "X-Client-Source": "ui" },
      body: JSON.stringify({ visible: !page.visible }),
    });
    load();
  }

  async function movePage(page: FullPage, dir: -1 | 1) {
    if (!book) return;
    const ordered = [...book.pages].sort((a, b) => a.order - b.order);
    const idx = ordered.findIndex((p) => p.id === page.id);
    const target = idx + dir;
    if (target < 0 || target >= ordered.length) return;
    [ordered[idx], ordered[target]] = [ordered[target], ordered[idx]];
    await fetch(`/api/books/${book.id}/pages/reorder`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Client-Source": "ui" },
      body: JSON.stringify({ pageIds: ordered.map((p) => p.id) }),
    });
    load();
  }

  async function deletePage(pageId: string) {
    const title = book?.pages.find((p) => p.id === pageId)?.title ?? "page";
    const res = await fetch(`/api/pages/${pageId}`, { method: "DELETE", headers: { "X-Client-Source": "ui" } });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.revisionId) {
      // Nothing is lost: offer a one-click Undo (the page also stays in History > Recently deleted).
      setUndoToast({ revisionId: data.revisionId, title });
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      undoTimerRef.current = setTimeout(() => setUndoToast(null), 20000);
    }
    load();
  }

  async function restoreFromHistory(revisionId: string) {
    const res = await fetch(`/api/history/${revisionId}/restore`, { method: "POST", headers: { "X-Client-Source": "ui" } });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.pageId) setSelectedPageId(data.pageId);
    await load();
  }

  async function undoDelete() {
    if (!undoToast) return;
    const id = undoToast.revisionId;
    setUndoToast(null);
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    await restoreFromHistory(id);
  }

  async function addPage(e: React.FormEvent) {
    e.preventDefault();
    if (!book || !newTitle.trim()) return;
    const res = await fetch(`/api/books/${book.id}/pages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Client-Source": "ui" },
      body: JSON.stringify({
        section: newSection,
        pageType: newPageType,
        title: newTitle.trim(),
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setNewTitle("");
      setShowAddModal(false);
      await load();
      if (data.page?.id) setSelectedPageId(data.page.id);
    }
  }

  async function uploadAndStageImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !book || !selectedPage) return;
    const fd = new FormData();
    fd.append("file", file);
    fd.append("projectId", book.projectId);
    fd.append("sourceType", "uploaded");
    const uploadRes = await fetch("/api/media", { method: "POST", headers: { "X-Client-Source": "ui" }, body: fd });
    if (uploadRes.ok) {
      const { asset } = await uploadRes.json();
      const res = await fetch(`/api/pages/${selectedPage.id}/takes`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Client-Source": "ui" },
        body: JSON.stringify({ assetId: asset.id, slot: selectedSlot, isActive: true }),
      });
      await reportFailure(res, "Adding the image to the page (it is in the Media library)");
      load();
    }
    e.target.value = "";
  }

  async function stageLibraryAsset(assetId: string) {
    if (!selectedPage) return;
    const res = await fetch(`/api/pages/${selectedPage.id}/takes`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Client-Source": "ui" },
      body: JSON.stringify({ assetId, slot: selectedSlot, isActive: true }),
    });
    await reportFailure(res, "Adding the image to the page");
    load();
  }

  async function removeTake(takeId: string) {
    await fetch(`/api/takes/${takeId}`, { method: "DELETE", headers: { "X-Client-Source": "ui" } });
    load();
  }

  async function changePageType(value: string) {
    if (!selectedPage) return;
    const [section, pageType] = value.split(":");
    if (!section || !pageType || (section === selectedPage.section && pageType === normalizePageType(selectedPage.pageType))) return;
    const res = await fetch(`/api/pages/${selectedPage.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "X-Client-Source": "ui" },
      body: JSON.stringify({ section, pageType }),
    });
    await reportFailure(res, "Changing the page type");
    load();
  }

  function renderTypeSelect() {
    if (!selectedPage) return null;
    return (
      <div>
        <label className="block font-bold uppercase tracking-wider text-gray-500 text-[10px] mb-1">Page Type</label>
        <select
          value={`${selectedPage.section}:${normalizePageType(selectedPage.pageType)}`}
          onChange={(e) => changePageType(e.target.value)}
          className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs"
        >
          {PAGE_SECTIONS.map((sec) => (
            <optgroup key={sec.id} label={sec.label}>
              {(PAGE_TYPES_BY_SECTION[sec.id] || []).map((t) => (
                <option key={`${sec.id}:${t.id}`} value={`${sec.id}:${t.id}`}>{t.label}</option>
              ))}
            </optgroup>
          ))}
        </select>
        <p className="mt-1 text-[10px] text-gray-500">Changes right away. Text and images are kept; anything the new type does not print is listed under Image Takes.</p>
      </div>
    );
  }

  function renderListField(key: ListKey, label: string, rows = 5) {
    const placeholder =
      key === "quiz"
        ? "Who wove pictures with punched cards?\nA: Babbage\n*B: Jacquard\nC: Turing\nWhy: His loom read its pattern from cards.\n\n(blank line, then the next question; * marks the right answer)"
        : listFormats[key].placeholder;
    return (
      <div key={key}>
        <label className="block font-bold uppercase tracking-wider text-gray-500 text-[10px] mb-1">{label}</label>
        <textarea
          value={editLists[key]}
          onChange={(e) => setEditLists((prev) => ({ ...prev, [key]: e.target.value }))}
          rows={rows}
          placeholder={placeholder}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs font-mono"
        />
      </div>
    );
  }

  function renderNumField(key: string, label: string, placeholder: string) {
    return (
      <div key={key}>
        <label className="block text-[11px] font-semibold text-gray-600 mb-0.5">{label}</label>
        <input
          type="number"
          value={editNums[key] ?? ""}
          onChange={(e) => setEditNums((prev) => ({ ...prev, [key]: e.target.value }))}
          placeholder={placeholder}
          className="w-full rounded border border-gray-300 bg-white px-2 py-1 text-xs"
        />
      </div>
    );
  }

  async function setActiveTake(takeId: string) {
    await fetch(`/api/takes/${takeId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "X-Client-Source": "ui" },
      body: JSON.stringify({ isActive: true, rating: "winner" }),
    });
    load();
  }

  async function generatePuzzle() {
    if (!selectedPage) return;
    let payload: Record<string, unknown> = {};
    if (selectedPage.pageType === "crossword") {
      const entries = puzzleInput
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const [word, clue] = line.split("|").map((s) => s.trim());
          return { word: word || "", clue: clue || `Clue for ${word}` };
        });
      payload = { entries };
    } else if (selectedPage.pageType === "word_search" || selectedPage.pageType === "word_scramble") {
      const words = puzzleInput
        .split(/[\n,]+/)
        .map((w) => w.trim())
        .filter(Boolean);
      // Rebuilding a puzzle never switches its Solution page back on: that stays the user's choice.
      payload = { words };
      const key = selectedPage.pageType === "word_search" ? "gridSize" : "wordCount";
      const n = Number((editNums[key] ?? "").trim());
      if ((editNums[key] ?? "").trim() !== "" && Number.isFinite(n)) payload[key] = Math.round(n);
    } else if (selectedPage.pageType === "maze") {
      payload = { width: mazeW, height: mazeH };
    }

    await fetch(`/api/pages/${selectedPage.id}/puzzle/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Client-Source": "ui" },
      body: JSON.stringify(payload),
    });
    load();
  }

  if (!book) {
    return (
      <div className="min-h-screen flex flex-col">
        <TopBar breadcrumbs={[{ label: "Loading Book Studio..." }]} />
        <div className="p-8 text-sm text-gray-500">Loading Book Studio...</div>
      </div>
    );
  }

  const approvedCount = book.pages.filter((p) => p.visible && p.status === "approved").length;
  const revisionCount = book.pages.filter((p) => p.visible && p.status === "needs_revision").length;
  const openBookComments = book.comments.filter((c) => !c.resolved).length;
  const sizeSpec = getBookSizeSpec(book.bookSize);

  return (
    <div className="h-screen flex flex-col overflow-hidden">
      <TopBar
        breadcrumbs={[
          { label: "Projects", href: "/" },
          { label: book.project.title, href: `/projects/${book.projectId}` },
          { label: book.title },
        ]}
        actions={
          <>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-green-50 text-green-700" title="Approved visible pages">
              {approvedCount} Approved
            </span>
            {revisionCount > 0 && (
              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700" title="Pages flagged for revision">
                {revisionCount} Needs Revision
              </span>
            )}
            <button
              onClick={() => setShowHistory(true)}
              title="Page history: undo changes and restore deleted pages"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <History className="w-3.5 h-3.5" /> History
            </button>
            <button
              onClick={() => setShowBookComments(!showBookComments)}
              title="Open whole-book comments drawer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <MessageSquare className="w-3.5 h-3.5" /> Book Comments ({openBookComments})
            </button>
            <Link
              href={`/books/${book.id}/settings`}
              title="Configure KDP trim size, margins, typography, and backups"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <Settings className="w-3.5 h-3.5" /> Settings
            </Link>
            <Link
              href={`/books/${book.id}/print`}
              title="Full book assembly & print-ready HTML"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800"
            >
              <Printer className="w-3.5 h-3.5" /> Assembly &amp; Print
            </Link>
          </>
        }
      />

      {/* 3-PANE STUDIO */}
      <div className="flex-1 grid grid-cols-[270px_1fr_370px] overflow-hidden">
        {/* LEFT PANE: BOOK OUTLINE */}
        <aside className="bg-white border-r border-gray-200 flex flex-col overflow-hidden">
          <div className="px-3.5 py-3 border-b border-gray-200 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Book Outline</span>
            <button
              onClick={() => setShowAddModal(true)}
              title="Insert a new Front Matter, Chapter, Activity, or Back Matter page"
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-gray-300 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50"
            >
              <Plus className="w-3 h-3" /> Add
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-4">
            {PAGE_SECTIONS.map((sec) => {
              const items = book.pages.filter((p) => p.section === sec.id);
              return (
                <div key={sec.id}>
                  <div className="px-2 py-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-gray-400">
                    <span>{sec.label}</span>
                    <span>{items.length}</span>
                  </div>
                  <div className="space-y-0.5">
                    {items.map((p) => {
                      const openComments = p.comments.filter((c) => !c.resolved).length;
                      const active = p.id === selectedPage?.id;
                      const subs = p.section === "activity" ? (SUBPAGE_VIEWS.filter((v) => subPageEnabled(parseJsonObject(p.dataJson), p.pageType, v))) : [];
                      const ghosts =
                        active && p.section === "activity"
                          ? (["instruction", "solution", "award"] as SubPageView[]).filter(
                              (v) => (v !== "solution" || QUOTE_PUZZLE_TYPES.includes(p.pageType)) && !subs.includes(v)
                            )
                          : [];
                      return (
                        <div key={p.id}>
                        <div
                          onClick={() => setSelectedPageId(p.id)}
                          className={`group flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${active ? "bg-blue-50 text-blue-700 font-semibold" : "text-gray-700 hover:bg-gray-100"
                            } ${!p.visible ? "opacity-50 line-through" : ""}`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${statusDotClass(p.status)}`}
                              title={`Status: ${p.status}`}
                            />
                            <span className="truncate">{p.title}</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {openComments > 0 && (
                              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700">
                                {openComments}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={(ev) => {
                                ev.stopPropagation();
                                movePage(p, -1);
                              }}
                              title="Move page earlier"
                              className="opacity-0 group-hover:opacity-100 p-0.5 hover:text-gray-900"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(ev) => {
                                ev.stopPropagation();
                                movePage(p, 1);
                              }}
                              title="Move page later"
                              className="opacity-0 group-hover:opacity-100 p-0.5 hover:text-gray-900"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(ev) => {
                                ev.stopPropagation();
                                toggleVisibility(p);
                              }}
                              title={p.visible ? "Hide page from print" : "Show page in print"}
                              className="opacity-0 group-hover:opacity-100 p-0.5 hover:text-gray-900"
                            >
                              {p.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                            </button>
                          </div>
                        </div>
                        {subs.map((v) => (
                          <div
                            key={v}
                            onClick={() => openSub(p.id, v)}
                            className={`ml-5 mt-0.5 flex items-center gap-1.5 pl-2 pr-2 py-1 rounded-md text-[11px] cursor-pointer border-l-2 ${active && subPage === v
                                ? "bg-blue-50 text-blue-700 font-semibold border-blue-500"
                                : "text-gray-600 hover:bg-gray-100 border-gray-200"
                              } ${!p.visible ? "opacity-50" : ""}`}
                          >
                            <span className="opacity-50">&crarr;</span>
                            <span className="truncate">{SUBPAGE_LABELS[v]}</span>
                          </div>
                        ))}
                        {ghosts.map((v) => (
                          <div
                            key={`add-${v}`}
                            onClick={() => addSubPage(p, v)}
                            className="ml-5 mt-0.5 pl-2 pr-2 py-1 rounded-md text-[11px] cursor-pointer border-l-2 border-transparent text-gray-400 italic hover:text-blue-700 hover:bg-gray-50"
                          >
                            + Add {SUBPAGE_LABELS[v].toLowerCase()}
                          </div>
                        ))}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* CENTER PANE: LIVE PRINT-ACCURATE PREVIEW */}
        <section className="bg-[#eef0f4] flex flex-col overflow-hidden">
          <div className="bg-gray-50 border-b border-gray-200 px-4 py-2 flex items-center justify-between text-xs text-gray-600">
            <div className="flex items-center gap-2">
              <strong className="text-gray-900">{sizeSpec.label}</strong>
              <span>•</span>
              <span>{selectedPage ? selectedPage.title : "Select a page"}</span>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap justify-end">
              {selectedPage?.section === "activity" && (() => {
                let d: Record<string, unknown> = {};
                try {
                  d = selectedPage.dataJson ? JSON.parse(selectedPage.dataJson) : {};
                } catch {
                  d = {};
                }
                const hasInstruction = d.includeInstruction === true;
                const hasSolution =
                  ["crossword", "word_search", "word_scramble", "maze", "quiz"].includes(selectedPage.pageType) &&
                  d.includeSolution !== false;
                const hasAward = d.includeAward === true;
                const tabs: { id: ActivityPreviewTab; label: string }[] = [];
                if (hasInstruction) tabs.push({ id: "instruction", label: "Instruction" });
                if (selectedPage.pageType === "draw_by_grid") {
                  if (!spreadMode) {
                    tabs.push({ id: "grid_ref", label: "Reference Grid" });
                    tabs.push({ id: "grid_draw", label: "Blank Grid" });
                  }
                } else {
                  tabs.push({ id: "puzzle", label: selectedPage.pageType === "notebook" ? "Page" : "Puzzle" });
                }
                if (hasSolution) tabs.push({ id: "solution", label: "Solution Key" });
                if (hasAward) tabs.push({ id: "award", label: "Award Cert" });

                if (tabs.length <= 1) return null;
                return (
                  <div className="flex items-center border border-gray-300 rounded bg-white overflow-hidden" title="Preview each physical sheet this activity prints">
                    {tabs.map((t, idx) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setActivityTab(t.id)}
                        className={`px-2 py-1 text-[11px] font-semibold transition ${idx > 0 ? "border-l border-gray-200" : ""
                          } ${activityTab === t.id
                            ? t.id === "solution"
                              ? "bg-amber-50 text-amber-800"
                              : "bg-blue-50 text-blue-700"
                            : "text-gray-600 hover:bg-gray-100"
                          }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                );
              })()}
              <button
                onClick={() => setShowGuides(!showGuides)}
                title="Show or hide KDP margin & gutter guides"
                className={`px-2.5 py-1 rounded border text-xs font-medium ${showGuides ? "bg-blue-50 border-blue-300 text-blue-700" : "bg-white border-gray-300"
                  }`}
              >
                KDP Margins
              </button>
              {(() => {
                const supportsSpread =
                  (selectedPage?.section === "chapter" &&
                    selectedPage.layout !== "single_text" &&
                    selectedPage.layout !== "single_image") ||
                  (selectedPage?.section === "activity" &&
                    selectedPage.pageType === "draw_by_grid" &&
                    activityTab !== "instruction" &&
                    activityTab !== "award");
                return (
                  <button
                    onClick={() => supportsSpread && setSpreadMode(!spreadMode)}
                    disabled={!supportsSpread}
                    title={
                      supportsSpread
                        ? "Switch between Single Page and 2-Page Spread view"
                        : "Applies to 2-page chapters & Draw-by-Grid spreads"
                    }
                    className={`px-2.5 py-1 rounded border text-xs font-medium ${!supportsSpread
                        ? "border-gray-200 bg-gray-100 text-gray-400 cursor-not-allowed"
                        : spreadMode
                          ? "border-blue-300 bg-blue-50 text-blue-700"
                          : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
                      }`}
                  >
                    {spreadMode ? "2-Page Spread" : "Single Page"}
                  </button>
                );
              })()}
              <div className="flex items-center border border-gray-300 rounded bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.35, Number(((z === "fit" ? 0.6 : z) - 0.1).toFixed(2))))}
                  title="Zoom out"
                  className="px-1.5 py-1 hover:bg-gray-100 border-r border-gray-200"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom("fit")}
                  title="Fit page cleanly to window"
                  className={`px-2 py-1 text-[11px] font-semibold border-r border-gray-200 ${zoom === "fit" ? "bg-blue-50 text-blue-700" : "hover:bg-gray-100"
                    }`}
                >
                  {zoom === "fit" ? "Fit" : `${Math.round(zoom * 100)}%`}
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(1.5, Number(((z === "fit" ? 0.7 : z) + 0.1).toFixed(2))))}
                  title="Zoom in"
                  className="px-1.5 py-1 hover:bg-gray-100"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-hidden">
            {selectedPage ? (
              <PagePreview
                book={book}
                page={selectedPage}
                allPages={book.pages}
                showGuides={showGuides}
                spreadMode={spreadMode}
                showSolution={activityTab === "solution"}
                activityTab={activityTab}
                zoom={zoom}
              />
            ) : (
              <div className="text-sm text-gray-500 text-center mt-20">Add a page from the outline to preview it here.</div>
            )}
          </div>
        </section>

        {/* RIGHT PANE: INSPECTOR, TAKES & COMMENTS */}
        <aside className="bg-white border-l border-gray-200 flex flex-col overflow-hidden">
          {selectedPage && (
            <>
              <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold capitalize text-gray-700">
                  {selectedPage.status.replace(/_/g, " ")}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => updatePageStatus("needs_revision")}
                    title="Flag this page as needing revision"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold hover:bg-amber-100"
                  >
                    <Flag className="w-3 h-3" /> Revision
                  </button>
                  <button
                    onClick={() => updatePageStatus("approved")}
                    title="Mark this page approved"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-green-700 text-white text-xs font-semibold hover:bg-green-800"
                  >
                    <Check className="w-3 h-3" /> Approve
                  </button>
                </div>
              </div>

              <div className="flex border-b border-gray-200 bg-gray-50">
                {(
                  [
                    ["comments", `Comments (${selectedPage.comments.filter((c) => !c.resolved).length})`],
                    ["takes", `Image Takes (${selectedPage.takes.filter((t) => ctxSlots.some((sl) => sl.id === t.slot || (sl.id === "main" && t.slot === "cover"))).length})`],
                    ["content", "Edit & Layout"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => setInspectorTab(id)}
                    className={`flex-1 py-2.5 text-xs font-semibold border-b-2 transition ${inspectorTab === id
                        ? "border-blue-700 text-blue-700 bg-white"
                        : "border-transparent text-gray-500 hover:text-gray-800"
                      }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex-1 overflow-y-auto p-4">
                {inspectorTab === "comments" && (
                  <CommentPanel
                    target={{ pageId: selectedPage.id }}
                    comments={selectedPage.comments}
                    onChanged={load}
                  />
                )}

                {inspectorTab === "takes" && (() => {
                  const slotInfo = ctxSlots.find((s) => s.id === selectedSlot) || ctxSlots[0];
                  const slotTakes = slotInfo ? selectedPage.takes.filter((t) => t.slot === slotInfo.id || (slotInfo.id === "main" && t.slot === "cover")) : [];
                  const strayPanel = strayTakes.length > 0 && (
                    <div className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 space-y-1.5">
                      <strong className="block text-[11px] text-amber-900">
                        {strayTakes.length} image{strayTakes.length === 1 ? "" : "s"} on this page will not print
                      </strong>
                      <p className="text-[11px] text-amber-800">
                        They sit in slots this page type{selectedPage.section === "chapter" ? " and layout" : ""} does not print (left over from an earlier type or layout). Remove them, or change the page back.
                      </p>
                      {strayTakes.map((t) => (
                        <div key={t.id} className="flex items-center justify-between gap-2 text-[11px] text-amber-950">
                          <span className="truncate">
                            {IMAGE_SLOTS.find((s) => s.id === t.slot)?.label ?? t.slot} — {t.label || `Take #${t.takeNumber}`}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeTake(t.id)}
                            className="shrink-0 px-2 py-0.5 rounded border border-amber-400 bg-white hover:bg-amber-100"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  );
                  if (!slotInfo) {
                    return (
                      <div className="space-y-3">
                        <p className="text-xs text-gray-500">This page has no image slots.</p>
                        {strayPanel}
                      </div>
                    );
                  }
                  return (
                    <div className="space-y-3">
                      {strayPanel}
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1.5">
                          {subPage ? `${SUBPAGE_LABELS[subPage]} Image Slots` : "Page Image Slots"}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {ctxSlots.map((slot) => {
                            const count = selectedPage.takes.filter((t) => t.slot === slot.id).length;
                            const isCurrent = selectedSlot === slot.id;
                            return (
                              <button
                                key={slot.id}
                                type="button"
                                onClick={() => setSelectedSlot(slot.id)}
                                title={slot.hint}
                                className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition ${isCurrent
                                    ? "bg-blue-50 border-blue-400 text-blue-700"
                                    : "bg-white border-gray-200 text-gray-600 hover:bg-gray-50"
                                  }`}
                              >
                                {slot.label} {count > 0 ? `(${count})` : ""}
                              </button>
                            );
                          })}
                        </div>
                        <p className="text-[11px] text-gray-500 mt-1.5">{slotInfo.hint}</p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100">
                        <strong className="text-xs text-gray-800 truncate">{slotInfo.label}</strong>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setShowLibraryPicker(true)}
                            title="Pick an existing image from the Project or Shared Media Library"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-blue-300 bg-blue-50 text-blue-700 text-xs font-semibold hover:bg-blue-100"
                          >
                            <Images className="w-3 h-3" /> Pick from Library
                          </button>
                          <label
                            title="Upload a new image file from your computer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-300 bg-white text-xs font-medium cursor-pointer hover:bg-gray-50"
                          >
                            <Upload className="w-3 h-3" /> Upload
                            <input type="file" accept="image/*" onChange={uploadAndStageImage} className="hidden" />
                          </label>
                        </div>
                      </div>

                      {slotTakes.length === 0 && (
                        <div className="text-xs text-gray-500 bg-gray-50 border border-dashed border-gray-200 rounded-lg p-4 text-center">
                          No image staged in <strong>{slotInfo.label}</strong> yet. Upload one above or let Henry David stage a ComfyUI take via REST (`--slot {slotInfo.id}`).
                        </div>
                      )}

                      {slotTakes.map((t) => (
                        <div
                          key={t.id}
                          className={`rounded-xl border p-2.5 space-y-2 ${t.isActive ? "border-blue-500 bg-blue-50/40" : "border-gray-200 bg-white"
                            }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-gray-900">
                              {t.isActive ? "★ " : ""}
                              {t.label || `Take #${t.takeNumber}`} ({t.slot})
                            </span>
                            <div className="flex items-center gap-1">
                              {!t.isActive && (
                                <button
                                  onClick={() => setActiveTake(t.id)}
                                  title="Set this candidate as the active page image"
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-gray-300 bg-white text-[11px] font-medium hover:bg-gray-50"
                                >
                                  <Star className="w-3 h-3" /> Set Active
                                </button>
                              )}
                              <button
                                onClick={() =>
                                  setEditingAsset({
                                    id: t.asset.id,
                                    name: t.asset.name,
                                    fileUrl: t.asset.fileUrl,
                                    slot: t.slot,
                                  })
                                }
                                title="Open non-destructive Image Editor"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-gray-300 bg-white text-[11px] font-medium hover:bg-gray-50"
                              >
                                <Scissors className="w-3 h-3" /> Edit
                              </button>
                              <button
                                onClick={() => removeTake(t.id)}
                                title="Remove this image from the page (the file stays in the Media Library)"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-gray-300 bg-white text-[11px] font-medium text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                          <div className="h-28 bg-white border border-gray-200 rounded-lg flex items-center justify-center p-1.5">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={t.asset.fileUrl} alt={t.asset.name} className="max-h-full max-w-full object-contain" />
                          </div>
                          <div className="text-[11px] font-mono text-gray-600 bg-gray-100/80 rounded p-2 space-y-0.5">
                            <div>
                              Source: {t.asset.generatorModel || t.asset.sourceType || "uploaded"}
                              {t.asset.seed ? ` • Seed: ${t.asset.seed}` : ""}
                            </div>
                            {t.createdBy && (
                              <div>
                                Staged by: {t.createdBy} (via {(t.createdVia || "ui").toUpperCase()})
                              </div>
                            )}
                            {t.asset.prompt && <div className="truncate" title={t.asset.prompt}>Prompt: {t.asset.prompt}</div>}
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}

                  { inspectorTab === "content" && selectedPage.pageType === "cover" && (
                    <form onSubmit={savePageChanges} className="space-y-3.5 text-xs">
                      <div className="p-2.5 rounded-lg bg-blue-50/70 border border-blue-200 text-[11px] text-blue-900">
                        Cover text is synced directly with your <strong>Book Metadata</strong> (also editable in Book Settings).
                      </div>
                      {renderTypeSelect()}
                      <div>
                        <label className="block font-bold uppercase tracking-wider text-gray-500 text-[10px] mb-1">
                          Book Title (Cover)
                        </label>
                        <input
                          value={coverTitle}
                          onChange={(e) => setCoverTitle(e.target.value)}
                          className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block font-bold uppercase tracking-wider text-gray-500 text-[10px] mb-1">
                          Subtitle
                        </label>
                        <input
                          value={coverSubTitle}
                          onChange={(e) => setCoverSubTitle(e.target.value)}
                          placeholder="Optional subtitle"
                          className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-xs"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block font-bold uppercase tracking-wider text-gray-500 text-[10px] mb-1">
                            Byline Label
                          </label>
                          <input
                            value={coverBylineLabel}
                            onChange={(e) => setCoverBylineLabel(e.target.value)}
                            placeholder="e.g. Written by"
                            className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block font-bold uppercase tracking-wider text-gray-500 text-[10px] mb-1">
                            Author / Bylines
                          </label>
                          <input
                            value={coverBylines}
                            onChange={(e) => setCoverBylines(e.target.value)}
                            placeholder="e.g. Henry David"
                            className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block font-bold uppercase tracking-wider text-gray-500 text-[10px] mb-1">
                            Publisher
                          </label>
                          <input
                            value={coverPublisher}
                            onChange={(e) => setCoverPublisher(e.target.value)}
                            className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block font-bold uppercase tracking-wider text-gray-500 text-[10px] mb-1">
                            Copyright
                          </label>
                          <input
                            value={coverCopyright}
                            onChange={(e) => setCoverCopyright(e.target.value)}
                            className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      </div>
                      <div className="space-y-2 rounded-lg border border-gray-200 bg-gray-50 p-3">
                        <p className="text-[11px] font-semibold text-gray-700">KDP Full-Wrap Cover (back + spine + front)</p>
                        {COVER_TEXT_KEYS.map((k) => renderTextField(k, "gray"))}
                        <p className="text-[10px] text-gray-500">The back cover picture is the <strong>Back Cover Art</strong> slot under Image Takes.</p>
                        <a href={`/api/books/${book.id}/cover?guides=1`} target="_blank" className="inline-block text-[11px] font-semibold text-blue-700 hover:underline">
                          Open KDP Cover →
                        </a>
                      </div>
                      <label className="flex items-center gap-2 font-medium text-gray-700 pt-1">
                        <input type="checkbox" checked={editShowChibis} onChange={(e) => setEditShowChibis(e.target.checked)} />
                        Show empty accent placeholders in preview (accent art prints whenever an image is in the Left/Right Accent slot)
                      </label>
                      {renderFontSizes()}
                      <div className="flex items-center justify-end pt-2 border-t border-gray-100">
                        <button
                          type="submit"
                          disabled={savingPage}
                          className="px-4 py-1.5 rounded-lg bg-blue-700 text-white font-semibold hover:bg-blue-800 disabled:opacity-50"
                        >
                          {savingPage ? "Saving..." : "Save Cover Changes"}
                        </button>
                      </div>
                    </form>
                  )}

                {inspectorTab === "content" && subPage && (
                  <form onSubmit={savePageChanges} className="space-y-3.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-blue-700">{SUBPAGE_LABELS[subPage]}</div>
                        <div className="text-[11px] text-gray-500">part of &ldquo;{selectedPage.title}&rdquo;</div>
                      </div>
                      <button type="button" onClick={backToParent} className="text-[11px] text-blue-700 underline shrink-0">
                        &larr; Back to the page
                      </button>
                    </div>
                    {subPage === "instruction" && (
                      <>
                        {renderTextField("instructionTitle", "gray")}
                        {renderTextField("instructionText", "gray")}
                        {renderTextField("instructionQuote", "gray")}
                      </>
                    )}
                    {subPage === "solution" && (
                      <>
                        {renderTextField("solutionTitle", "gray")}
                        {renderTextField("solutionText", "gray")}
                      </>
                    )}
                    {subPage === "award" && (
                      <>
                        {renderTextField("awardTitle", "gray")}
                        {renderTextField("awardText", "gray")}
                        {renderTextField("awardLine", "gray")}
                      </>
                    )}
                    {subPage === "grid_draw" && (
                      <>
                        {renderTextField("yourTurnTitle", "gray")}
                        {renderTextField("yourTurnText", "gray")}
                      </>
                    )}
                    {renderFontSizes()}
                    <p className="text-[11px] text-gray-500">
                      This page has its own images: open the <strong>Image Takes</strong> tab to add them.
                    </p>
                    <div className="flex items-center justify-between pt-2 border-t border-gray-100">
                      {subPage !== "grid_draw" ? (
                        <button
                          type="button"
                          onClick={() => removeSubPage(subPage)}
                          className="text-[11px] text-red-600 hover:underline"
                        >
                          Remove this page from the book
                        </button>
                      ) : (
                        <span />
                      )}
                      <button
                        type="submit"
                        disabled={savingPage}
                        className="px-4 py-1.5 rounded-lg bg-blue-700 text-white font-semibold hover:bg-blue-800 disabled:opacity-50"
                      >
                        {savingPage ? "Saving..." : "Save"}
                      </button>
                    </div>
                  </form>
                )}

                {inspectorTab === "content" && !subPage && selectedPage.pageType !== "cover" && (
                  <form onSubmit={savePageChanges} className="space-y-3.5 text-xs">
                    {renderTypeSelect()}
                    <div>
                      <label className="block font-bold uppercase tracking-wider text-gray-500 text-[10px] mb-1">
                        {sup?.titleLabel ?? "Page Title"}
                      </label>
                      <input
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                      />
                    </div>

                    {sup?.subtitle && (
                    <div>
                      <label className="block font-bold uppercase tracking-wider text-gray-500 text-[10px] mb-1">
                        Subtitle
                      </label>
                      <input
                        value={editSubTitle}
                        onChange={(e) => setEditSubTitle(e.target.value)}
                        className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-xs"
                      />
                    </div>
                    )}

                    {selectedPage.section === "chapter" && (
                      <div>
                        <label className="block font-bold uppercase tracking-wider text-gray-500 text-[10px] mb-1">
                          Layout Mode
                        </label>
                        <select
                          value={editLayout}
                          onChange={(e) => setEditLayout(e.target.value)}
                          className="w-full rounded-lg border border-gray-300 px-2.5 py-2 text-xs"
                        >
                          {PAGE_LAYOUTS.map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {selectedPage.pageType === "epigraph" ? (
                      <>
                        <div>
                          <label className="block font-bold uppercase tracking-wider text-gray-500 text-[10px] mb-1">
                            Epigraph Quote
                          </label>
                          <textarea
                            value={editQuote}
                            onChange={(e) => setEditQuote(e.target.value)}
                            rows={4}
                            placeholder="The quotation to display on this page"
                            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block font-bold uppercase tracking-wider text-gray-500 text-[10px] mb-1">
                            Quote Attribution (who said it)
                          </label>
                          <input
                            value={editAttribution}
                            onChange={(e) => setEditAttribution(e.target.value)}
                            placeholder="e.g. — Mark Twain  (blank = no attribution line)"
                            className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block font-bold uppercase tracking-wider text-gray-500 text-[10px] mb-1">
                            Dedication
                          </label>
                          <textarea
                            value={editDedication}
                            onChange={(e) => setEditDedication(e.target.value)}
                            rows={2}
                            placeholder="e.g. For Grandma, who taught me to color outside the lines"
                            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
                          />
                        </div>
                      </>
                    ) : (
                      <>
                        {sup?.body && (
                        <div>
                          <label className="block font-bold uppercase tracking-wider text-gray-500 text-[10px] mb-1">
                            {sup.bodyLabel}
                          </label>
                          <textarea
                            value={editBody}
                            onChange={(e) => setEditBody(e.target.value)}
                            rows={Math.min(16, Math.max(5, editBody.split("\n").length + 1))}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
                          />
                          <p className="mt-1 text-[10px] text-gray-500">{sup.bodyHint}</p>
                        </div>
                        )}

                        {hasExtra("signOff") && renderTextField("signOff", "gray")}
                        {hasExtra("glossary") && (
                          <>
                            {renderTextField("glossaryTitle", "gray")}
                            {renderListField("glossary", "Glossary Entries")}
                          </>
                        )}
                        {hasExtra("facts") && renderListField("facts", "Facts")}
                        {hasExtra("closing") && (
                          <>
                            {renderTextField("closingHeading", "gray")}
                            {renderTextField("closingBody", "gray")}
                          </>
                        )}
                        {hasExtra("books") && (
                          <>
                            {renderListField("books", "Other Books")}
                            {renderTextField("websiteNote", "gray")}
                          </>
                        )}
                        {hasExtra("quiz") && renderListField("quiz", "Quiz Questions", 10)}
                        {listProblems.length > 0 && (
                          <ul className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded p-2 list-disc pl-5">
                            {listProblems.map((p) => <li key={p}>{p}</li>)}
                          </ul>
                        )}

                        {sup?.quote && (
                        <div>
                          <label className="block font-bold uppercase tracking-wider text-gray-500 text-[10px] mb-1">
                            {selectedPage.pageType === "wish_you_were_here" ? "Quote (bottom right of the scene)" : "Character Quote"}
                          </label>
                          <textarea
                            value={editQuote}
                            onChange={(e) => setEditQuote(e.target.value)}
                            rows={2}
                            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
                          />
                        </div>
                        )}
                      </>
                    )}

                    {(sup?.quoteToggle || sup?.accentPlaceholders || sup?.includeInToc) && (
                    <div className="space-y-1.5">
                      {sup?.quoteToggle && (
                      <label className="flex items-center gap-2 font-medium text-gray-700">
                        <input type="checkbox" checked={editShowQuote} onChange={(e) => setEditShowQuote(e.target.checked)} />
                        {sup.slots.some((sl) => sl.id === "character") ? "Show Character Quote Box (+ Quote Character Slot)" : "Show Quote Box"}
                      </label>
                      )}
                      {sup?.accentPlaceholders && (
                      <label className="flex items-center gap-2 font-medium text-gray-700">
                        <input type="checkbox" checked={editShowChibis} onChange={(e) => setEditShowChibis(e.target.checked)} />
                        Show empty accent placeholders in preview (accent art prints whenever an image is in the Left/Right Accent slot)
                      </label>
                      )}
                      {sup?.includeInToc && (
                      <label className="flex items-center gap-2 font-medium text-gray-700">
                        <input type="checkbox" checked={editIncludeToc} onChange={(e) => setEditIncludeToc(e.target.checked)} />
                        Include in Table of Contents
                      </label>
                      )}
                    </div>
                    )}

                    {renderFontSizes()}

                    {selectedPage.section === "activity" && (
                      <div className="p-3 rounded-lg bg-blue-50/70 border border-blue-200 space-y-2.5">
                        <strong className="text-blue-900 block">Pages this activity prints</strong>
                        <p className="text-[11px] text-blue-800">
                          Each checked page appears in the outline under this activity. Click it there to preview it, edit its text, and give it its own images.
                        </p>
                        {(sup?.subPages ?? [])
                          .filter((v): v is SubPageView => v !== "grid_draw")
                          .map((v) => (
                            <label key={v} className="flex items-center gap-2 font-medium text-blue-950">
                              <input
                                type="checkbox"
                                checked={subPageEnabled(pageData, selectedPage.pageType, v)}
                                onChange={(e) =>
                                  e.target.checked ? addSubPage(selectedPage, v) : setDataFlag(selectedPage, { [SUB_FLAG[v]]: false })
                                }
                              />
                              {SUBPAGE_LABELS[v]}
                            </label>
                          ))}
                        {isPuzzle5 && (
                          <div className="pt-1.5 border-t border-blue-200/70">
                            <label className="block text-[11px] font-semibold text-blue-900 mb-1">
                              Book-Wide Solution Placement
                            </label>
                            <select
                              value={parseBookFonts(book.fontsJson).solutionPlacement || "after_each"}
                              onChange={async (e) => {
                                const nextPlacement = e.target.value as
                                  | "after_each"
                                  | "grouped_by_suite"
                                  | "grouped_at_back"
                                  | "hidden";
                                const nextFonts = { ...parseBookFonts(book.fontsJson), solutionPlacement: nextPlacement };
                                await fetch(`/api/books/${book.id}`, {
                                  method: "PATCH",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ fonts: nextFonts }),
                                });
                                await load();
                              }}
                              className="w-full rounded border border-blue-200 bg-white px-2 py-1.5 text-xs text-gray-800"
                            >
                              <option value="after_each">Right After Each Puzzle</option>
                              <option value="grouped_by_suite">Grouped After Each Activity Suite</option>
                              <option value="grouped_at_back">Grouped Together at Back of Book</option>
                              <option value="hidden">Hide All Solutions from Print</option>
                            </select>
                          </div>
                        )}
                        {hasExtra("drawByGrid") && (
                          <div className="pt-1.5 border-t border-blue-200/70">{renderNumField("gridSize", "Grid Squares per Side (3–12)", "6")}</div>
                        )}
                        {hasExtra("dotsAndBoxes") && (
                          <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-blue-200/70">
                            {renderNumField("rows", "Rows of Dots (2–20)", "7")}
                            {renderNumField("cols", "Columns of Dots (2–20)", "7")}
                          </div>
                        )}
                        {selectedPage.pageType === "notebook" && (
                          <div>
                            <label className="block text-[11px] text-blue-900 mb-1">Line Colour</label>
                            <input
                              value={editLineColor}
                              onChange={(e) => setEditLineColor(e.target.value)}
                              placeholder={`${NOTEBOOK_LINE_DEFAULT} (blank = dark grey, prints clearly in B&W)`}
                              className="w-full rounded border border-blue-200 bg-white px-2 py-1.5 text-xs mb-2"
                            />
                            <label className="block text-[11px] text-blue-900 mb-1">Notebook Paper Style</label>
                            <select
                              value={editNotebookStyle}
                              onChange={(e) => setEditNotebookStyle(e.target.value)}
                              className="w-full rounded border border-blue-200 bg-white px-2 py-1.5 text-xs"
                            >
                              <option value="lined">Lined Journal Paper</option>
                              <option value="graph">Graph / Grid Paper</option>
                              <option value="blank">Blank Sketch Page</option>
                            </select>
                          </div>
                        )}
                        {selectedPage.pageType === "crossword" && (
                          <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-blue-200/70">
                            {renderTextField("acrossLabel")}
                            {renderTextField("downLabel")}
                          </div>
                        )}
                      </div>
                    )}

                    {["crossword", "word_search", "word_scramble", "maze"].includes(selectedPage.pageType) && (
                      <div className="p-3 rounded-lg bg-purple-50 border border-purple-200 space-y-2">
                        <strong className="text-purple-900 block">Deterministic Puzzle Generator</strong>
                        {selectedPage.pageType === "maze" ? (
                          <div className="space-y-1.5">
                            <label className="block text-[11px] text-purple-800">Width ({mazeW} squares)</label>
                            <input type="range" min={6} max={25} value={mazeW} onChange={(e) => setMazeW(Number(e.target.value))} className="w-full" />
                            <label className="block text-[11px] text-purple-800">Height ({mazeH} squares)</label>
                            <input type="range" min={6} max={25} value={mazeH} onChange={(e) => setMazeH(Number(e.target.value))} className="w-full" />
                          </div>
                        ) : (
                          <textarea
                            value={puzzleInput}
                            onChange={(e) => setPuzzleInput(e.target.value)}
                            rows={4}
                            placeholder={
                              selectedPage.pageType === "crossword"
                                ? "WORD | Clue text (one per line)"
                                : "One word per line"
                            }
                            className="w-full rounded border border-purple-200 bg-white px-2.5 py-1.5 text-xs font-mono"
                          />
                        )}
                        {selectedPage.pageType === "word_search" && renderNumField("gridSize", "Grid Size (letters per side, min 10; used when you rebuild)", "12")}
                        {selectedPage.pageType === "word_scramble" && renderNumField("wordCount", "Most Words to Use (used when you rebuild)", "15")}
                        <button
                          type="button"
                          onClick={generatePuzzle}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-700 text-white font-semibold hover:bg-purple-800"
                        >
                          <Wand2 className="w-3.5 h-3.5" /> Generate / Rebuild Puzzle
                        </button>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-2 border-t border-gray-100">
                      <button
                        type="button"
                        onClick={() => deletePage(selectedPage.id)}
                        title="Delete this page"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowHistory(true)}
                        title="See this page's earlier versions and undo changes"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50"
                      >
                        <History className="w-3.5 h-3.5" /> History
                      </button>
                      <button
                        type="submit"
                        disabled={savingPage}
                        className="px-4 py-1.5 rounded-lg bg-blue-700 text-white font-semibold hover:bg-blue-800 disabled:opacity-50"
                      >
                        {savingPage ? "Saving..." : "Save Changes"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </>
          )}
        </aside>
      </div>

      {/* BOOK COMMENTS DRAWER */}
      {showBookComments && (
        <div className="fixed inset-y-0 right-0 z-40 w-96 bg-white border-l border-gray-200 shadow-2xl flex flex-col">
          <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
            <strong className="text-sm text-gray-900">Whole-Book Comments</strong>
            <button onClick={() => setShowBookComments(false)} className="text-xs text-gray-500 hover:text-gray-900">
              Close
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-4">
            <CommentPanel
              target={{ bookId: book.id }}
              comments={book.comments}
              onChanged={load}
              placeholder="Leave a note about the whole book's pacing, style, or layout..."
            />
          </div>
        </div>
      )}

      {/* ADD PAGE MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form onSubmit={addPage} className="bg-white rounded-xl border border-gray-200 shadow-xl max-w-md w-full p-5 space-y-3.5">
            <h2 className="font-bold text-gray-900">Add Page / Section</h2>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Section</label>
              <select
                value={newSection}
                onChange={(e) => {
                  const s = e.target.value;
                  setNewSection(s);
                  setNewPageType(PAGE_TYPES_BY_SECTION[s]?.[0]?.id || "chapter");
                }}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
              >
                {PAGE_SECTIONS.map((s) => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Page Type</label>
              <select
                value={newPageType}
                onChange={(e) => setNewPageType(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
              >
                {(PAGE_TYPES_BY_SECTION[newSection] || []).map((t) => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Title</label>
              <input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                required
                placeholder="e.g., Washington or Pacific NW Crossword"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddModal(false)} className="px-3.5 py-2 rounded-lg border border-gray-300 text-xs font-medium">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold">Add Page</button>
            </div>
          </form>
        </div>
      )}

      {/* PAGE HISTORY / TRASH */}
      {showHistory && book && (
        <HistoryPanel
          bookId={book.id}
          pageFilter={selectedPage ? { id: selectedPage.id, title: selectedPage.title } : null}
          version={historyTick}
          onClose={() => setShowHistory(false)}
          onRestored={(pageId) => {
            if (pageId) setSelectedPageId(pageId);
            load();
          }}
        />
      )}

      {/* UNDO DELETE TOAST */}
      {undoToast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-2.5 rounded-xl bg-gray-900 text-white text-sm shadow-xl">
          <span>
            Deleted “{undoToast.title}”
          </span>
          <button onClick={undoDelete} className="font-semibold text-amber-300 hover:text-amber-200 underline">
            Undo
          </button>
          <button onClick={() => setUndoToast(null)} className="text-gray-400 hover:text-white" title="Dismiss">
            ✕
          </button>
        </div>
      )}

      {/* MEDIA LIBRARY PICKER MODAL */}
      {showLibraryPicker && book && selectedPage && (
        <MediaPickerModal
          projectId={book.projectId}
          slotLabel={IMAGE_SLOTS.find((s) => s.id === selectedSlot)?.label || selectedSlot}
          onPick={stageLibraryAsset}
          onClose={() => setShowLibraryPicker(false)}
        />
      )}

      {/* NON-DESTRUCTIVE IMAGE EDITOR MODAL */}
      {editingAsset && selectedPage && (
        <ImageEditorModal
          asset={editingAsset}
          pageId={selectedPage.id}
          slot={editingAsset.slot}
          onClose={() => setEditingAsset(null)}
          onSaved={load}
        />
      )}
    </div>
  );
}

