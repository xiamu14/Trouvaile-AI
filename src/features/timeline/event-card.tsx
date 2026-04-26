import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Clock3Icon, Loader2Icon, Trash2Icon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { $deleteTimelineEvent } from "@/lib/events/functions";
import { UNKNOWN_GROUP_DISPLAY, UNKNOWN_GROUP_LABEL } from "@/lib/tags/constants";
import { DEFAULT_MOOD_TAG_COLOR, DEFAULT_MOOD_TAG_COLORS } from "@/lib/tags/constants";
import { cn } from "@/lib/utils";

import type { TimelineEvent } from "./types";

export function EventCard({
  event,
  showDateLabel,
}: {
  event: TimelineEvent;
  showDateLabel: boolean;
}) {
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isClosingDeleteConfirm, setIsClosingDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const deleteTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const confirmPopoverRef = useRef<HTMLDivElement | null>(null);
  const deleteButtonRef = useRef<HTMLButtonElement | null>(null);
  const queryClient = useQueryClient();
  const deleteMutation = useMutation({
    mutationFn: () => $deleteTimelineEvent({ data: { eventId: event.id } }),
    onSuccess: async (result) => {
      setIsConfirmingDelete(false);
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

  useEffect(() => {
    return () => {
      if (deleteTimerRef.current) {
        window.clearTimeout(deleteTimerRef.current);
      }
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isConfirmingDelete) {
      return;
    }

    function handlePointerDown(event: PointerEvent) {
      const target = event.target;

      if (!(target instanceof Node)) {
        return;
      }

      if (
        confirmPopoverRef.current?.contains(target) ||
        deleteButtonRef.current?.contains(target)
      ) {
        return;
      }

      closeDeleteConfirm();
    }

    window.addEventListener("pointerdown", handlePointerDown);

    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [isConfirmingDelete]);

  function openDeleteConfirm() {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
    }
    setIsClosingDeleteConfirm(false);
    setIsConfirmingDelete(true);
  }

  function closeDeleteConfirm() {
    if (prefersReducedMotion()) {
      setIsConfirmingDelete(false);
      setIsClosingDeleteConfirm(false);
      return;
    }

    setIsClosingDeleteConfirm(true);
    closeTimerRef.current = window.setTimeout(() => {
      setIsConfirmingDelete(false);
      setIsClosingDeleteConfirm(false);
    }, 120);
  }

  function confirmDelete() {
    setIsClosingDeleteConfirm(true);
    setIsDeleting(true);
    deleteTimerRef.current = window.setTimeout(
      () => {
        deleteMutation.mutate();
      },
      prefersReducedMotion() ? 0 : 120,
    );
  }

  return (
    <article
      data-event-id={event.id}
      className={cn(
        "group relative z-0 flex w-fit max-w-[14.75rem] min-w-[12.5rem] flex-none snap-center flex-col pt-9 will-change-transform",
        isConfirmingDelete && "z-30",
        isDeleting &&
          "pointer-events-none [animation:timeline-card-delete_140ms_cubic-bezier(0.4,0,1,1)_forwards]",
      )}
    >
      <div className="absolute top-0 left-1/2 h-9 w-px -translate-x-1/2 bg-border" />
      <div
        className={[
          "absolute top-0 left-1/2 size-3.5 -translate-x-1/2 rounded-full border-[3px] border-background",
          "bg-aura shadow-[0_0_0_5px_oklch(0.75_0.13_276_/_0.18)]",
        ].join(" ")}
      />
      {showDateLabel ? (
        <div className="absolute top-[-2.6rem] left-1/2 -translate-x-1/2 rounded-full border border-border/60 bg-card px-3 py-1 text-xs font-semibold text-muted-foreground shadow-sm">
          {formatDateLabel(event.localDate)}
        </div>
      ) : null}

      <div className="relative rounded-[1rem] border border-[#fff] bg-card/90 p-4 shadow-[0_12px_38px_oklch(0.42_0.06_286_/_0.1)] backdrop-blur transition duration-300 group-hover:-translate-y-1 group-hover:shadow-[0_18px_50px_oklch(0.42_0.08_286_/_0.15)]">
        <div className="mb-2.5 flex items-center justify-between gap-3">
          <Badge tone="aura" className="h-6 border-none px-2.5 text-[12px] shadow-none">
            {formatGroupLabel(event.groupLabel)}
          </Badge>
          <div className="relative">
            <button
              ref={deleteButtonRef}
              type="button"
              aria-label="删除记录"
              className={cn(
                "grid size-6 place-items-center rounded-full text-muted-foreground opacity-0 transition group-hover:opacity-100 hover:bg-destructive/10 hover:text-destructive focus-visible:ring-3 focus-visible:ring-ring/20 focus-visible:outline-none",
                isConfirmingDelete && "bg-destructive/10 text-destructive opacity-100",
              )}
              disabled={deleteMutation.isPending || isDeleting}
              onClick={openDeleteConfirm}
            >
              <Trash2Icon className="size-3.5" />
            </button>

            {isConfirmingDelete ? (
              <div
                ref={confirmPopoverRef}
                className={cn(
                  "absolute top-full left-0 z-20 mt-2 w-56 origin-top-left rounded-[1rem] border border-[#fff] bg-popover p-3 text-popover-foreground shadow-[0_18px_52px_oklch(0.42_0.06_286_/_0.18)]",
                  isClosingDeleteConfirm
                    ? "[animation:confirm-popover-out_120ms_cubic-bezier(0.4,0,1,1)_forwards]"
                    : "[animation:confirm-popover-in_180ms_cubic-bezier(0.16,1,0.3,1)_both]",
                )}
              >
                <p className="text-base font-semibold">删除事件？</p>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  删除后，这一刻就不再留在时间轴里。
                </p>
                <div className="mt-4 h-px bg-linear-to-r from-transparent via-border/80 to-transparent" />
                <div className="mt-4 flex justify-end gap-2 text-xs font-semibold">
                  <button
                    type="button"
                    className="rounded-md px-2 py-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/20 focus-visible:outline-none"
                    disabled={deleteMutation.isPending || isDeleting}
                    onClick={closeDeleteConfirm}
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    className="inline-flex items-center justify-center gap-1 rounded-md bg-destructive px-2.5 py-1.5 text-primary-foreground shadow-sm transition hover:bg-destructive/90 focus-visible:ring-3 focus-visible:ring-ring/20 focus-visible:outline-none"
                    disabled={deleteMutation.isPending || isDeleting}
                    onClick={confirmDelete}
                  >
                    {deleteMutation.isPending || isDeleting ? (
                      <Loader2Icon className="size-3 animate-spin" />
                    ) : null}
                    删除
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>

        <p className="flex min-h-16 max-w-[12.75rem] items-center text-base leading-6 tracking-normal text-card-foreground">
          {event.content}
        </p>

        <div className="mt-4 h-px bg-linear-to-r from-transparent via-border/80 to-transparent" />

        <div className="flex items-center justify-between gap-3 pt-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <Clock3Icon className="size-3.5" />
            {event.localTime ?? "--:--"}
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <span
              aria-hidden="true"
              className="h-[0.8rem] w-[0.3rem] rounded-full"
              style={getMoodMarkerStyle(event.moodLabel)}
            />
            {event.moodLabel ?? "平静"}
          </span>
        </div>
      </div>
    </article>
  );
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function formatGroupLabel(groupLabel: string | null) {
  return groupLabel === UNKNOWN_GROUP_LABEL || !groupLabel ? UNKNOWN_GROUP_DISPLAY : groupLabel;
}

function formatDateLabel(localDate: string) {
  const [, month, day] = localDate.split("-");
  return `${Number(month)}月${Number(day)}日`;
}

function getMoodMarkerStyle(moodLabel: string | null) {
  const color =
    DEFAULT_MOOD_TAG_COLORS[moodLabel as keyof typeof DEFAULT_MOOD_TAG_COLORS] ??
    DEFAULT_MOOD_TAG_COLOR;

  return {
    backgroundColor: color,
  };
}
