import { useQuery } from "@tanstack/react-query";
import { SparklesIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { timelineQueryOptions } from "@/lib/events/queries";
import { cn } from "@/lib/utils";

import { EventCard } from "./event-card";
import type { TimelineEvent } from "./types";

export function MonthLane({
  month,
  timezone,
  filters,
}: {
  month: string;
  timezone: string;
  filters: { groupLabels: string[]; moodLabels: string[] };
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const cardRectsRef = useRef<Map<string, DOMRect>>(new Map());
  const hasMeasuredLayoutRef = useRef(false);
  const previousEventIdsRef = useRef<Set<string> | null>(null);
  const transitionStartTimerRef = useRef<number | null>(null);
  const transitionTimerRef = useRef<number | null>(null);
  const [visibleEvents, setVisibleEvents] = useState<TimelineEvent[]>([]);
  const [isFilterTransitioning, setIsFilterTransitioning] = useState(false);
  const { data: events = [] } = useQuery(
    timelineQueryOptions({
      month,
      timezone,
      groupLabels: filters.groupLabels,
      moodLabels: filters.moodLabels,
    }),
  );

  useEffect(() => {
    if (transitionTimerRef.current) {
      window.clearTimeout(transitionTimerRef.current);
    }
    if (transitionStartTimerRef.current) {
      window.clearTimeout(transitionStartTimerRef.current);
    }

    if (!visibleEvents.length || prefersReducedMotion()) {
      transitionTimerRef.current = window.setTimeout(() => {
        setVisibleEvents(events);
        setIsFilterTransitioning(false);
      }, 0);
      return;
    }

    if (areEventListsEqual(visibleEvents, events)) {
      transitionTimerRef.current = window.setTimeout(() => {
        setIsFilterTransitioning(false);
      }, 0);
      return;
    }

    if (isSingleTimelineMutation(visibleEvents, events)) {
      transitionTimerRef.current = window.setTimeout(() => {
        setVisibleEvents(events);
        setIsFilterTransitioning(false);
      }, 0);
      return;
    }

    transitionStartTimerRef.current = window.setTimeout(() => {
      setIsFilterTransitioning(true);
    }, 0);
    transitionTimerRef.current = window.setTimeout(() => {
      setVisibleEvents(events);
      setIsFilterTransitioning(false);
    }, 150);

    return () => {
      if (transitionTimerRef.current) {
        window.clearTimeout(transitionTimerRef.current);
      }
      if (transitionStartTimerRef.current) {
        window.clearTimeout(transitionStartTimerRef.current);
      }
    };
  }, [events, visibleEvents]);

  function scrollToEvent(eventId: string, behavior: ScrollBehavior) {
    const scroller = scrollerRef.current;
    const target = scroller?.querySelector<HTMLElement>(`[data-event-id="${eventId}"]`);
    if (!scroller || !target) {
      return;
    }

    const left = target.offsetLeft - (scroller.clientWidth - target.offsetWidth) / 2;
    scroller.scrollTo({
      left: Math.max(0, left),
      behavior,
    });
  }

  useLayoutEffect(() => {
    animateTimelineChanges(scrollerRef.current, cardRectsRef.current, hasMeasuredLayoutRef.current);
    cardRectsRef.current = getCardRects(scrollerRef.current);
    hasMeasuredLayoutRef.current = true;

    if (!visibleEvents.length) {
      previousEventIdsRef.current = new Set();
      return;
    }

    const previousEventIds = previousEventIdsRef.current;
    const currentEventIds = new Set(visibleEvents.map((event) => event.id));

    if (!previousEventIds) {
      scrollToEvent(findNearestEvent(visibleEvents, timezone).id, "auto");
      previousEventIdsRef.current = currentEventIds;
      return;
    }

    const addedEvent = visibleEvents.find((event) => !previousEventIds.has(event.id));
    if (addedEvent) {
      scrollToEvent(addedEvent.id, "smooth");
    }

    previousEventIdsRef.current = currentEventIds;
  }, [visibleEvents, timezone]);

  return (
    <section className="relative flex min-h-svh w-full flex-col justify-center overflow-visible px-6">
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
        <Badge tone="quiet">{visibleEvents.length} events</Badge>
      </div>

      {visibleEvents.length ? (
        <div
          ref={scrollerRef}
          className={cn(
            "mx-auto flex w-full max-w-7xl snap-x [scroll-padding-inline:3rem] gap-10 overflow-x-auto overflow-y-visible px-12 pt-12 pb-24 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
            isFilterTransitioning &&
              "[&>[data-event-id]]:[animation:timeline-card-filter-out_150ms_cubic-bezier(0.4,0,1,1)_forwards]",
          )}
        >
          {visibleEvents.map((event, index) => (
            <EventCard
              key={event.id}
              event={event}
              showDateLabel={index === 0 || event.localDate !== visibleEvents[index - 1]?.localDate}
            />
          ))}
        </div>
      ) : (
        <div className="mx-auto grid w-full max-w-[24em] place-items-center rounded-[2rem] border border-solid border-[#fff] bg-card/55 px-8 py-14 text-center shadow-[0_24px_80px_oklch(0.42_0.05_286_/_0.08)] backdrop-blur">
          <div className="mb-5 grid size-14 place-items-center rounded-full bg-lilac text-aura-foreground">
            <SparklesIcon className="size-6" />
          </div>
          <h2 className="text-[1.2em] font-semibold">生活不是荒野</h2>
          <p className="mt-3 max-w-sm text-sm leading-7 text-muted-foreground">
            有些小事，慢慢留下就好。
          </p>
        </div>
      )}
    </section>
  );
}

function animateTimelineChanges(
  scroller: HTMLDivElement | null,
  previousRects: Map<string, DOMRect>,
  hasMeasuredLayout: boolean,
) {
  if (!scroller || !hasMeasuredLayout || prefersReducedMotion()) {
    return;
  }

  const cards = scroller.querySelectorAll<HTMLElement>("[data-event-id]");
  for (const card of cards) {
    const eventId = card.dataset.eventId;
    if (!eventId) {
      continue;
    }

    const currentRect = card.getBoundingClientRect();
    const previousRect = previousRects.get(eventId);

    if (!previousRect) {
      card.animate(
        [
          { opacity: 0, transform: "translate3d(52px, 0, 0) scale(0.985)" },
          { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" },
        ],
        {
          duration: 420,
          easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        },
      );
      continue;
    }

    const deltaX = previousRect.left - currentRect.left;
    if (Math.abs(deltaX) < 1) {
      continue;
    }

    card.animate(
      [{ transform: `translate3d(${deltaX}px, 0, 0)` }, { transform: "translate3d(0, 0, 0)" }],
      {
        duration: 360,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
    );
  }
}

function getCardRects(scroller: HTMLDivElement | null) {
  const rects = new Map<string, DOMRect>();
  if (!scroller) {
    return rects;
  }

  const cards = scroller.querySelectorAll<HTMLElement>("[data-event-id]");
  for (const card of cards) {
    const eventId = card.dataset.eventId;
    if (eventId) {
      rects.set(eventId, card.getBoundingClientRect());
    }
  }

  return rects;
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function areEventListsEqual(a: TimelineEvent[], b: TimelineEvent[]) {
  if (a.length !== b.length) {
    return false;
  }

  return a.every((event, index) => event.id === b[index]?.id);
}

function isSingleTimelineMutation(previous: TimelineEvent[], next: TimelineEvent[]) {
  const previousIds = new Set(previous.map((event) => event.id));
  const nextIds = new Set(next.map((event) => event.id));

  if (Math.abs(previous.length - next.length) !== 1) {
    return false;
  }

  if (previous.length > next.length) {
    return next.every((event) => previousIds.has(event.id));
  }

  return previous.every((event) => nextIds.has(event.id));
}

function formatMonth(month: string) {
  const [year, monthText] = month.split("-");
  return `${year} · ${monthText}`;
}

function findNearestEvent(events: TimelineEvent[], timezone: string) {
  const now = getLocalTimestamp(new Date(), timezone);

  return events.reduce((nearest, event) => {
    const nearestDistance = Math.abs(getEventTimestamp(nearest) - now);
    const eventDistance = Math.abs(getEventTimestamp(event) - now);

    return eventDistance < nearestDistance ? event : nearest;
  });
}

function getEventTimestamp(event: TimelineEvent) {
  const [year, month, day] = event.localDate.split("-").map(Number);
  const [hour, minute] = (event.localTime ?? "00:00").split(":").map(Number);

  return Date.UTC(year, month - 1, day, hour, minute);
}

function getLocalTimestamp(date: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));

  return Date.UTC(
    Number(values.year),
    Number(values.month) - 1,
    Number(values.day),
    Number(values.hour),
    Number(values.minute),
  );
}
