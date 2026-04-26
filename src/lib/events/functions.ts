import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { runAgent } from "@/lib/agent/agent";
import { authMiddleware, freshAuthMiddleware } from "@/lib/auth/middleware";
import { listEventsByMonth, softDeleteEvent } from "@/lib/events/repository.server";
import { deleteEventSchema, listTimelineEventsSchema } from "@/lib/events/validators";
import { logEventOperation } from "@/lib/operations/repository.server";

const sendChatMessageSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  selectedMonth: z.string().regex(/^\d{4}-\d{2}$/),
  timezone: z.string().trim().min(1).default("Asia/Shanghai"),
});

export const $listTimelineEvents = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .inputValidator(listTimelineEventsSchema)
  .handler(async ({ context, data }) => {
    return listEventsByMonth(context.user.id, data);
  });

export const $sendChatMessage = createServerFn({ method: "POST" })
  .middleware([freshAuthMiddleware])
  .inputValidator(sendChatMessageSchema)
  .handler(async ({ context, data }) => {
    return runAgent({
      userId: context.user.id,
      message: data.message,
      selectedMonth: data.selectedMonth,
      timezone: data.timezone,
    });
  });

export const $deleteTimelineEvent = createServerFn({ method: "POST" })
  .middleware([freshAuthMiddleware])
  .inputValidator(deleteEventSchema)
  .handler(async ({ context, data }) => {
    const event = await softDeleteEvent(context.user.id, data.eventId);
    console.info("[timeline-delete] soft delete by id", {
      userId: context.user.id,
      eventId: data.eventId,
      deleted: Boolean(event),
      content: event?.content,
      localDate: event?.localDate,
      localTime: event?.localTime,
    });
    await logEventOperation({
      userId: context.user.id,
      eventId: data.eventId,
      operation: "delete.timeline",
      request: data,
      result: event,
    });

    return {
      event,
      deleted: Boolean(event),
      timelineInvalidation: {
        months: event ? [event.localDate.slice(0, 7)] : [],
      },
    };
  });
