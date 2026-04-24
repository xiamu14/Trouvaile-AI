import "@tanstack/react-start/server-only";
import { db } from "@/lib/db";
import { eventOperationLog } from "@/lib/db/schema";

export async function logEventOperation(input: {
  userId: string;
  eventId?: string | null;
  operation: string;
  request: unknown;
  result: unknown;
}) {
  await db.insert(eventOperationLog).values({
    id: crypto.randomUUID(),
    userId: input.userId,
    eventId: input.eventId ?? null,
    operation: input.operation,
    input: input.request,
    result: input.result,
  });
}
