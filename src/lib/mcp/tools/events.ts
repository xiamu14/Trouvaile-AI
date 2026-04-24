import {
  createEvent,
  getEventById,
  listEvents,
  softDeleteEvent,
  updateEvent,
} from "@/lib/events/repository.server";
import {
  createEventSchema,
  deleteEventSchema,
  eventFilterSchema,
  updateEventSchema,
} from "@/lib/events/validators";
import { defineMcpTool } from "@/lib/mcp/types";
import { logEventOperation } from "@/lib/operations/repository.server";

export const eventTools = [
  defineMcpTool({
    name: "events.create",
    description: "Create a life event for the current user.",
    inputSchema: createEventSchema,
    execute: async (input, context) => {
      const event = await createEvent(context.userId, input);
      await logEventOperation({
        userId: context.userId,
        eventId: event.id,
        operation: "create",
        request: input,
        result: event,
      });

      return {
        content: [{ type: "text", text: `Created event ${event.id}` }],
        structuredContent: { event },
      };
    },
  }),
  defineMcpTool({
    name: "events.update",
    description: "Update one life event owned by the current user.",
    inputSchema: updateEventSchema,
    execute: async (input, context) => {
      const event = await updateEvent(context.userId, input);
      await logEventOperation({
        userId: context.userId,
        eventId: input.eventId,
        operation: "update",
        request: input,
        result: event,
      });

      return {
        content: [{ type: "text", text: event ? `Updated event ${event.id}` : "Event not found" }],
        structuredContent: { event },
      };
    },
  }),
  defineMcpTool({
    name: "events.delete",
    description: "Soft delete one life event owned by the current user.",
    inputSchema: deleteEventSchema,
    execute: async (input, context) => {
      const event = await softDeleteEvent(context.userId, input.eventId);
      await logEventOperation({
        userId: context.userId,
        eventId: input.eventId,
        operation: "delete",
        request: input,
        result: event,
      });

      return {
        content: [{ type: "text", text: event ? `Deleted event ${event.id}` : "Event not found" }],
        structuredContent: { event, deleted: Boolean(event) },
      };
    },
  }),
  defineMcpTool({
    name: "events.list",
    description: "List life events owned by the current user.",
    inputSchema: eventFilterSchema,
    execute: async (input, context) => {
      const events = await listEvents(context.userId, input);
      await logEventOperation({
        userId: context.userId,
        operation: "list",
        request: input,
        result: { count: events.length },
      });

      return {
        content: [{ type: "text", text: `Found ${events.length} events` }],
        structuredContent: { events },
      };
    },
  }),
  defineMcpTool({
    name: "events.filter",
    description: "Filter life events by date, group, mood, or text query.",
    inputSchema: eventFilterSchema,
    execute: async (input, context) => {
      const events = await listEvents(context.userId, input);
      await logEventOperation({
        userId: context.userId,
        operation: "filter",
        request: input,
        result: { count: events.length },
      });

      return {
        content: [{ type: "text", text: `Filtered ${events.length} events` }],
        structuredContent: { events, filters: input },
      };
    },
  }),
  defineMcpTool({
    name: "events.get",
    description: "Get one life event by id.",
    inputSchema: deleteEventSchema,
    execute: async (input, context) => {
      const event = await getEventById(context.userId, input.eventId);
      return {
        content: [{ type: "text", text: event ? `Found event ${event.id}` : "Event not found" }],
        structuredContent: { event },
      };
    },
  }),
];
