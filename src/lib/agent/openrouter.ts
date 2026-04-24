import "@tanstack/react-start/server-only";
import { z } from "zod";

import { env } from "@/env/server";
import type { AgentResponse } from "@/lib/agent/types";
import { addChatMessage, listMonthMessages } from "@/lib/chat/repository.server";
import { callMcpTool } from "@/lib/mcp/client";

interface AgentRuntime {
  userId: string;
  threadId: string;
  selectedMonth: string;
  timezone: string;
  memory: string;
  recentMessages: Array<{
    role: string;
    content: string;
  }>;
}

interface OpenRouterMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_call_id?: string;
  tool_calls?: ToolCall[];
}

interface ToolCall {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
}

const openRouterResponseSchema = z.object({
  choices: z.array(
    z.object({
      message: z.object({
        content: z.string().nullable().optional(),
        tool_calls: z
          .array(
            z.object({
              id: z.string(),
              type: z.literal("function"),
              function: z.object({
                name: z.string(),
                arguments: z.string(),
              }),
            }),
          )
          .optional(),
      }),
    }),
  ),
});

const eventResultSchema = z.object({
  event: z
    .object({
      id: z.string(),
      localDate: z.string(),
    })
    .nullable()
    .optional(),
  events: z.array(z.unknown()).optional(),
  filters: z.unknown().optional(),
  deleted: z.boolean().optional(),
});

const toolNameMap = {
  events_create: "events.create",
  events_update: "events.update",
  events_delete: "events.delete",
  events_list: "events.list",
  events_filter: "events.filter",
  events_get: "events.get",
  memory_read: "memory.read",
  memory_append_note: "memory.append_note",
};

export async function runOpenRouterAgent(runtime: AgentRuntime): Promise<AgentResponse> {
  const messages: OpenRouterMessage[] = [
    {
      role: "system",
      content: buildSystemPrompt(runtime.timezone, runtime.selectedMonth, runtime.memory),
    },
    ...runtime.recentMessages.map((message) => ({
      role: message.role === "assistant" ? ("assistant" as const) : ("user" as const),
      content: message.content,
    })),
  ];

  const operations: AgentResponse["operations"] = [];
  const invalidationMonths = new Set<string>();
  let filters: AgentResponse["filters"];

  for (let step = 0; step < 6; step += 1) {
    const assistantMessage = await complete(messages);
    const toolCalls = assistantMessage.tool_calls ?? [];

    if (!toolCalls.length) {
      const answer = assistantMessage.content?.trim() || "我处理好了。";
      await addChatMessage({
        userId: runtime.userId,
        threadId: runtime.threadId,
        role: "assistant",
        content: answer,
        metadata: {
          operations,
          filters,
          source: "openrouter",
        },
      });

      return {
        message: answer,
        operations,
        filters,
        timelineInvalidation: { months: Array.from(invalidationMonths) },
        messages: await listRuntimeMonthMessages(runtime),
      };
    }

    messages.push({
      role: "assistant",
      content: assistantMessage.content ?? null,
      tool_calls: toolCalls,
    });

    for (const toolCall of toolCalls) {
      const mappedName = mapToolName(toolCall.function.name);
      const args = parseToolArguments(toolCall.function.arguments);
      const result = await callMcpTool({
        userId: runtime.userId,
        name: mappedName,
        arguments: args,
      });
      const structured = eventResultSchema.safeParse(result.structuredContent);

      if (structured.success) {
        if (structured.data.event?.id) {
          operations.push({
            type: mappedName.replace(".", "_"),
            eventId: structured.data.event.id,
          });
          invalidationMonths.add(structured.data.event.localDate.slice(0, 7));
        } else if (mappedName === "events.filter") {
          operations.push({ type: "filter_events" });
          filters = args as AgentResponse["filters"];
        }
      }

      messages.push({
        role: "tool",
        tool_call_id: toolCall.id,
        content: JSON.stringify(result.structuredContent ?? result.content),
      });
    }
  }

  const answer =
    "我已经处理了一部分操作，但这次对话步骤有点多。请再发一句更具体的指令，我会继续处理。";
  await addChatMessage({
    userId: runtime.userId,
    threadId: runtime.threadId,
    role: "assistant",
    content: answer,
    metadata: { operations, filters, source: "openrouter" },
  });

  return {
    message: answer,
    operations,
    filters,
    timelineInvalidation: { months: Array.from(invalidationMonths) },
    messages: await listRuntimeMonthMessages(runtime),
  };
}

function listRuntimeMonthMessages(runtime: AgentRuntime) {
  return listMonthMessages({
    month: runtime.selectedMonth,
    userId: runtime.userId,
    threadId: runtime.threadId,
    timezone: runtime.timezone,
  });
}

async function complete(messages: OpenRouterMessage[]) {
  const response = await fetch(`${env.OPENROUTER_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
      "content-type": "application/json",
      "http-referer": env.VITE_BASE_URL,
      "x-title": "Trouvaile",
    },
    body: JSON.stringify({
      model: env.OPENROUTER_MODEL,
      messages,
      tools,
      tool_choice: "auto",
      temperature: 0.2,
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`OpenRouter request failed: ${response.status} ${text}`);
  }

  const payload = openRouterResponseSchema.parse(await response.json());
  const message = payload.choices[0]?.message;

  if (!message) {
    throw new Error("OpenRouter returned no message");
  }

  return message;
}

function mapToolName(name: string) {
  const mappedName = toolNameMap[name as keyof typeof toolNameMap];
  if (!mappedName) {
    throw new Error(`Unknown OpenRouter tool: ${name}`);
  }

  return mappedName;
}

function parseToolArguments(raw: string) {
  if (!raw.trim()) {
    return {};
  }

  return JSON.parse(raw) as unknown;
}

function buildSystemPrompt(timezone: string, selectedMonth: string, memory: string) {
  const today = new Intl.DateTimeFormat("zh-CN", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());

  return `你是 Trouvaile 的生活事件助手。当前用户时区是 ${timezone}，当前时间是 ${today}。用户当前正在查看时间轴月份：${selectedMonth}。

你帮助用户记录、修改、删除、查找生活事件。
你不能直接编造数据库结果，任何事件读写都必须调用 tools。
你不能输出 SQL，也不能要求用户手动操作数据库。
记录事件时，保留用户原话里的生活感，但保持简洁。
所有日期必须转成具体日期，时间不明确时按语境合理推断；风险高时先问用户确认。用户说“这个月”“本月”时，优先理解为当前正在查看的时间轴月份 ${selectedMonth}。
删除和批量修改要谨慎。找不到唯一事件时，先让用户补充日期、时间或关键词。
回答使用简洁中文。

用户 memory：
${memory}`;
}

const tools = [
  {
    type: "function",
    function: {
      name: "events_create",
      description: "Create a life event for the current user.",
      parameters: {
        type: "object",
        additionalProperties: false,
        required: ["content", "occurredAt", "localDate", "timezone"],
        properties: {
          content: { type: "string" },
          occurredAt: { type: "string", description: "UTC ISO datetime" },
          localDate: { type: "string", description: "yyyy-mm-dd in user's timezone" },
          localTime: { type: ["string", "null"], description: "HH:mm in user's timezone" },
          timezone: { type: "string" },
          groupLabel: { type: ["string", "null"] },
          moodLabel: { type: ["string", "null"] },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "events_update",
      description: "Update one life event. Use events_filter first unless the event id is known.",
      parameters: {
        type: "object",
        additionalProperties: false,
        required: ["eventId", "patch"],
        properties: {
          eventId: { type: "string" },
          patch: {
            type: "object",
            additionalProperties: false,
            properties: {
              content: { type: "string" },
              occurredAt: { type: "string" },
              localDate: { type: "string" },
              localTime: { type: ["string", "null"] },
              timezone: { type: "string" },
              groupLabel: { type: ["string", "null"] },
              moodLabel: { type: ["string", "null"] },
            },
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "events_delete",
      description: "Soft delete one event. Use events_filter first unless the event id is known.",
      parameters: {
        type: "object",
        additionalProperties: false,
        required: ["eventId"],
        properties: {
          eventId: { type: "string" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "events_filter",
      description: "Filter events by month, date range, group, mood, or content query.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          month: { type: "string", description: "yyyy-mm" },
          from: { type: "string", description: "yyyy-mm-dd" },
          to: { type: "string", description: "yyyy-mm-dd" },
          groupLabels: { type: "array", items: { type: "string" } },
          moodLabels: { type: "array", items: { type: "string" } },
          query: { type: "string" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "events_get",
      description: "Get one event by id.",
      parameters: {
        type: "object",
        additionalProperties: false,
        required: ["eventId"],
        properties: {
          eventId: { type: "string" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "memory_read",
      description: "Read user memory markdown.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {},
      },
    },
  },
  {
    type: "function",
    function: {
      name: "memory_append_note",
      description:
        "Append one long-term memory note, only for durable preferences, people, or tag habits.",
      parameters: {
        type: "object",
        additionalProperties: false,
        required: ["note"],
        properties: {
          note: { type: "string" },
        },
      },
    },
  },
];
