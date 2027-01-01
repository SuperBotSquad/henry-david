"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Save, Upload } from "lucide-react";
import { TopBar } from "@/components/TopBar";
import { BOOK_SIZES, fontFaceCss, fontFamilyFromFileName, GOOGLE_FONTS, PAGE_LAYOUTS, parseBookFonts, type BookFontsConfig, type FontStyleConfig } from "@/lib/constants";

interface BookSettingsRecord {
  id: string;
  projectId: string;
  project: { id: string; title: string };
  title: string;
  subTitle: string | null;
  theme: string | null;
  bookSize: string;
  bylineLabel: string;
  bylines: string | null;
  publisher: string | null;
  copyright: string | null;
  insideGutterIn: number;
  outsideMarginIn: number;
  topMarginIn: number;
  bottomMarginIn: number;
  alternatingGutters: boolean;
  showPageNumbers: boolean;
  includeToc: boolean;
  defaultLayout: string;
  fontsJson: string | null;
}

interface FontAssetRecord {
  id: string;
  name: string;
  projectId: string | null;
}

export default function BookSettingsPage({ params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = use(params);
  const [book, setBook] = useState<BookSettingsRecord | null>(null);
  const [fonts, setFonts] = useState<BookFontsConfig | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [fontAssets, setFontAssets] = useState<FontAssetRecord[]>([]);
  const [fontUploadNote, setFontUploadNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/books/${bookId}`);
    if (res.ok) {
      const data = await res.json();
      setBook(data.book);
      setFonts(parseBookFonts(data.book.fontsJson));
      // uploaded fonts available to this book: its project's fonts + shared fonts
      const fr = await fetch(`/api/media?mediaType=font&scope=project_and_shared&projectId=${data.book.projectId}`);
      if (fr.ok) setFontAssets((await fr.json()).assets);
    }
  }, [bookId]);

  async function uploadFont(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !book) return;
    if (!/\.(ttf|otf|woff2?)$/i.test(file.name)) {
      setFontUploadNote("Choose a .ttf, .otf, .woff or .woff2 font file.");
      return;
    }
    const fd = new FormData();
    fd.append("file", file);
    fd.append("mediaType", "font");
    fd.append("projectId", book.projectId);
    fd.append("sourceType", "uploaded");
    const res = await fetch("/api/media", { method: "POST", headers: { "X-Client-Source": "ui" }, body: fd });
    if (res.ok) {
      const { asset } = await res.json();
      setFontAssets((prev) => [asset, ...prev]);
      setFontUploadNote(`Uploaded "${fontFamilyFromFileName(asset.name)}". Pick it in any font list below, then Save Settings.`);
    } else {
      setFontUploadNote("Font upload failed.");
    }
  }

  /** Font list value: a Google family name, or "local:<assetId>" for an uploaded font. */
  function fontValue(cfg: FontStyleConfig): string {
    return cfg.source === "local" && cfg.assetId ? `local:${cfg.assetId}` : cfg.family;
  }

  function applyFontValue(cfg: FontStyleConfig, value: string): FontStyleConfig {
    if (value.startsWith("local:")) {
      const asset = fontAssets.find((a) => a.id === value.slice(6));
      return { ...cfg, source: "local", assetId: value.slice(6), family: asset ? fontFamilyFromFileName(asset.name) : cfg.family };
    }
    return { ...cfg, source: "google", assetId: undefined, family: value };
  }

  useEffect(() => {
    load();
  }, [load]);

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!book || !fonts) return;
    const res = await fetch(`/api/books/${book.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "X-Client-Source": "ui" },
      body: JSON.stringify({
        title: book.title,
        subTitle: book.subTitle,
        theme: book.theme,
        bookSize: book.bookSize,
        bylineLabel: book.bylineLabel,
        bylines: book.bylines,
        publisher: book.publisher,
        copyright: book.copyright,
        insideGutterIn: Number(book.insideGutterIn),
        outsideMarginIn: Number(book.outsideMarginIn),
        topMarginIn: Number(book.topMarginIn),
        bottomMarginIn: Number(book.bottomMarginIn),
        alternatingGutters: book.alternatingGutters,
        showPageNumbers: book.showPageNumbers,
        includeToc: book.includeToc,
        defaultLayout: book.defaultLayout,
        fonts,
      }),
    });
    if (res.ok) {
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    }
  }

  if (!book || !fonts) {
    return (
      <div className="min-h-screen flex flex-col">
        <TopBar breadcrumbs={[{ label: "Loading Settings..." }]} />
        <div className="p-8 text-sm text-gray-500">Loading settings...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <TopBar
        breadcrumbs={[
          { label: "Projects", href: "/" },
          { label: book.project.title, href: `/projects/${book.projectId}` },
          { label: book.title, href: `/books/${book.id}` },
          { label: "Settings" },
        ]}
        actions={
          <Link
            href={`/books/${book.id}`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Studio
          </Link>
        }
      />

      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-8">
        <form onSubmit={saveSettings} className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Book &amp; Studio Settings</h1>
              <p className="text-sm text-gray-500">
                Configure metadata, all 7 KDP print sizes, alternating gutters, typography, and backups.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {savedNotice && <span className="text-xs font-semibold text-green-700">✓ Saved!</span>}
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800"
              >
                <Save className="w-3.5 h-3.5" /> Save Settings
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-3">
              <h2 className="font-bold text-sm text-gray-900">Book Metadata</h2>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Main Title</label>
                <input
                  value={book.title}
                  onChange={(e) => setBook({ ...book, title: e.target.value })}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Subtitle</label>
                <input
                  value={book.subTitle || ""}
                  onChange={(e) => setBook({ ...book, subTitle: e.target.value })}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Byline Label</label>
                  <input
                    value={book.bylineLabel}
                    onChange={(e) => setBook({ ...book, bylineLabel: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Author / Character (multi-line supported)</label>
                  <textarea
                    rows={2}
                    value={book.bylines || ""}
                    onChange={(e) => setBook({ ...book, bylines: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Publisher</label>
                  <input
                    value={book.publisher || ""}
                    onChange={(e) => setBook({ ...book, publisher: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Copyright</label>
                  <input
                    value={book.copyright || ""}
                    onChange={(e) => setBook({ ...book, copyright: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-3">
              <h2 className="font-bold text-sm text-gray-900">KDP Trim Size &amp; Margins</h2>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Trim Size</label>
                <select
                  value={book.bookSize}
                  onChange={(e) => setBook({ ...book, bookSize: e.target.value })}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
                >
                  {BOOK_SIZES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label} — {s.description}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Inside Gutter (in)</label>
                  <input
                    type="number"
                    step="0.05"
                    value={book.insideGutterIn}
                    onChange={(e) => setBook({ ...book, insideGutterIn: Number(e.target.value) })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">Outside Margin (in)</label>
                  <input
                    type="number"
                    step="0.05"
                    value={book.outsideMarginIn}
                    onChange={(e) => setBook({ ...book, outsideMarginIn: Number(e.target.value) })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Default Chapter Layout</label>
                <select
                  value={book.defaultLayout}
                  onChange={(e) => setBook({ ...book, defaultLayout: e.target.value })}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
                >
                  {PAGE_LAYOUTS.map((l) => (
                    <option key={l.id} value={l.id}>{l.label}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5 pt-1 text-xs">
                <label className="flex items-center gap-2 font-medium text-gray-700">
                  <input type="checkbox" checked={book.alternatingGutters} onChange={(e) => setBook({ ...book, alternatingGutters: e.target.checked })} />
                  Alternating Odd / Even KDP Gutters
                </label>
                <label className="flex items-center gap-2 font-medium text-gray-700">
                  <input type="checkbox" checked={book.includeToc} onChange={(e) => setBook({ ...book, includeToc: e.target.checked })} />
                  Include Auto-Numbered Table of Contents
                </label>
                <label className="flex items-center gap-2 font-medium text-gray-700">
                  <input type="checkbox" checked={book.showPageNumbers} onChange={(e) => setBook({ ...book, showPageNumbers: e.target.checked })} />
                  Show Page Numbers on Print Sheets
                </label>
              </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-3.5">
              <h2 className="font-bold text-sm text-gray-900">Typography, Sizes &amp; Coloring Outlines</h2>
              <p className="text-xs text-gray-500">
                Adjust font family, size (pt), and hollow coloring-book outlines — updates both the live Studio preview and Print-Ready HTML.
                Use a Google Font, or upload your own font file and pick it from <em>Your uploaded fonts</em>.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" /> Upload Custom Font
                  <input type="file" accept=".ttf,.otf,.woff,.woff2" className="hidden" onChange={uploadFont} />
                </label>
                {fontUploadNote && <span className="text-[11px] text-gray-600">{fontUploadNote}</span>}
              </div>
              {/* load uploaded fonts so the samples in the lists below render in their own face */}
              {fontAssets.length > 0 && (
                <style>{fontFaceCss(fontAssets.map((a) => ({ assetId: a.id, family: fontFamilyFromFileName(a.name) })))}</style>
              )}
              <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                {(
                  [
                    ["coverTitle", "Cover Title", true],
                    ["coverSubTitle", "Cover Subtitle", false],
                    ["coverBylines", "Cover Bylines", false],
                    ["frontMatterTitle", "Front Matter Titles", true],
                    ["heading", "Chapter Text Page Title", true],
                    ["chapterImageTitle", "Chapter Illustration / Coloring Title", true],
                    ["backMatterTitle", "Back Matter Titles", true],
                    ["activityTitle", "Activity & Puzzle Titles", true],
                    ["body", "Body Copy", false],
                    ["quote", "Character Quotes", false],
                    ["tocTitle", "Table of Contents Title", false],
                    ["tocEntry", "Table of Contents Entries", false],
                    ["footer", "Running Page Footer", false],
                  ] as const
                ).map(([key, label, allowOutline]) => (
                  <div key={key} className="p-2.5 rounded-lg bg-gray-50 border border-gray-100 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-gray-800">{label}</span>
                      <span className="text-[11px] text-gray-500">{fonts[key].sizePt}pt</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <select
                        value={fontValue(fonts[key])}
                        onChange={(e) =>
                          setFonts({
                            ...fonts,
                            [key]: applyFontValue(fonts[key], e.target.value),
                          })
                        }
                        className="col-span-2 rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-xs"
                      >
                        {fontAssets.length > 0 && (
                          <optgroup label="Your uploaded fonts">
                            {fontAssets.map((a) => (
                              <option key={a.id} value={`local:${a.id}`} style={{ fontFamily: `"${fontFamilyFromFileName(a.name)}"` }}>
                                {fontFamilyFromFileName(a.name)}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        <optgroup label="Google Fonts">
                          {GOOGLE_FONTS.map((f) => (
                            <option key={f} value={f}>{f}</option>
                          ))}
                          {fonts[key].source !== "local" && !GOOGLE_FONTS.includes(fonts[key].family) && (
                            <option value={fonts[key].family}>{fonts[key].family}</option>
                          )}
                        </optgroup>
                      </select>
                      <input
                        type="number"
                        min={7}
                        max={120}
                        step={0.5}
                        value={fonts[key].sizePt}
                        title="Font size in points"
                        onChange={(e) =>
                          setFonts({
                            ...fonts,
                            [key]: { ...fonts[key], sizePt: Number(e.target.value) },
                          })
                        }
                        className="rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-xs"
                      />
                    </div>
                    {allowOutline && (
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-gray-700 pt-0.5">
                        <label className="flex items-center gap-1.5">
                          <span>Stroke (px):</span>
                          <input
                            type="number"
                            min={0}
                            max={4}
                            step={0.5}
                            value={fonts[key].strokeWidthPx ?? 0}
                            onChange={(e) =>
                              setFonts({
                                ...fonts,
                                [key]: { ...fonts[key], strokeWidthPx: Number(e.target.value) },
                              })
                            }
                            className="w-14 rounded border border-gray-300 bg-white px-1.5 py-0.5 text-xs"
                          />
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(fonts[key].hollowFill)}
                            onChange={(e) =>
                              setFonts({
                                ...fonts,
                                [key]: {
                                  ...fonts[key],
                                  hollowFill: e.target.checked,
                                  strokeWidthPx: e.target.checked ? Math.max(1.5, fonts[key].strokeWidthPx ?? 0) : fonts[key].strokeWidthPx,
                                },
                              })
                            }
                          />
                          Hollow Outline Fill
                        </label>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm space-y-4">
              <div>
                <h2 className="font-bold text-sm text-gray-900 mb-2">Book Page Style &amp; Print Rules</h2>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">
                      Quote &amp; Character Art Style
                    </label>
                    <select
                      value={fonts.quoteStyle || "boxed"}
                      onChange={(e) =>
                        setFonts({
                          ...fonts,
                          quoteStyle: e.target.value as "borderless" | "boxed",
                        })
                      }
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
                    >
                      <option value="borderless">Borderless Quote + Character Image Centered Below</option>
                      <option value="boxed">Boxed Quote Callout + Character Image Beside</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-gray-600 mb-1">
                        Body Text Alignment
                      </label>
                      <select
                        value={fonts.bodyAlignment || "left"}
                        onChange={(e) =>
                          setFonts({
                            ...fonts,
                            bodyAlignment: e.target.value as "left" | "center",
                          })
                        }
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
                      >
                        <option value="left">Left Aligned</option>
                        <option value="center">Centered</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-600 mb-1">
                        TOC Leader Lines
                      </label>
                      <select
                        value={fonts.tocLeaderStyle || "dotted"}
                        onChange={(e) =>
                          setFonts({
                            ...fonts,
                            tocLeaderStyle: e.target.value as "dashed" | "dotted" | "none",
                          })
                        }
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
                      >
                        <option value="dashed">Dashed Lines</option>
                        <option value="dotted">Dotted Lines</option>
                        <option value="none">Clean (No Leaders)</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">
                      Puzzle Solution Pages Placement (in Printed Book)
                    </label>
                    <select
                      value={fonts.solutionPlacement || "after_each"}
                      onChange={(e) =>
                        setFonts({
                          ...fonts,
                          solutionPlacement: e.target.value as "after_each" | "grouped_by_suite" | "grouped_at_back" | "hidden",
                        })
                      }
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
                    >
                      <option value="after_each">Right After Each Puzzle (Standard)</option>
                      <option value="grouped_by_suite">Grouped After Each Activity Suite (e.g. All Crosswords → All Crossword Solutions)</option>
                      <option value="grouped_at_back">Grouped Together in Solutions Section at Back</option>
                      <option value="hidden">Hide All Solution Pages from Print</option>
                    </select>
                  </div>
                  <div className="space-y-1.5 pt-1 text-xs">
                    <label className="flex items-center gap-2 font-medium text-gray-700">
                      <input
                        type="checkbox"
                        checked={fonts.showTitleDivider !== false}
                        onChange={(e) => setFonts({ ...fonts, showTitleDivider: e.target.checked })}
                      />
                      Show Horizontal Divider Line Under Page Titles
                    </label>
                    <label className="flex items-center gap-2 font-medium text-gray-700">
                      <input
                        type="checkbox"
                        checked={Boolean(fonts.runningFooterEnabled)}
                        onChange={(e) => setFonts({ ...fonts, runningFooterEnabled: e.target.checked })}
                      />
                      Show Running Footer with Hairline Rule on Print Pages
                    </label>
                  </div>
                  {fonts.runningFooterEnabled && (
                    <div>
                      <label className="block text-xs font-semibold text-gray-600 mb-1">
                        Running Footer Text (defaults to Book Title + Subtitle)
                      </label>
                      <input
                        value={fonts.runningFooterText || ""}
                        onChange={(e) => setFonts({ ...fonts, runningFooterText: e.target.value })}
                        placeholder={`${book.title} ${book.subTitle || ""}`.trim()}
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-gray-100 space-y-2.5">
                <h2 className="font-bold text-sm text-gray-900">Backups &amp; Local API</h2>
                <p className="text-xs text-gray-500">
                  Export a complete portable backup: pages, images, persona, comments and history, plus a print HTML that opens offline. Restore it on any machine with <strong>Import Backup</strong> on a project page.
                </p>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={`/api/books/${book.id}/export?format=zip`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
                  >
                    <Download className="w-3.5 h-3.5" /> Export Backup (ZIP)
                  </a>
                  <a
                    href={`/api/books/${book.id}/export?format=json`}
                    target="_blank"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
                  >
                    Export JSON
                  </a>
                  <a
                    href="/api/openapi.json"
                    target="_blank"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-gray-700 hover:bg-gray-50"
                  >
                    OpenAPI 3.1 Spec
                  </a>
                </div>
              </div>
            </div>
          </div>
        </form>
      </main>
    </div>
  );
}

