import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { runAgent } from "@/lib/agent/agent";
import { authMiddleware, freshAuthMiddleware } from "@/lib/auth/middleware";
import { listEventsByMonth } from "@/lib/events/repository.server";
import { listTimelineEventsSchema } from "@/lib/events/validators";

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
