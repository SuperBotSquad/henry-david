import { NextRequest, NextResponse } from "next/server";
import { checkAgentAuth } from "@/server/context";
import { getRevisionDetail } from "@/server/history";

/** GET /api/history/:revisionId — the saved snapshot, the page as it is now, and what differs. */
export async function GET(req: NextRequest, context: { params: Promise<{ revisionId: string }> }) {
  const denied = checkAgentAuth(req);
  if (denied) return denied;

  const { revisionId } = await context.params;
  const detail = await getRevisionDetail(revisionId);
  if (!detail) return NextResponse.json({ error: "History entry not found" }, { status: 404 });
  return NextResponse.json(detail);
}
