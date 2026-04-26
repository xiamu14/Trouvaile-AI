import "@tanstack/react-start/server-only";
import { and, asc, desc, eq, gte, ilike, inArray, isNull, lte, or, type SQL } from "drizzle-orm";

import { db } from "@/lib/db";
import { lifeEvent } from "@/lib/db/schema";
import { getMonthBounds } from "@/lib/events/date";
import type { CreateEventInput, EventFilters, UpdateEventInput } from "@/lib/events/validators";
import {
  UNKNOWN_GROUP_LABEL,
  resolveGroupLabelForContent,
  resolveMoodLabelForStorage,
} from "@/lib/tags/repository.server";

export function normalizeEvent(row: typeof lifeEvent.$inferSelect) {
  return {
    id: row.id,
    content: row.content,
    occurredAt: row.occurredAt.toISOString(),
    localDate: row.localDate,
    localTime: row.localTime,
    timezone: row.timezone,
    groupLabel: row.groupLabel,
    moodLabel: row.moodLabel,
    source: row.source,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export type NormalizedEvent = ReturnType<typeof normalizeEvent>;

export async function createEvent(userId: string, input: CreateEventInput) {
  const id = crypto.randomUUID();
  const groupLabel = await resolveGroupLabelForContent(userId, input.content);
  const moodLabel = await resolveMoodLabelForStorage(userId, input.moodLabel, input.moodConfidence);
  const [row] = await db
    .insert(lifeEvent)
    .values({
      id,
      userId,
      content: input.content,
      occurredAt: new Date(input.occurredAt),
      localDate: input.localDate,
      localTime: input.localTime ?? null,
      timezone: input.timezone,
      groupLabel,
      moodLabel,
    })
    .returning();

  return normalizeEvent(row);
}

export async function updateEvent(userId: string, input: UpdateEventInput) {
  const groupLabel =
    input.patch.content && input.patch.groupLabel === undefined
      ? await resolveGroupLabelForContent(userId, input.patch.content)
      : input.patch.groupLabel;
  const moodLabel =
    input.patch.moodLabel === undefined
      ? undefined
      : await resolveMoodLabelForStorage(userId, input.patch.moodLabel);
  const [row] = await db
    .update(lifeEvent)
    .set({
      content: input.patch.content,
      occurredAt: input.patch.occurredAt ? new Date(input.patch.occurredAt) : undefined,
      localDate: input.patch.localDate,
      localTime: input.patch.localTime,
      timezone: input.patch.timezone,
      groupLabel,
      moodLabel,
    })
    .where(
      and(
        eq(lifeEvent.id, input.eventId),
        eq(lifeEvent.userId, userId),
        isNull(lifeEvent.deletedAt),
      ),
    )
    .returning();

  return row ? normalizeEvent(row) : null;
}

export async function softDeleteEvent(userId: string, eventId: string) {
  const [row] = await db
    .update(lifeEvent)
    .set({ deletedAt: new Date() })
    .where(
      and(eq(lifeEvent.id, eventId), eq(lifeEvent.userId, userId), isNull(lifeEvent.deletedAt)),
    )
    .returning();

  return row ? normalizeEvent(row) : null;
}

export async function getEventById(userId: string, eventId: string) {
  const [row] = await db
    .select()
    .from(lifeEvent)
    .where(
      and(eq(lifeEvent.id, eventId), eq(lifeEvent.userId, userId), isNull(lifeEvent.deletedAt)),
    )
    .limit(1);

  return row ? normalizeEvent(row) : null;
}

export async function listEvents(
  userId: string,
  filters: EventFilters,
): Promise<NormalizedEvent[]> {
  const where = buildWhere(userId, filters);
  const rows = await db
    .select()
    .from(lifeEvent)
    .where(and(...where))
    .orderBy(desc(lifeEvent.occurredAt));

  return rows.map(normalizeEvent);
}

export async function listEventsByMonth(
  userId: string,
  filters: EventFilters,
): Promise<NormalizedEvent[]> {
  const monthBounds = filters.month ? getMonthBounds(filters.month) : null;
  const where = buildWhere(userId, {
    ...filters,
    from: filters.from ?? monthBounds?.from,
    to: filters.to ?? monthBounds?.to,
  });
  const rows = await db
    .select()
    .from(lifeEvent)
    .where(and(...where))
    .orderBy(asc(lifeEvent.localDate), asc(lifeEvent.localTime), asc(lifeEvent.createdAt));

  return rows.map(normalizeEvent);
}

function buildWhere(userId: string, filters: EventFilters) {
  const conditions: SQL[] = [eq(lifeEvent.userId, userId), isNull(lifeEvent.deletedAt)];

  if (filters.from) {
    conditions.push(gte(lifeEvent.localDate, filters.from));
  }

  if (filters.to) {
    conditions.push(lte(lifeEvent.localDate, filters.to));
  }

  if (filters.groupLabels.length) {
    const labels = filters.groupLabels.filter((label) => label !== UNKNOWN_GROUP_LABEL);
    const includesUnknown = filters.groupLabels.includes(UNKNOWN_GROUP_LABEL);
    const groupConditions: SQL[] = [];

    if (labels.length) {
      groupConditions.push(inArray(lifeEvent.groupLabel, labels));
    }

    if (includesUnknown) {
      groupConditions.push(
        or(eq(lifeEvent.groupLabel, UNKNOWN_GROUP_LABEL), isNull(lifeEvent.groupLabel))!,
      );
    }

    if (groupConditions.length) {
      conditions.push(or(...groupConditions)!);
    }
  }

  if (filters.moodLabels.length) {
    conditions.push(inArray(lifeEvent.moodLabel, filters.moodLabels));
  }

  if (filters.query) {
    conditions.push(ilike(lifeEvent.content, `%${filters.query}%`));
  }

  return conditions;
}
