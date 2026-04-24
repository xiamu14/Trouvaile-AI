import { ChevronLeftIcon, ChevronRightIcon, Loader2Icon } from "lucide-react";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { AiChatButton } from "@/features/chat/ai-chat-button";
import { addMonths, getCurrentMonth } from "@/lib/events/date";

import { MonthLane } from "./month-lane";

export function TimelinePage() {
  const [centerMonth, setCenterMonth] = useState(getCurrentMonth);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const scrollTimerRef = useRef<number | null>(null);
  const timezone = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Shanghai",
    [],
  );
  const months = [addMonths(centerMonth, -1), centerMonth, addMonths(centerMonth, 1)];

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      scroller.scrollTo({ left: scroller.clientWidth, behavior: "auto" });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [centerMonth]);

  function handleScroll() {
    const scroller = scrollerRef.current;
    if (!scroller) {
      return;
    }

    if (scrollTimerRef.current) {
      window.clearTimeout(scrollTimerRef.current);
    }

    scrollTimerRef.current = window.setTimeout(() => {
      const width = scroller.clientWidth;
      if (width === 0) {
        return;
      }

      if (scroller.scrollLeft < width * 0.45) {
        setCenterMonth((month) => addMonths(month, -1));
        return;
      }

      if (scroller.scrollLeft > width * 1.55) {
        setCenterMonth((month) => addMonths(month, 1));
      }
    }, 120);
  }

  return (
    <main className="relative min-h-svh overflow-hidden">
      <div className="fixed top-6 left-6 z-20 flex items-center gap-2">
        <Button
          variant="outline"
          size="icon"
          aria-label="Previous month"
          onClick={() => setCenterMonth((month) => addMonths(month, -1))}
        >
          <ChevronLeftIcon />
        </Button>
        <Button
          variant="outline"
          size="icon"
          aria-label="Next month"
          onClick={() => setCenterMonth((month) => addMonths(month, 1))}
        >
          <ChevronRightIcon />
        </Button>
      </div>

      <div
        ref={scrollerRef}
        className="flex min-h-svh snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        onScroll={handleScroll}
      >
        <Suspense
          fallback={
            <>
              <TimelineMonthFallback month={months[0]} />
              <TimelineMonthFallback month={months[1]} active />
              <TimelineMonthFallback month={months[2]} />
            </>
          }
        >
          {months.map((month) => (
            <MonthLane key={month} month={month} timezone={timezone} />
          ))}
        </Suspense>
      </div>

      <AiChatButton selectedMonth={centerMonth} timezone={timezone} />
    </main>
  );
}

function TimelineMonthFallback({ month, active = false }: { month: string; active?: boolean }) {
  return (
    <section className="grid min-h-svh min-w-full snap-center place-items-center text-muted-foreground">
      <div className="flex flex-col items-center gap-4">
        <Loader2Icon className={active ? "size-6 animate-spin" : "size-5 opacity-30"} />
        <span className="text-sm font-semibold">{month}</span>
      </div>
    </section>
  );
}
