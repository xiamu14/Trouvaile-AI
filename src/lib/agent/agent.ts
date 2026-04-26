import "@tanstack/react-start/server-only";
import { z } from "zod";

import { env } from "@/env/server";
import {
  cancelPendingDelete,
  executePendingDelete,
  getLatestPendingDelete,
  isCancelMessage,
  isConfirmDeleteMessage,
  requestDeleteConfirmation,
} from "@/lib/agent/delete-confirmation";
import { runOpenRouterAgent } from "@/lib/agent/openrouter";
import {
  detectIntent,
  getInvalidationMonth,
  parseCreateEvent,
  parseFilters,
  parseUpdatePatch,
} from "@/lib/agent/parser";
import type { AgentResponse } from "@/lib/agent/types";
import {
  addChatMessage,
  getOrCreateDefaultThread,
  listMonthMessages,
  listRecentMessages,
} from "@/lib/chat/repository.server";
import { callMcpTool } from "@/lib/mcp/client";
import { getOrCreateMemory } from "@/lib/memory/repository.server";
import { UNKNOWN_GROUP_DISPLAY, UNKNOWN_GROUP_LABEL } from "@/lib/tags/constants";

const createdEventContentSchema = z.object({
  event: z.object({
    id: z.string(),
    localDate: z.string(),
    localTime: z.string().nullable(),
    groupLabel: z.string().nullable(),
    moodLabel: z.string().nullable(),
  }),
});

const filteredEventsContentSchema = z.object({
  events: z.array(
    z.object({
      id: z.string(),
      content: z.string(),
      localDate: z.string(),
      localTime: z.string().nullable(),
      groupLabel: z.string().nullable(),
      moodLabel: z.string().nullable(),
    }),
  ),
  filters: z.object({
    month: z.string().optional(),
    from: z.string().optional(),
    to: z.string().optional(),
    groupLabels: z.array(z.string()),
    moodLabels: z.array(z.string()),
    query: z.string().optional(),
  }),
});

const eventMutationContentSchema = z.object({
  event: z
    .object({
      id: z.string(),
      content: z.string().optional(),
      localDate: z.string(),
      localTime: z.string().nullable(),
      groupLabel: z.string().nullable(),
      moodLabel: z.string().nullable(),
    })
    .nullable(),
});

export async function runAgent(input: {
  userId: string;
  message: string;
  selectedMonth: string;
  timezone: string;
}): Promise<AgentResponse> {
  const thread = await getOrCreateDefaultThread(input.userId);
  await addChatMessage({
    userId: input.userId,
    threadId: thread.id,
    role: "user",
    content: input.message,
  });
  const memory = await getOrCreateMemory(input.userId);
  const pendingDelete = await getLatestPendingDelete(input.userId, thread.id);

  if (pendingDelete && isCancelMessage(input.message)) {
    return cancelPendingDelete({
      userId: input.userId,
      threadId: thread.id,
      selectedMonth: input.selectedMonth,
      timezone: input.timezone,
      pendingDelete,
    });
  }

  if (pendingDelete && isConfirmDeleteMessage(input.message)) {
    return executePendingDelete({
      userId: input.userId,
      threadId: thread.id,
      selectedMonth: input.selectedMonth,
      timezone: input.timezone,
      pendingDelete,
    });
  }

  if (env.OPENROUTER_API_KEY?.trim()) {
    return runOpenRouterAgent({
      currentMessage: input.message,
      userId: input.userId,
      threadId: thread.id,
      selectedMonth: input.selectedMonth,
      timezone: input.timezone,
      memory,
      recentMessages: await listRecentMessages(input.userId, thread.id),
    });
  }

  const intent = detectIntent(input.message);

  if (intent === "filter") {
    const filters = parseFilters(input.message, input.timezone, input.selectedMonth);
    const result = await callMcpTool({
      userId: input.userId,
      name: "events.filter",
      arguments: filters,
    });
    const content = filteredEventsContentSchema.parse(result.structuredContent);
    const monthText = filters.month ? `${filters.month} ` : "";
    const groupText = filters.groupLabels.length ? `，分组：${filters.groupLabels.join("、")}` : "";
    const moodText = filters.moodLabels.length ? `，情绪：${filters.moodLabels.join("、")}` : "";
    const answer = `找到 ${content.events.length} 条${monthText}记录${groupText}${moodText}。`;

    await addChatMessage({
      userId: input.userId,
      threadId: thread.id,
      role: "assistant",
      content: answer,
      metadata: { filters },
    });

    return {
      message: answer,
      operations: [{ type: "filter_events" }],
      filters,
      timelineInvalidation: { months: [] },
      messages: await listMonthMessagesForAgent(
        input.userId,
        thread.id,
        input.selectedMonth,
        input.timezone,
      ),
    };
  }

  if (intent === "delete") {
    const matched = await findSingleEvent(
      input.userId,
      input.message,
      input.timezone,
      input.selectedMonth,
    );
    if (!matched.event) {
      const answer = matched.message;
      await addChatMessage({
        userId: input.userId,
        threadId: thread.id,
        role: "assistant",
        content: answer,
      });

      return {
        message: answer,
        operations: [],
        timelineInvalidation: { months: [] },
        messages: await listMonthMessagesForAgent(
          input.userId,
          thread.id,
          input.selectedMonth,
          input.timezone,
        ),
      };
    }

    return requestDeleteConfirmation({
      userId: input.userId,
      threadId: thread.id,
      selectedMonth: input.selectedMonth,
      timezone: input.timezone,
      event: matched.event,
    });
  }

  if (intent === "update") {
    const matched = await findSingleEvent(
      input.userId,
      input.message,
      input.timezone,
      input.selectedMonth,
    );
    const patch = parseUpdatePatch(input.message, input.timezone);
    if (!matched.event || Object.keys(patch).length === 0) {
      const answer = !matched.event
        ? matched.message
        : "你想把这条记录改成什么？可以直接说新的内容、分组或情绪。";
      await addChatMessage({
        userId: input.userId,
        threadId: thread.id,
        role: "assistant",
        content: answer,
      });

      return {
        message: answer,
        operations: [],
        timelineInvalidation: { months: [] },
        messages: await listMonthMessagesForAgent(
          input.userId,
          thread.id,
          input.selectedMonth,
          input.timezone,
        ),
      };
    }

    const result = await callMcpTool({
      userId: input.userId,
      name: "events.update",
      arguments: { eventId: matched.event.id, patch },
    });
    const content = eventMutationContentSchema.parse(result.structuredContent);
    const answer = content.event
      ? `已更新 ${content.event.localDate} 的这条记录。`
      : "没有找到这条记录。";

    await addChatMessage({
      userId: input.userId,
      threadId: thread.id,
      role: "assistant",
      content: answer,
    });

    return {
      message: answer,
      operations: content.event ? [{ type: "update_event", eventId: content.event.id }] : [],
      timelineInvalidation: {
        months: content.event ? [getInvalidationMonth(content.event.localDate)] : [],
      },
      messages: await listMonthMessagesForAgent(
        input.userId,
        thread.id,
        input.selectedMonth,
        input.timezone,
      ),
    };
  }

  const eventInput = parseCreateEvent(input.message, input.timezone);
  const result = await callMcpTool({
    userId: input.userId,
    name: "events.create",
    arguments: eventInput,
  });
  const content = createdEventContentSchema.parse(result.structuredContent);
  const answer = `已记录到 ${content.event.localDate} ${content.event.localTime ?? ""}。分组：${formatGroupLabel(content.event.groupLabel)}，情绪：${content.event.moodLabel ?? "平静"}。`;

  await addChatMessage({
    userId: input.userId,
    threadId: thread.id,
    role: "assistant",
    content: answer,
    metadata: { eventId: content.event.id },
  });

  return {
    message: answer,
    operations: [{ type: "create_event", eventId: content.event.id }],
    timelineInvalidation: { months: [getInvalidationMonth(content.event.localDate)] },
    messages: await listMonthMessagesForAgent(
      input.userId,
      thread.id,
      input.selectedMonth,
      input.timezone,
    ),
  };
}

function listMonthMessagesForAgent(
  userId: string,
  threadId: string,
  selectedMonth: string,
  timezone: string,
) {
  return listMonthMessages({
    month: selectedMonth,
    userId,
    threadId,
    timezone,
  });
}

function formatGroupLabel(groupLabel: string | null) {
  return groupLabel === UNKNOWN_GROUP_LABEL || !groupLabel ? UNKNOWN_GROUP_DISPLAY : groupLabel;
}

async function findSingleEvent(
  userId: string,
  message: string,
  timezone: string,
  selectedMonth: string,
) {
  const filters = parseFilters(message, timezone, selectedMonth);
  const result = await callMcpTool({
    userId,
    name: "events.filter",
    arguments: filters,
  });
  const content = filteredEventsContentSchema.parse(result.structuredContent);

  if (content.events.length === 1) {
    return { event: content.events[0], message: "" };
  }

  if (content.events.length > 1) {
    return {
      event: null,
      message: `我找到了 ${content.events.length} 条可能相关的记录。为了避免误操作，请再补充日期、时间或更具体的内容。`,
    };
  }

  return {
    event: null,
    message: "我没有找到匹配的记录。你可以补充日期、分组、情绪或事件里的关键词。",
  };
}
