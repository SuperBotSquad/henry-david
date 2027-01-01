import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { APP_VERSION } from "@/lib/version";

export async function GET() {
  const [projects, books, pages, assets] = await Promise.all([
    prisma.project.count(),
    prisma.book.count(),
    prisma.page.count(),
    prisma.asset.count(),
  ]);

  return NextResponse.json({
    ok: true,
    app: "The Fun Activity Coloring Guide Factory",
    version: APP_VERSION,
    counts: { projects, books, pages, assets },
  });
}

