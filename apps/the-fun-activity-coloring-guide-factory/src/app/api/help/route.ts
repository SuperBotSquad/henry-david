import { NextResponse } from "next/server";
import { HELP_DOCUMENT } from "@/server/helpContent";

export async function GET() {
  return NextResponse.json(HELP_DOCUMENT);
}

