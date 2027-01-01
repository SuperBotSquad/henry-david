import { NextRequest, NextResponse } from "next/server";
import { checkAgentAuth } from "@/server/context";
import { loadBookForPrint } from "@/server/bookForPrint";
import { runPreflight } from "@/server/preflight";

/** KDP pre-flight: page count, margins, image DPI/colour/grey boxes, answer placement, placeholders, approval. */
export async function GET(req: NextRequest, context: { params: Promise<{ bookId: string }> }) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;
  const { bookId } = await context.params;
  const book = await loadBookForPrint(bookId);
  if (!book) return NextResponse.json({ error: "Book not found" }, { status: 404 });
  const dpi = Number(req.nextUrl.searchParams.get("dpi")) || undefined;
  return NextResponse.json(await runPreflight(book, { dpi }));
}
