import { Clock3Icon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { getWeekday } from "@/lib/events/date";

import type { TimelineEvent } from "./types";

export function EventCard({ event, index }: { event: TimelineEvent; index: number }) {
  const weekday = getWeekday(event.localDate);
  const showDateLabel = weekday === 1 || index === 0;

  return (
    <article className="group relative flex min-w-[15.75rem] snap-center flex-col pt-7 md:min-w-[16.75rem]">
      <div className="absolute top-0 left-1/2 h-7 w-px -translate-x-1/2 bg-border" />
      <div
        className={[
          "absolute top-0 left-1/2 size-3.5 -translate-x-1/2 rounded-full border-[3px] border-background",
          "bg-aura shadow-[0_0_0_5px_oklch(0.75_0.13_276_/_0.18)]",
        ].join(" ")}
      />
      {showDateLabel ? (
        <div className="absolute top-[-2.2rem] left-1/2 -translate-x-1/2 rounded-full border border-border/60 bg-card px-3 py-1 text-xs font-semibold text-muted-foreground shadow-sm">
          {formatDateLabel(event.localDate)}
        </div>
      ) : null}

      <div className="relative rounded-[1rem] border border-border/70 bg-card/90 p-4 shadow-[0_12px_38px_oklch(0.42_0.06_286_/_0.1)] backdrop-blur transition duration-300 group-hover:-translate-y-1 group-hover:shadow-[0_18px_50px_oklch(0.42_0.08_286_/_0.15)]">
        <div className="mb-2.5 flex items-center justify-between gap-3">
          <Badge tone="aura">{event.groupLabel ?? "生活"}</Badge>
        </div>

        <p className="min-h-16 text-base leading-6 font-semibold tracking-normal text-card-foreground">
          {event.content}
        </p>

        <div className="mt-4 h-px bg-linear-to-r from-transparent via-border/80 to-transparent" />

        <div className="flex items-center justify-between gap-3 pt-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <Clock3Icon className="size-3.5" />
            {event.localTime ?? "--:--"}
          </span>
          <Badge tone="quiet">{event.moodLabel ?? "平静"}</Badge>
        </div>
      </div>
    </article>
  );
}

function formatDateLabel(localDate: string) {
  const [, month, day] = localDate.split("-");
  return `${Number(month)}月${Number(day)}日`;
}
