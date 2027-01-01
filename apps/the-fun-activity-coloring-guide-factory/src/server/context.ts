import { NextRequest, NextResponse } from "next/server";

export interface ActorContext {
  authorName: string;
  authorType: "human" | "agent";
  source: "ui" | "api";
}

export function extractActor(req: NextRequest): ActorContext {
  const agentId = req.headers.get("x-agent-id")?.trim();
  const clientSource = req.headers.get("x-client-source")?.trim().toLowerCase();
  const userName = req.headers.get("x-user-name")?.trim();

  if (agentId) {
    return {
      authorName: agentId,
      authorType: "agent",
      source: clientSource === "ui" ? "ui" : "api",
    };
  }

  return {
    authorName: userName || "Operator",
    authorType: "human",
    source: clientSource === "api" ? "api" : "ui",
  };
}

export function checkAgentAuth(req: NextRequest): NextResponse | null {
  const configured = (process.env.AGENT_API_KEYS || "")
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);

  if (configured.length === 0) return null;

  const isAgent = Boolean(req.headers.get("x-agent-id"));
  if (!isAgent) return null;

  const key = req.headers.get("x-agent-key")?.trim();
  if (!key || !configured.includes(key)) {
    return NextResponse.json({ error: "Invalid or missing X-Agent-Key" }, { status: 401 });
  }
  return null;
}

export function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return base || "item";
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

