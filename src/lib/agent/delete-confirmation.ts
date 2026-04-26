import { z } from "zod";

import { getInvalidationMonth } from "@/lib/agent/parser";
import type { AgentResponse } from "@/lib/agent/types";
import {
  addChatMessage,
  listMonthMessages,
  listRecentMessagesWithMetadata,
} from "@/lib/chat/repository.server";
import { callMcpTool } from "@/lib/mcp/client";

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

const pendingDeleteActionSchema = z.object({
  type: z.literal("delete_event"),
  eventId: z.string(),
  content: z.string().optional(),
  localDate: z.string(),
  localTime: z.string().nullable().optional(),
});

export async function requestDeleteConfirmation(input: {
  userId: string;
  threadId: string;
  selectedMonth: string;
  timezone: string;
  event: {
    id: string;
    content?: string;
    localDate: string;
    localTime?: string | null;
  };
}): Promise<AgentResponse> {
  const pendingAction = {
    type: "delete_event" as const,
    eventId: input.event.id,
    content: input.event.content,
    localDate: input.event.localDate,
    localTime: input.event.localTime ?? null,
  };
  const time = pendingAction.localTime ? ` ${pendingAction.localTime}` : "";
  const contentText = pendingAction.content ? `\n内容：${pendingAction.content}` : "";
  const answer = `确认删除 ${pendingAction.localDate}${time} 的这条记录吗？${contentText}`;

  await addChatMessage({
    userId: input.userId,
    threadId: input.threadId,
    role: "assistant",
    content: answer,
    metadata: { pendingAction },
  });

  return {
    message: answer,
    operations: [],
    timelineInvalidation: { months: [] },
    messages: await listMonthMessagesForAgent(
      input.userId,
      input.threadId,
      input.selectedMonth,
      input.timezone,
    ),
  };
}

export async function executePendingDelete(input: {
  userId: string;
  threadId: string;
  selectedMonth: string;
  timezone: string;
  pendingDelete: z.infer<typeof pendingDeleteActionSchema>;
}): Promise<AgentResponse> {
  const result = await callMcpTool({
    userId: input.userId,
    name: "events.delete",
    arguments: { eventId: input.pendingDelete.eventId },
  });
  const content = eventMutationContentSchema.parse(result.structuredContent);
  const deletedEvent = content.event;
  const answer = deletedEvent
    ? `已删除 ${deletedEvent.localDate} 的这条记录。`
    : "这条记录已经不存在，不需要再删除。";

  await addChatMessage({
    userId: input.userId,
    threadId: input.threadId,
    role: "assistant",
    content: answer,
    metadata: {
      resolvedPendingAction: input.pendingDelete,
      pendingActionStatus: deletedEvent ? "deleted" : "missing",
    },
  });

  return {
    message: answer,
    operations: deletedEvent ? [{ type: "delete_event", eventId: deletedEvent.id }] : [],
    timelineInvalidation: {
      months: deletedEvent ? [getInvalidationMonth(deletedEvent.localDate)] : [],
    },
    messages: await listMonthMessagesForAgent(
      input.userId,
      input.threadId,
      input.selectedMonth,
      input.timezone,
    ),
  };
}

export async function cancelPendingDelete(input: {
  userId: string;
  threadId: string;
  selectedMonth: string;
  timezone: string;
  pendingDelete: z.infer<typeof pendingDeleteActionSchema>;
}): Promise<AgentResponse> {
  const answer = "好，这次删除已取消。";
  await addChatMessage({
    userId: input.userId,
    threadId: input.threadId,
    role: "assistant",
    content: answer,
    metadata: { resolvedPendingAction: input.pendingDelete, pendingActionStatus: "cancelled" },
  });

  return {
    message: answer,
    operations: [],
    timelineInvalidation: { months: [] },
    messages: await listMonthMessagesForAgent(
      input.userId,
      input.threadId,
      input.selectedMonth,
      input.timezone,
    ),
  };
}

export async function getLatestPendingDelete(userId: string, threadId: string) {
  const recentMessages = await listRecentMessagesWithMetadata(userId, threadId, 12);
  const latestAssistant = recentMessages.find((message) => message.role === "assistant");
  const pendingAction = z
    .object({ pendingAction: pendingDeleteActionSchema })
    .safeParse(latestAssistant?.metadata);

  return pendingAction.success ? pendingAction.data.pendingAction : null;
}

export function isConfirmDeleteMessage(message: string) {
  return /^(确认删除|确认|是|可以|删吧|删除吧)$/u.test(message.trim());
}

export function isCancelMessage(message: string) {
  return /^(取消|先不删|不删了|算了|不要)$/u.test(message.trim());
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
