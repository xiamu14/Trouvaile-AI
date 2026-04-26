import { ChevronLeftIcon, ChevronRightIcon, Loader2Icon } from "lucide-react";
import { Suspense, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { AiChatButton } from "@/features/chat/ai-chat-button";
import { addMonths, getCurrentMonth } from "@/lib/events/date";

import { MonthLane } from "./month-lane";

export function TimelinePage() {
  const [centerMonth, setCenterMonth] = useState(getCurrentMonth);
  const [activeFilters, setActiveFilters] = useState({ groupLabels: [], moodLabels: [] } as {
    groupLabels: string[];
    moodLabels: string[];
  });
  const timezone = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Shanghai",
    [],
  );
  const currentMonth = useMemo(() => getCurrentMonth(), []);
  const canGoNext = centerMonth < currentMonth;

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
          disabled={!canGoNext}
          onClick={() =>
            setCenterMonth((month) => {
              const nextMonth = addMonths(month, 1);
              return nextMonth > currentMonth ? currentMonth : nextMonth;
            })
          }
        >
          <ChevronRightIcon />
        </Button>
      </div>

      <div className="min-h-svh overflow-visible">
        <Suspense fallback={<TimelineMonthFallback month={centerMonth} />}>
          <MonthLane
            key={centerMonth}
            month={centerMonth}
            timezone={timezone}
            filters={activeFilters}
          />
        </Suspense>
      </div>

      <AiChatButton
        selectedMonth={centerMonth}
        timezone={timezone}
        onApplyTimelineFilters={setActiveFilters}
      />
    </main>
  );
}

function TimelineMonthFallback({ month }: { month: string }) {
  return (
    <section className="grid min-h-svh place-items-center text-muted-foreground">
      <div className="flex flex-col items-center gap-4">
        <Loader2Icon className="size-6 animate-spin" />
        <span className="text-sm font-semibold">{month}</span>
      </div>
    </section>
  );
}
