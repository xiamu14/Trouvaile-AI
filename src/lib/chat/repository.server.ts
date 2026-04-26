import "@tanstack/react-start/server-only";
import { and, desc, eq, gte, lt } from "drizzle-orm";

import type { JsonValue } from "@/lib/agent/types";
import { db } from "@/lib/db";
import { chatMessage, chatThread } from "@/lib/db/schema";
import { addMonths, localPartsToUtcIso } from "@/lib/events/date";

export async function getOrCreateDefaultThread(userId: string) {
  const [existing] = await db
    .select()
    .from(chatThread)
    .where(eq(chatThread.userId, userId))
    .orderBy(desc(chatThread.updatedAt))
    .limit(1);

  if (existing) {
    return existing;
  }

  const [created] = await db
    .insert(chatThread)
    .values({
      id: crypto.randomUUID(),
      userId,
      title: "New AI chat",
    })
    .returning();

  return created;
}

export async function addChatMessage(input: {
  userId: string;
  threadId: string;
  role: "user" | "assistant" | "tool" | "system";
  content: string;
  metadata?: unknown;
}) {
  const [row] = await db
    .insert(chatMessage)
    .values({
      id: crypto.randomUUID(),
      userId: input.userId,
      threadId: input.threadId,
      role: input.role,
      content: input.content,
      metadata: input.metadata,
    })
    .returning();

  await db
    .update(chatThread)
    .set({ updatedAt: new Date() })
    .where(eq(chatThread.id, input.threadId));

  return {
    id: row.id,
    role: row.role,
    content: row.content,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listRecentMessages(userId: string, threadId: string, limit = 12) {
  const rows = await db
    .select()
    .from(chatMessage)
    .where(and(eq(chatMessage.userId, userId), eq(chatMessage.threadId, threadId)))
    .orderBy(desc(chatMessage.createdAt))
    .limit(limit);

  return rows
    .slice()
    .reverse()
    .map((row) => ({
      id: row.id,
      role: row.role,
      content: row.content,
      createdAt: row.createdAt.toISOString(),
    }));
}

export async function listRecentMessagesWithMetadata(userId: string, threadId: string, limit = 12) {
  const rows = await db
    .select()
    .from(chatMessage)
    .where(and(eq(chatMessage.userId, userId), eq(chatMessage.threadId, threadId)))
    .orderBy(desc(chatMessage.createdAt))
    .limit(limit);

  return rows.map((row) => ({
    id: row.id,
    role: row.role,
    content: row.content,
    metadata: row.metadata as JsonValue | undefined,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function listMonthMessages(input: {
  month: string;
  userId: string;
  threadId: string;
  timezone: string;
}) {
  const start = new Date(localPartsToUtcIso(`${input.month}-01`, "00:00", input.timezone));
  const end = new Date(
    localPartsToUtcIso(`${addMonths(input.month, 1)}-01`, "00:00", input.timezone),
  );

  const rows = await db
    .select()
    .from(chatMessage)
    .where(
      and(
        eq(chatMessage.userId, input.userId),
        eq(chatMessage.threadId, input.threadId),
        gte(chatMessage.createdAt, start),
        lt(chatMessage.createdAt, end),
      ),
    )
    .orderBy(chatMessage.createdAt);

  return rows.map((row) => ({
    id: row.id,
    role: row.role,
    content: row.content,
    metadata: row.metadata as JsonValue | undefined,
    createdAt: row.createdAt.toISOString(),
  }));
}
