import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { authMiddleware } from "@/lib/auth/middleware";
import {
  getOrCreateDefaultThread,
  listMonthMessages,
  listRecentUserMessages,
} from "@/lib/chat/repository.server";
import { extractCommonActions } from "@/lib/chat/suggestions";

const chatBootstrapSchema = z.object({
  selectedMonth: z.string().regex(/^\d{4}-\d{2}$/),
  timezone: z.string().trim().min(1).default("Asia/Shanghai"),
});

export const $getChatBootstrap = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .inputValidator(chatBootstrapSchema)
  .handler(async ({ context, data }) => {
    const thread = await getOrCreateDefaultThread(context.user.id);
    const messages = await listMonthMessages({
      month: data.selectedMonth,
      userId: context.user.id,
      threadId: thread.id,
      timezone: data.timezone,
    });
    const suggestions = extractCommonActions(await listRecentUserMessages(context.user.id));

    return { messages, suggestions };
  });
