import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { authMiddleware } from "@/lib/auth/middleware";
import {
  addChatMessage,
  getOrCreateDefaultThread,
  listMonthMessages,
} from "@/lib/chat/repository.server";
import {
  UNKNOWN_GROUP_DISPLAY,
  createGroupTag,
  ensureDefaultGroupTags,
  listSearchTagOptions,
} from "@/lib/tags/repository.server";

const chatBootstrapSchema = z.object({
  selectedMonth: z.string().regex(/^\d{4}-\d{2}$/),
  timezone: z.string().trim().min(1).default("Asia/Shanghai"),
});
const commandContextSchema = chatBootstrapSchema;
const createGroupTagCommandSchema = commandContextSchema.extend({
  name: z.string().trim().min(1).max(24),
});
const runTimelineCommandSchema = commandContextSchema.extend({
  command: z.enum(["search_tag", "all_events"]),
  tag: z
    .object({
      type: z.enum(["group", "mood"]),
      label: z.string().trim().min(1),
      value: z.string().trim().min(1),
    })
    .optional(),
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
    const [groupTags, searchTags] = await Promise.all([
      ensureDefaultGroupTags(context.user.id),
      listSearchTagOptions(context.user.id),
    ]);

    return { messages, commandData: { groupTags, searchTags } };
  });

export const $createGroupTagCommand = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator(createGroupTagCommandSchema)
  .handler(async ({ context, data }) => {
    const thread = await getOrCreateDefaultThread(context.user.id);
    const result = await createGroupTag(context.user.id, data.name);
    const answer = result.created
      ? `已添加分组：${result.tag.name}`
      : `已有这个分组：${result.tag.name}`;

    await addChatMessage({
      userId: context.user.id,
      threadId: thread.id,
      role: "assistant",
      content: answer,
      metadata: { source: "command", command: "new_tag", tag: result.tag.name },
    });

    return {
      message: answer,
      commandData: {
        groupTags: result.tags,
        searchTags: await listSearchTagOptions(context.user.id),
      },
      messages: await listMonthMessages({
        month: data.selectedMonth,
        userId: context.user.id,
        threadId: thread.id,
        timezone: data.timezone,
      }),
    };
  });

export const $runTimelineCommand = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator(runTimelineCommandSchema)
  .handler(async ({ context, data }) => {
    const thread = await getOrCreateDefaultThread(context.user.id);
    const filters =
      data.command === "search_tag" && data.tag
        ? {
            groupLabels: data.tag.type === "group" ? [data.tag.value] : [],
            moodLabels: data.tag.type === "mood" ? [data.tag.value] : [],
          }
        : { groupLabels: [], moodLabels: [] };
    const answer =
      data.command === "search_tag" && data.tag
        ? `正在查看：${formatTagLabel(data.tag.label)}`
        : "正在查看全部事件。";

    await addChatMessage({
      userId: context.user.id,
      threadId: thread.id,
      role: "assistant",
      content: answer,
      metadata: { source: "command", command: data.command, filters },
    });

    return {
      message: answer,
      filters,
      messages: await listMonthMessages({
        month: data.selectedMonth,
        userId: context.user.id,
        threadId: thread.id,
        timezone: data.timezone,
      }),
    };
  });

function formatTagLabel(label: string) {
  return label === "unknown" ? UNKNOWN_GROUP_DISPLAY : label;
}
