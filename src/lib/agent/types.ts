import type { EventFilters } from "@/lib/events/validators";

export interface AgentResponse {
  message: string;
  operations: Array<{
    type: string;
    eventId?: string;
  }>;
  filters?: EventFilters;
  timelineInvalidation: {
    months: string[];
  };
  messages: Array<{
    id: string;
    role: string;
    content: string;
    createdAt: string;
  }>;
}
