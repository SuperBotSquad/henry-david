import { NextRequest, NextResponse } from "next/server";
import { checkAgentAuth } from "@/server/context";
import { loadBookForPrint } from "@/server/bookForPrint";
import { renderCoverHtml } from "@/server/coverHtml";

/**
 * KDP full-wrap paperback cover (back + spine + front, 0.125in bleed).
 * ?pages=N overrides the interior page count (default: the print layout, rounded up to even)
 * ?guides=1 shows trim / spine / safe-area / barcode guides on screen (hidden when printing)
 * ?format=json returns just the dimensions.
 */
export async function GET(req: NextRequest, context: { params: Promise<{ bookId: string }> }) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;
  const { bookId } = await context.params;
  const book = await loadBookForPrint(bookId);
  if (!book) return NextResponse.json({ error: "Book not found" }, { status: 404 });
  const q = req.nextUrl.searchParams;
  const { html, spec } = renderCoverHtml(book, { pages: Number(q.get("pages")) || undefined, guides: q.get("guides") === "1" });
  if (q.get("format") === "json") return NextResponse.json({ cover: spec });
  return new Response(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
}
