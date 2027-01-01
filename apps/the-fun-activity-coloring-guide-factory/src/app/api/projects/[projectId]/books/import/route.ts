import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkAgentAuth, extractActor } from "@/server/context";
import { BackupError, importBookBackup, normaliseManifest, readBackup } from "@/server/backup";

/**
 * POST /api/projects/:projectId/books/import
 * Restore a book backup into this project. Accepts:
 *   - multipart/form-data with a "file" field (a backup .zip or .json)  <- the UI uses this
 *   - application/zip (or application/octet-stream) raw ZIP bytes
 *   - application/json backup body (version 2 manifest, or the older { book, pages } format)
 * A ZIP restores everything: settings, persona, pages, image takes, media files, comments
 * and page history. JSON restores the same, with images only where the media is already here.
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { projectId } = await context.params;
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const contentType = req.headers.get("content-type") || "";
  try {
    let backup;
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!file || !(file instanceof File)) {
        return NextResponse.json({ error: "Missing 'file' upload field (a backup .zip or .json)" }, { status: 400 });
      }
      backup = await readBackup(Buffer.from(await file.arrayBuffer()));
    } else if (contentType.includes("application/json")) {
      const body = await req.json().catch(() => null);
      backup = { manifest: normaliseManifest(body), files: new Map<string, Buffer>() };
    } else {
      backup = await readBackup(Buffer.from(await req.arrayBuffer()));
    }

    const result = await importBookBackup(projectId, backup.manifest, backup.files, extractActor(req));
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof BackupError || err instanceof SyntaxError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }
}
