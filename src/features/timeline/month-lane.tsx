import { useSuspenseQuery } from "@tanstack/react-query";
import { SparklesIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { timelineQueryOptions } from "@/lib/events/queries";

import { EventCard } from "./event-card";

export function MonthLane({ month, timezone }: { month: string; timezone: string }) {
  const { data: events } = useSuspenseQuery(
    timelineQueryOptions({
      month,
      timezone,
      groupLabels: [],
      moodLabels: [],
    }),
  );

  return (
    <section className="relative flex min-h-[34rem] min-w-full snap-center flex-col justify-center overflow-visible px-6">
      <div className="pointer-events-none absolute top-1/2 right-0 left-0 h-px bg-border/80" />
      <div className="pointer-events-none absolute top-20 left-16 size-64 rounded-full border border-lilac/60 opacity-50" />

      <div className="mx-auto mb-[50px] flex w-full max-w-7xl items-end justify-between gap-6">
        <div>
          <div className="mb-3 flex items-center gap-3">
            <span className="font-display text-3xl text-aura-foreground italic">Trouvaile</span>
            <span className="h-6 w-px bg-border" />
            <span className="text-xs font-bold tracking-[0.35em] text-muted-foreground uppercase">
              Daily miracles
            </span>
          </div>
          <h1 className="text-3xl font-semibold tracking-normal text-foreground md:text-6xl">
            {formatMonth(month)}
          </h1>
        </div>
        <Badge tone="quiet">{events.length} events</Badge>
      </div>

      {events.length ? (
        <div className="mx-auto flex w-full max-w-7xl snap-x gap-10 overflow-x-auto overflow-y-visible px-8 pt-12 pb-24 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {events.map((event, index) => (
            <EventCard key={event.id} event={event} index={index} />
          ))}
        </div>
      ) : (
        <div className="mx-auto grid w-full max-w-md place-items-center rounded-[2rem] border border-dashed border-border/80 bg-card/55 px-8 py-14 text-center shadow-[0_24px_80px_oklch(0.42_0.05_286_/_0.08)] backdrop-blur">
          <div className="mb-5 grid size-14 place-items-center rounded-full bg-lilac text-aura-foreground">
            <SparklesIcon className="size-6" />
          </div>
          <h2 className="text-2xl font-semibold">这个月还空着</h2>
          <p className="mt-3 max-w-sm text-sm leading-7 text-muted-foreground">
            有些小事，慢慢留下就好。
          </p>
        </div>
      )}
    </section>
  );
}

function formatMonth(month: string) {
  const [year, monthText] = month.split("-");
  return `${year} · ${monthText}`;
}
