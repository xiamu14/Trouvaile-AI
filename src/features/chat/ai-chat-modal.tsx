import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpIcon, ListIcon, PlusIcon, SearchIcon, XIcon, ZapIcon } from "lucide-react";
import { Fragment, useLayoutEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { DialogDescription, DialogIconClose, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  $createGroupTagCommand,
  $getChatBootstrap,
  $runTimelineCommand,
} from "@/lib/chat/functions";
import { $sendChatMessage } from "@/lib/events/functions";
import { cn } from "@/lib/utils";

interface ChatMessage {
  id: string;
  role: string;
  content: string;
  metadata?: unknown;
  createdAt: string;
}

interface PendingDeleteAction {
  type: "delete_event";
  eventId: string;
}

type PendingDeleteStatus = "deleted" | "cancelled" | "missing";
type CommandMode = "idle" | "picker" | "new-tag" | "search-tag";

interface CommandTagOption {
  type: "group" | "mood";
  label: string;
  value: string;
}

const COMMANDS = [
  {
    id: "new-tag",
    label: "/new tag",
    description: "新建分组标签",
    icon: PlusIcon,
  },
  {
    id: "search-tag",
    label: "/search tag",
    description: "按分组或情绪查看",
    icon: SearchIcon,
  },
  {
    id: "all-events",
    label: "/all events",
    description: "查看全部事件",
    icon: ListIcon,
  },
] as const;

export function AiChatModal({
  selectedMonth,
  timezone,
  onApplyTimelineFilters,
}: {
  selectedMonth: string;
  timezone: string;
  onDone: () => void;
  onApplyTimelineFilters: (filters: { groupLabels: string[]; moodLabels: string[] }) => void;
}) {
  const [value, setValue] = useState("");
  const [commandMode, setCommandMode] = useState<CommandMode>("idle");
  const historyRef = useRef<HTMLElement>(null);
  const commandSurfaceRef = useRef<HTMLDivElement>(null);
  const optimisticMessageIdRef = useRef(0);
  const contextKey = `${selectedMonth}:${timezone}`;
  const [localMessages, setLocalMessages] = useState<{
    contextKey: string;
    messages: ChatMessage[];
  } | null>(null);
  const queryClient = useQueryClient();
  const bootstrapQuery = useQuery({
    queryKey: ["chat-bootstrap", selectedMonth, timezone],
    queryFn: () => $getChatBootstrap({ data: { selectedMonth, timezone } }),
  });
  const scopedMessages = localMessages?.contextKey === contextKey ? localMessages.messages : [];
  const visibleMessages = scopedMessages.length
    ? scopedMessages
    : (bootstrapQuery.data?.messages ?? []).length
      ? (bootstrapQuery.data?.messages ?? [])
      : [
          {
            id: `${selectedMonth}-empty`,
            role: "assistant",
            content: "这个月，有什么想留下？",
            createdAt: new Date().toISOString(),
          },
        ];
  const chatMutation = useMutation({
    mutationFn: (message: string) =>
      $sendChatMessage({ data: { message, selectedMonth, timezone } }),
    onSuccess: async (result) => {
      setLocalMessages({ contextKey, messages: result.messages });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["timeline"] }),
        queryClient.invalidateQueries({ queryKey: ["chat-bootstrap"] }),
        ...result.timelineInvalidation.months.map((month) =>
          queryClient.invalidateQueries({
            predicate: (query) => JSON.stringify(query.queryKey).includes(month),
          }),
        ),
      ]);
    },
  });
  const createTagMutation = useMutation({
    mutationFn: (name: string) =>
      $createGroupTagCommand({ data: { name, selectedMonth, timezone } }),
    onSuccess: async (result) => {
      setLocalMessages({ contextKey, messages: result.messages });
      resetCommandInput();
      await queryClient.invalidateQueries({ queryKey: ["chat-bootstrap"] });
    },
  });
  const timelineCommandMutation = useMutation({
    mutationFn: (data: { command: "search_tag" | "all_events"; tag?: CommandTagOption }) =>
      $runTimelineCommand({ data: { ...data, selectedMonth, timezone } }),
    onSuccess: async (result) => {
      setLocalMessages({ contextKey, messages: result.messages });
      onApplyTimelineFilters(result.filters);
      resetCommandInput();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["timeline"] }),
        queryClient.invalidateQueries({ queryKey: ["chat-bootstrap"] }),
      ]);
    },
  });
  const isPending =
    chatMutation.isPending || createTagMutation.isPending || timelineCommandMutation.isPending;
  const historyScrollKey = `${contextKey}:${visibleMessages.at(-1)?.id ?? "empty"}:${isPending ? "pending" : "idle"}`;
  const commandData = bootstrapQuery.data?.commandData;
  const activeCommand = COMMANDS.find((command) => command.id === commandMode);
  const commandSearch = commandMode === "picker" && value.startsWith("/") ? value.slice(1) : value;
  const filteredCommands = COMMANDS.filter(
    (command) =>
      command.label.includes(commandSearch.trim()) ||
      command.description.includes(commandSearch.trim()),
  );
  const filteredSearchTags = (commandData?.searchTags ?? []).filter((tag) =>
    tag.label.includes(value.trim()),
  );

  useLayoutEffect(() => {
    const history = historyRef.current;
    if (!history) {
      return;
    }

    history.scrollTo({
      top: history.scrollHeight,
      behavior: "instant",
    });
  }, [historyScrollKey]);

  useLayoutEffect(() => {
    if (commandMode === "idle") {
      return;
    }

    function handlePointerDown(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node) || commandSurfaceRef.current?.contains(target)) {
        return;
      }

      resetCommandInput();
    }

    document.addEventListener("pointerdown", handlePointerDown);

    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [commandMode]);

  async function submit(message = value) {
    const trimmed = message.trim();
    if (!trimmed || isPending) {
      return;
    }

    if (commandMode === "picker") {
      await selectCommand(filteredCommands[0]?.id);
      return;
    }

    if (commandMode === "new-tag") {
      await createTagMutation.mutateAsync(trimmed);
      return;
    }

    if (commandMode === "search-tag") {
      await selectSearchTag(filteredSearchTags[0]);
      return;
    }

    setValue("");
    appendOptimisticUserMessage(trimmed);
    await chatMutation.mutateAsync(trimmed);
  }

  function handleInputChange(nextValue: string) {
    setValue(nextValue);

    if (nextValue.startsWith("/") && commandMode === "idle") {
      setCommandMode("picker");
      return;
    }

    if (!nextValue.startsWith("/") && commandMode === "picker") {
      setCommandMode("idle");
    }
  }

  function appendOptimisticUserMessage(message: string) {
    const baseMessages = scopedMessages.length
      ? scopedMessages
      : (bootstrapQuery.data?.messages ?? []).length
        ? (bootstrapQuery.data?.messages ?? [])
        : [];

    setLocalMessages({
      contextKey,
      messages: [
        ...baseMessages,
        {
          id: `optimistic-${optimisticMessageIdRef.current}`,
          role: "user",
          content: message,
          createdAt: new Date().toISOString(),
        },
      ],
    });
    optimisticMessageIdRef.current += 1;
  }

  async function selectCommand(commandId: (typeof COMMANDS)[number]["id"] | undefined) {
    if (!commandId || isPending) {
      return;
    }

    if (commandId === "new-tag") {
      setCommandMode("new-tag");
      setValue("");
      return;
    }

    if (commandId === "search-tag") {
      setCommandMode("search-tag");
      setValue("");
      return;
    }

    await timelineCommandMutation.mutateAsync({ command: "all_events" });
  }

  async function selectSearchTag(tag: CommandTagOption | undefined) {
    if (!tag || isPending) {
      return;
    }

    await timelineCommandMutation.mutateAsync({ command: "search_tag", tag });
  }

  function resetCommandInput() {
    setValue("");
    setCommandMode("idle");
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-28 z-50 px-6 md:bottom-[8.5rem]">
      <div className="mx-auto flex w-full max-w-7xl justify-end">
        <DialogPrimitive.Popup
          className={cn(
            "pointer-events-auto grid h-[min(640px,calc(100svh-8rem))] w-[min(440px,calc(100vw-3rem))] grid-rows-[auto_1fr_auto] overflow-hidden rounded-[1.5rem] border border-[#fff] bg-popover text-popover-foreground shadow-[0_28px_90px_oklch(0.28_0.05_286_/_0.22)] transition-[opacity,transform] duration-200 outline-none data-[ending-style]:translate-y-2 data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0 data-[starting-style]:translate-y-2 data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0",
          )}
        >
          <header className="flex items-center justify-between gap-3 px-5 py-4">
            <div className="flex items-center gap-3">
              <DialogTitle className="font-display text-sm font-semibold text-aura-foreground italic">
                Trouvaile AI
              </DialogTitle>
            </div>
            <div className="flex items-center gap-2">
              <DialogIconClose className="size-6" iconClassName="size-3" />
            </div>
          </header>

          <section
            ref={historyRef}
            className="overflow-y-auto px-5 pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <DialogDescription className="sr-only">
              输入自然语言，让 AI 帮你记录、筛选和整理生活事件。
            </DialogDescription>

            <div className="mx-auto max-w-sm space-y-5 pt-2">
              {visibleMessages.map((message, index) => {
                const dateKey = formatMessageDateKey(message.createdAt, timezone);
                const previousDateKey = visibleMessages[index - 1]
                  ? formatMessageDateKey(visibleMessages[index - 1].createdAt, timezone)
                  : null;
                const showDateDivider = dateKey !== previousDateKey;
                const isUser = message.role === "user";
                const pendingDelete = isUser ? null : getPendingDeleteAction(message.metadata);
                const pendingDeleteStatus = pendingDelete
                  ? getPendingDeleteStatus(visibleMessages, pendingDelete, index)
                  : null;

                return (
                  <Fragment key={message.id}>
                    {showDateDivider ? (
                      <div className="flex items-center gap-3 py-1 text-[0.68rem] font-medium text-muted-foreground">
                        <span className="h-px flex-1 bg-gradient-to-r from-transparent via-border to-border/20" />
                        <span>{formatMessageDateLabel(message.createdAt, timezone)}</span>
                        <span className="h-px flex-1 bg-gradient-to-l from-transparent via-border to-border/20" />
                      </div>
                    ) : null}
                    <div className={isUser ? "flex justify-end" : "flex justify-start"}>
                      <div className={cn("flex max-w-[88%] flex-col", isUser && "items-end")}>
                        <div
                          className={cn(
                            "text-sm leading-6",
                            isUser
                              ? "rounded-[1rem] bg-muted px-3.5 py-2 text-foreground"
                              : "px-1 py-0.5 text-card-foreground",
                            pendingDelete &&
                              "rounded-[0.85rem] border border-[#fff] bg-card px-3.5 py-2 pb-2 shadow-[0_10px_32px_oklch(0.42_0.05_286_/_0.06)]",
                          )}
                        >
                          <p className="whitespace-pre-wrap">{message.content}</p>
                          {pendingDelete ? (
                            <>
                              <div className="mt-3 h-px bg-linear-to-r from-transparent via-border/80 to-transparent" />
                              {pendingDeleteStatus ? (
                                <div className="flex justify-end pt-2 text-xs font-medium text-muted-foreground">
                                  {formatPendingDeleteStatus(pendingDeleteStatus)}
                                </div>
                              ) : (
                                <div className="flex justify-end gap-3 pt-2 text-xs font-medium">
                                  <button
                                    type="button"
                                    className="text-muted-foreground transition hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/20 focus-visible:outline-none"
                                    disabled={isPending}
                                    onClick={() => submit("取消")}
                                  >
                                    取消
                                  </button>
                                  <button
                                    type="button"
                                    className="text-destructive transition hover:text-destructive/80 focus-visible:ring-3 focus-visible:ring-ring/20 focus-visible:outline-none"
                                    disabled={isPending}
                                    onClick={() => submit("确认删除")}
                                  >
                                    删除
                                  </button>
                                </div>
                              )}
                            </>
                          ) : null}
                        </div>
                        <span className="mt-1.5 px-1 text-[0.66rem] leading-none text-muted-foreground/60">
                          {formatMessageTime(message.createdAt, timezone)}
                        </span>
                      </div>
                    </div>
                  </Fragment>
                );
              })}

              {isPending ? (
                <div className="flex items-center gap-2 py-1 text-sm text-muted-foreground">
                  <span className="relative grid size-4 place-items-center">
                    <span className="writing-spinner-plane writing-spinner-plane-orbit absolute inset-0">
                      <span className="block size-full rounded-full bg-popover/90" />
                    </span>
                    <span className="writing-spinner-plane writing-spinner-plane-rose absolute inset-[2px]">
                      <span className="block size-full rounded-full bg-popover/90" />
                    </span>
                  </span>
                  <span>Writing to timeline...</span>
                </div>
              ) : null}
            </div>
          </section>

          <form
            className="px-5 pb-4"
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            <div
              ref={commandSurfaceRef}
              className="rounded-[1.125rem] border border-[#fff] bg-card p-1 shadow-[0_12px_40px_oklch(0.35_0.05_286_/_0.1)]"
            >
              <div className="relative">
                {commandMode === "picker" ? (
                  <div className="absolute right-0 bottom-[calc(100%+0.5rem)] left-0 z-10 [animation:confirm-popover-in_180ms_cubic-bezier(0.16,1,0.3,1)_both] overflow-hidden rounded-[0.75rem] border border-[#fff] bg-popover p-1.5 text-popover-foreground shadow-[0_18px_52px_oklch(0.42_0.06_286_/_0.16)]">
                    <div>
                      {filteredCommands.map((command) => {
                        const Icon = command.icon;
                        return (
                          <button
                            key={command.id}
                            type="button"
                            className="flex w-full items-center gap-2 rounded-[0.5rem] px-2.5 py-2 text-left transition hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/20 focus-visible:outline-none"
                            onClick={() => selectCommand(command.id)}
                          >
                            <span className="grid size-4 flex-none place-items-center text-muted-foreground">
                              <Icon className="size-4" />
                            </span>
                            <span className="min-w-0 text-sm leading-5">
                              <span className="font-semibold">
                                {formatCommandChipLabel(command.label)}
                              </span>
                              <span className="ml-1.5 text-muted-foreground">
                                {command.description}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                {commandMode === "search-tag" ? (
                  <div className="absolute right-0 bottom-[calc(100%+0.5rem)] left-0 z-10 [animation:confirm-popover-in_180ms_cubic-bezier(0.16,1,0.3,1)_both] overflow-hidden rounded-[0.75rem] border border-[#fff] bg-popover p-1.5 text-popover-foreground shadow-[0_18px_52px_oklch(0.42_0.06_286_/_0.16)]">
                    <div className="max-h-56 space-y-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                      {filteredSearchTags.map((tag) => (
                        <button
                          key={`${tag.type}:${tag.value}`}
                          type="button"
                          className="flex w-full items-center justify-between gap-3 rounded-[0.75rem] px-3 py-2 text-left transition hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/20 focus-visible:outline-none"
                          onClick={() => selectSearchTag(tag)}
                        >
                          <span className="text-sm font-semibold">{tag.label}</span>
                          <span className="text-[0.68rem] font-medium text-muted-foreground">
                            {tag.type === "group" ? "分组" : "情绪"}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                {activeCommand && (commandMode === "new-tag" || commandMode === "search-tag") ? (
                  <div className="flex px-2 pt-2">
                    <CommandChip command={activeCommand} onRemove={resetCommandInput} />
                  </div>
                ) : null}

                <Textarea
                  value={value}
                  onPointerDown={() => {
                    if (commandMode === "picker") {
                      resetCommandInput();
                    }
                  }}
                  onChange={(event) => handleInputChange(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape" && commandMode !== "idle") {
                      event.preventDefault();
                      resetCommandInput();
                      return;
                    }

                    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) {
                      return;
                    }

                    event.preventDefault();
                    submit();
                  }}
                  placeholder={getInputPlaceholder(commandMode)}
                  className="min-h-11 resize-none rounded-[0.875rem] border-transparent bg-transparent px-3 py-2 text-sm shadow-none focus-visible:border-transparent focus-visible:ring-0"
                />
              </div>
              <div className="flex items-end justify-between gap-2 px-1 pb-1">
                <button
                  type="button"
                  title="快捷操作 /"
                  aria-label="打开指令"
                  className={cn(
                    "grid size-8 place-items-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/20 focus-visible:outline-none",
                    commandMode === "picker" && "bg-muted text-foreground",
                  )}
                  disabled={isPending}
                  onClick={() => {
                    if (commandMode === "picker") {
                      resetCommandInput();
                      return;
                    }

                    setCommandMode("picker");
                    setValue("/");
                  }}
                >
                  <ZapIcon className="size-3.5" />
                </button>
                <Button
                  type="submit"
                  size="icon-sm"
                  disabled={!value.trim() || isPending}
                  aria-label="Send"
                >
                  <ArrowUpIcon />
                </Button>
              </div>
            </div>
          </form>
        </DialogPrimitive.Popup>
      </div>
    </div>
  );
}

function getPendingDeleteAction(metadata: unknown): PendingDeleteAction | null {
  if (!metadata || typeof metadata !== "object" || !("pendingAction" in metadata)) {
    return null;
  }

  const pendingAction = (metadata as { pendingAction?: unknown }).pendingAction;
  if (!pendingAction || typeof pendingAction !== "object") {
    return null;
  }

  const action = pendingAction as { type?: unknown; eventId?: unknown };
  if (action.type !== "delete_event" || typeof action.eventId !== "string") {
    return null;
  }

  return { type: "delete_event", eventId: action.eventId };
}

function getResolvedDeleteAction(metadata: unknown) {
  if (!metadata || typeof metadata !== "object" || !("resolvedPendingAction" in metadata)) {
    return null;
  }

  const resolvedPendingAction = (metadata as { resolvedPendingAction?: unknown })
    .resolvedPendingAction;
  if (!resolvedPendingAction || typeof resolvedPendingAction !== "object") {
    return null;
  }

  const action = resolvedPendingAction as { type?: unknown; eventId?: unknown };
  if (action.type !== "delete_event" || typeof action.eventId !== "string") {
    return null;
  }

  return { type: "delete_event" as const, eventId: action.eventId };
}

function getPendingDeleteStatus(
  messages: ChatMessage[],
  pendingDelete: PendingDeleteAction,
  currentIndex: number,
): PendingDeleteStatus | null {
  for (const message of messages.slice(currentIndex + 1)) {
    const resolvedAction = getResolvedDeleteAction(message.metadata);
    if (!resolvedAction || resolvedAction.eventId !== pendingDelete.eventId) {
      continue;
    }

    const status = getMetadataString(message.metadata, "pendingActionStatus");
    if (status === "deleted" || status === "cancelled" || status === "missing") {
      return status;
    }

    return "deleted";
  }

  return null;
}

function getMetadataString(metadata: unknown, key: string) {
  if (!metadata || typeof metadata !== "object") {
    return null;
  }

  const value = (metadata as Record<string, unknown>)[key];
  return typeof value === "string" ? value : null;
}

function formatPendingDeleteStatus(status: PendingDeleteStatus) {
  if (status === "cancelled") {
    return "已取消";
  }

  if (status === "missing") {
    return "已失效";
  }

  return "已删除";
}

function getInputPlaceholder(commandMode: CommandMode) {
  if (commandMode === "new-tag") {
    return "输入新的分组标签";
  }

  if (commandMode === "search-tag") {
    return "搜索分组或情绪标签";
  }

  if (commandMode === "picker") {
    return "选择一个指令";
  }

  return "Ask AI anything";
}

function CommandChip({
  command,
  onRemove,
}: {
  command: (typeof COMMANDS)[number];
  onRemove: () => void;
}) {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-lilac px-2.5 py-1 text-sm font-semibold text-lilac-foreground">
      <span className="truncate">{formatCommandChipLabel(command.label)}</span>
      <button
        type="button"
        aria-label="移除指令"
        className="ml-0.5 grid size-4 flex-none place-items-center rounded-full text-lilac-foreground/70 transition hover:bg-lilac-foreground/10 hover:text-lilac-foreground focus-visible:ring-3 focus-visible:ring-ring/20 focus-visible:outline-none"
        onClick={onRemove}
      >
        <XIcon className="size-3" />
      </button>
    </span>
  );
}

function formatCommandChipLabel(label: string) {
  return label.replace(/^\//, "");
}

function formatMessageDateKey(createdAt: string, timezone: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(createdAt));
}

function formatMessageDateLabel(createdAt: string, timezone: string) {
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: timezone,
    month: "numeric",
    day: "numeric",
    weekday: "short",
  }).formatToParts(new Date(createdAt));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));

  return `${values.month}.${values.day} ${values.weekday}`;
}

function formatMessageTime(createdAt: string, timezone: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(createdAt));
}
