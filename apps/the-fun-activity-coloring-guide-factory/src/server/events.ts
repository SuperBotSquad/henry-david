import { EventEmitter } from "node:events";
import { prisma } from "@/lib/prisma";
import type { ActorContext } from "./context";

export interface LiveEventPayload {
  id: string;
  projectId?: string | null;
  bookId?: string | null;
  pageId?: string | null;
  eventType: string;
  authorName: string;
  authorType: string;
  source: string;
  message: string;
  createdAt: string;
}

const globalBus = globalThis as unknown as {
  __bookFactoryBus?: EventEmitter;
};

export const eventBus: EventEmitter =
  globalBus.__bookFactoryBus ?? (globalBus.__bookFactoryBus = new EventEmitter());

eventBus.setMaxListeners(100);

export async function recordEvent(params: {
  projectId?: string | null;
  bookId?: string | null;
  pageId?: string | null;
  eventType: string;
  message: string;
  actor: ActorContext;
  payload?: Record<string, unknown>;
}) {
  const created = await prisma.notificationEvent.create({
    data: {
      projectId: params.projectId ?? null,
      bookId: params.bookId ?? null,
      pageId: params.pageId ?? null,
      eventType: params.eventType,
      authorName: params.actor.authorName,
      authorType: params.actor.authorType,
      source: params.actor.source,
      message: params.message,
      payloadJson: params.payload ? JSON.stringify(params.payload) : null,
    },
  });

  const live: LiveEventPayload = {
    id: created.id,
    projectId: created.projectId,
    bookId: created.bookId,
    pageId: created.pageId,
    eventType: created.eventType,
    authorName: created.authorName,
    authorType: created.authorType,
    source: created.source,
    message: created.message,
    createdAt: created.createdAt.toISOString(),
  };

  eventBus.emit("change", live);
  return created;
}

