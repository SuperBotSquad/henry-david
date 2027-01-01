import { NextResponse } from "next/server";
import { OPENAPI_SPEC } from "@/server/openapi";

export async function GET() {
  return NextResponse.json(OPENAPI_SPEC);
}

