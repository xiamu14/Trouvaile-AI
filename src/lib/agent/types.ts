import type { EventFilters } from "@/lib/events/validators";

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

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
    metadata?: JsonValue;
    createdAt: string;
  }>;
}
