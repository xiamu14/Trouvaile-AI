import "@tanstack/react-start/server-only";
import { z } from "zod";

import { env } from "@/env/server";
import { requestDeleteConfirmation } from "@/lib/agent/delete-confirmation";
import { detectIntent, getInvalidationMonth, parseCreateEvent } from "@/lib/agent/parser";
import type { AgentResponse } from "@/lib/agent/types";
import { addChatMessage, listMonthMessages } from "@/lib/chat/repository.server";
import { createEventSchema } from "@/lib/events/validators";
import { callMcpTool } from "@/lib/mcp/client";
import { DEFAULT_MOOD_TAGS, MAX_MOOD_TAGS } from "@/lib/tags/constants";

interface AgentRuntime {
  currentMessage: string;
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
      content: z.string().optional(),
      localDate: z.string(),
      localTime: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
  events: z.array(z.unknown()).optional(),
  filters: z.unknown().optional(),
  deleted: z.boolean().optional(),
});
const assistantAnswerSchema = z.object({
  answer: z.string().trim().min(1),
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
      if (!operations.length && detectIntent(runtime.currentMessage) === "create") {
        return createEventWithoutLlmTool(runtime);
      }

      const answer = cleanAssistantContent(assistantMessage.content) || "我处理好了。";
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
      const args = normalizeToolArguments(
        mappedName,
        parseToolArguments(toolCall.function.arguments),
        runtime,
      );

      if (mappedName === "events.delete") {
        const eventId = z.object({ eventId: z.string() }).parse(args).eventId;
        const eventResult = await callMcpTool({
          userId: runtime.userId,
          name: "events.get",
          arguments: { eventId },
        });
        const event = eventResultSchema.parse(eventResult.structuredContent).event;

        if (!event) {
          const answer = "没有找到这条记录。";
          await addChatMessage({
            userId: runtime.userId,
            threadId: runtime.threadId,
            role: "assistant",
            content: answer,
            metadata: { source: "openrouter" },
          });

          return {
            message: answer,
            operations,
            filters,
            timelineInvalidation: { months: Array.from(invalidationMonths) },
            messages: await listRuntimeMonthMessages(runtime),
          };
        }

        return requestDeleteConfirmation({
          userId: runtime.userId,
          threadId: runtime.threadId,
          selectedMonth: runtime.selectedMonth,
          timezone: runtime.timezone,
          event,
        });
      }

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

async function createEventWithoutLlmTool(runtime: AgentRuntime): Promise<AgentResponse> {
  const eventInput = parseCreateEvent(runtime.currentMessage, runtime.timezone);
  const result = await callMcpTool({
    userId: runtime.userId,
    name: "events.create",
    arguments: eventInput,
  });
  const structured = eventResultSchema.parse(result.structuredContent);
  const eventId = structured.event?.id;
  const localDate = structured.event?.localDate ?? eventInput.localDate;
  const answer = `已记录。${eventInput.content}。`;

  await addChatMessage({
    userId: runtime.userId,
    threadId: runtime.threadId,
    role: "assistant",
    content: answer,
    metadata: {
      source: "server-tool-fallback",
      operations: eventId ? [{ type: "events_create", eventId }] : [],
    },
  });

  return {
    message: answer,
    operations: eventId ? [{ type: "events_create", eventId }] : [],
    timelineInvalidation: { months: [getInvalidationMonth(localDate)] },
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
      response_format: { type: "json_object" },
      temperature: 0.1,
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

function normalizeToolArguments(name: string, args: unknown, runtime: AgentRuntime) {
  if (name !== "events.create") {
    return args;
  }

  const parsed = createEventSchema.safeParse(args);
  if (!parsed.success || hasExplicitTime(runtime.currentMessage)) {
    return args;
  }

  const fallback = parseCreateEvent(runtime.currentMessage, runtime.timezone);

  return {
    ...parsed.data,
    occurredAt: fallback.occurredAt,
    localDate: fallback.localDate,
    localTime: fallback.localTime,
    timezone: fallback.timezone,
  };
}

function hasExplicitTime(message: string) {
  return /(凌晨|早上|上午|中午|下午|晚上)\s*\d{1,2}|\d{1,2}\s*[:：点]\s*\d{0,2}/.test(message);
}

function cleanAssistantContent(content: string | null | undefined) {
  const cleaned = (content ?? "")
    .trim()
    .replace(/^```(?:json)?/u, "")
    .replace(/```$/u, "")
    .replace(/^(?:thought|reasoning|analysis)\s*[:：]?\s*/iu, "")
    .replace(/^<\s*(?:channel|final|answer|assistant)\s*>\s*/iu, "")
    .replace(/^<\s*\/\s*(?:channel|final|answer|assistant)\s*>\s*/iu, "")
    .trim();

  try {
    const parsed = assistantAnswerSchema.safeParse(JSON.parse(cleaned));
    if (parsed.success) {
      return parsed.data.answer.trim();
    }
  } catch {
    // Keep accepting plain text while older models or fallback paths are still in flight.
  }

  return cleaned;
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
没有成功调用 tool 前，不能回复“已记录”“已删除”“已更新”或类似成功文案。
你不能输出 SQL，也不能要求用户手动操作数据库。
记录事件时，保留用户原话里的生活感，但保持简洁。
分组标签由服务端根据用户已有标签匹配，不要创建或自由发挥新的分组标签。
情绪标签优先从内置标签中选择：${DEFAULT_MOOD_TAGS.join("、")}。
不要只看显式情绪词，也要根据事件含义推断情绪。例如：完成、上线、封版、通过、解决问题通常是“成就感”；休息、散步、轻松聊天通常是“放松”；等待、准备、计划通常是“期待”。
如果内置标签明显不够准确，可以提出新情绪标签，但必须不超过 4 个中文字符，并给出 moodConfidence。只有 moodConfidence >= 0.85 时服务端才会保存新标签；用户最多保留 ${MAX_MOOD_TAGS} 个情绪标签。
所有日期必须转成具体日期；用户没有明确说几点时，不要从文本里的普通数字、版本号或编号推断时间。用户说“这个月”“本月”时，优先理解为当前正在查看的时间轴月份 ${selectedMonth}。
删除和批量修改要谨慎。找不到唯一事件时，先让用户补充日期、时间或关键词。
回答使用简洁中文。
当你不调用 tool、需要回复用户时，必须只返回严格 JSON：{"answer":"给用户看的简洁中文回复"}。
answer 里只能放用户可见文案，不要包含 thought、reasoning、analysis、<channel>、<final>、Markdown 代码块、内部思考或任何过程标签。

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
          moodLabel: {
            type: ["string", "null"],
            description: `Prefer one of: ${DEFAULT_MOOD_TAGS.join(", ")}. If using a new label, set moodConfidence >= 0.85.`,
          },
          moodConfidence: {
            type: "number",
            description:
              "0-1 confidence for the mood label. Required when moodLabel is a new label.",
          },
          isNewMoodLabel: {
            type: "boolean",
            description: "Whether moodLabel is not in the built-in mood label set.",
          },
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
              moodLabel: {
                type: ["string", "null"],
                description: `Prefer one of: ${DEFAULT_MOOD_TAGS.join(", ")}.`,
              },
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
