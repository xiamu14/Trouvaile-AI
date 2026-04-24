import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpIcon, Loader2Icon, LockIcon } from "lucide-react";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogIconClose, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { $getChatBootstrap } from "@/lib/chat/functions";
import { $sendChatMessage } from "@/lib/events/functions";
import { cn } from "@/lib/utils";

interface ChatMessage {
  id: string;
  role: string;
  content: string;
  createdAt: string;
}

export function AiChatModal({
  selectedMonth,
  timezone,
}: {
  selectedMonth: string;
  timezone: string;
  onDone: () => void;
}) {
  const [value, setValue] = useState("");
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
  const suggestions = bootstrapQuery.data?.suggestions ?? [];

  const mutation = useMutation({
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

  async function submit(message = value) {
    const trimmed = message.trim();
    if (!trimmed || mutation.isPending) {
      return;
    }

    setValue("");
    await mutation.mutateAsync(trimmed);
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-28 z-50 px-6 md:bottom-[8.5rem]">
      <div className="mx-auto flex w-full max-w-7xl justify-end">
        <DialogPrimitive.Popup
          className={cn(
            "pointer-events-auto grid h-[min(640px,calc(100svh-8rem))] w-[min(440px,calc(100vw-3rem))] grid-rows-[auto_1fr_auto] overflow-hidden rounded-[1.5rem] border border-border/70 bg-popover text-popover-foreground shadow-[0_28px_90px_oklch(0.28_0.05_286_/_0.22)] transition-[opacity,transform] duration-200 outline-none data-[ending-style]:translate-y-2 data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0 data-[starting-style]:translate-y-2 data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0",
          )}
        >
          <header className="flex items-center justify-between gap-3 px-5 py-4">
            <div className="flex items-center gap-3">
              <DialogTitle className="font-display text-sm font-semibold text-aura-foreground italic">
                Trouvaile AI
              </DialogTitle>
              <Badge tone="quiet">
                <LockIcon className="size-3" />
                Private
              </Badge>
            </div>
            <div className="flex items-center gap-2">
              <DialogIconClose className="size-6" iconClassName="size-3" />
            </div>
          </header>

          <section className="overflow-y-auto px-5 pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <DialogDescription className="sr-only">
              输入自然语言，让 AI 帮你记录、筛选和整理生活事件。
            </DialogDescription>

            {mutation.isPending ? (
              <div className="flex items-center gap-3 py-4 text-sm text-muted-foreground">
                <span className="grid size-7 place-items-center rounded-full border border-aura/40 bg-lilac text-aura-foreground">
                  <Loader2Icon className="size-4 animate-spin" />
                </span>
                <span>Writing to timeline...</span>
              </div>
            ) : null}

            <div className="mx-auto max-w-sm space-y-4 pt-2">
              {visibleMessages.map((message) => (
                <div
                  key={message.id}
                  className={message.role === "user" ? "flex justify-end" : "flex justify-start"}
                >
                  <div
                    className={[
                      "max-w-[86%] rounded-[1.15rem] px-4 py-2.5 text-sm leading-6",
                      message.role === "user"
                        ? "bg-primary text-primary-foreground"
                        : "border border-border/70 bg-card text-card-foreground",
                    ].join(" ")}
                  >
                    {message.content}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <form
            className="px-5 pb-4"
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            <div className="rounded-[1.125rem] border border-border/80 bg-card p-1 shadow-[0_12px_40px_oklch(0.35_0.05_286_/_0.1)]">
              <Textarea
                value={value}
                onChange={(event) => setValue(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) {
                    return;
                  }

                  event.preventDefault();
                  submit();
                }}
                placeholder="Ask AI anything"
                className="min-h-11 resize-none rounded-[0.875rem] border-transparent bg-transparent px-3 py-2 text-sm shadow-none focus-visible:border-transparent focus-visible:ring-0"
              />
              <div className="flex items-end justify-between gap-2 px-1 pb-1">
                {suggestions.length ? (
                  <div className="flex min-w-0 flex-wrap justify-start gap-1.5">
                    {suggestions.map((suggestion) => (
                      <button
                        key={suggestion}
                        className="rounded-full border border-border/70 bg-card px-2.5 py-1 text-left text-xs font-medium text-muted-foreground transition hover:bg-lilac hover:text-lilac-foreground focus-visible:ring-3 focus-visible:ring-ring/20 focus-visible:outline-none"
                        onClick={() => submit(suggestion)}
                        type="button"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span />
                )}
                <Button
                  type="submit"
                  size="icon-sm"
                  disabled={!value.trim() || mutation.isPending}
                  aria-label="Send"
                >
                  {mutation.isPending ? <Loader2Icon className="animate-spin" /> : <ArrowUpIcon />}
                </Button>
              </div>
            </div>
          </form>
        </DialogPrimitive.Popup>
      </div>
    </div>
  );
}
