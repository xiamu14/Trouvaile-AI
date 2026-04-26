import { keepPreviousData, queryOptions } from "@tanstack/react-query";

import type { TimelineEvent } from "@/features/timeline/types";
import { $listTimelineEvents } from "@/lib/events/functions";
import type { ListTimelineEventsInput } from "@/lib/events/validators";

export const timelineQueryOptions = (input: ListTimelineEventsInput) =>
  queryOptions({
    queryKey: ["timeline", input],
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }): Promise<TimelineEvent[]> => {
      return $listTimelineEvents({ data: input, signal });
    },
  });
