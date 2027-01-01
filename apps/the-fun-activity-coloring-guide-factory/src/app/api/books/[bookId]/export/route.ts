import { NextRequest, NextResponse } from "next/server";
import { checkAgentAuth, slugify } from "@/server/context";
import { buildBookBackup, buildBookBackupZip } from "@/server/backup";

/**
 * GET /api/books/:bookId/export?format=zip|json
 * zip  - complete portable backup: book.json + print.html (opens offline) + every media file.
 * json - the same book.json manifest without files.
 * Restore either with POST /api/projects/:projectId/books/import.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ bookId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { bookId } = await context.params;
  const format = new URL(req.url).searchParams.get("format") || "json";

  if (format === "zip") {
    const zip = await buildBookBackupZip(bookId);
    if (!zip) return NextResponse.json({ error: "Book not found" }, { status: 404 });
    return new Response(Buffer.from(zip.bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${slugify(zip.title)}-backup.zip"`,
      },
    });
  }

  const built = await buildBookBackup(bookId);
  if (!built) return NextResponse.json({ error: "Book not found" }, { status: 404 });
  return NextResponse.json(built.manifest);
}
