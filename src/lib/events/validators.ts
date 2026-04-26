import { z } from "zod";

export const eventFilterSchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-\d{2}$/)
    .optional(),
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  groupLabels: z.array(z.string().min(1)).default([]),
  moodLabels: z.array(z.string().min(1)).default([]),
  query: z.string().trim().optional(),
});

export const createEventSchema = z.object({
  content: z.string().trim().min(1).max(1200),
  occurredAt: z.iso.datetime(),
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  localTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .nullable()
    .optional(),
  timezone: z.string().trim().min(1),
  groupLabel: z.string().trim().min(1).nullable().optional(),
  moodLabel: z.string().trim().min(1).nullable().optional(),
  moodConfidence: z.number().min(0).max(1).optional(),
  isNewMoodLabel: z.boolean().optional(),
});

export const updateEventSchema = z.object({
  eventId: z.string().min(1),
  patch: z
    .object({
      content: z.string().trim().min(1).max(1200).optional(),
      occurredAt: z.iso.datetime().optional(),
      localDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
      localTime: z
        .string()
        .regex(/^\d{2}:\d{2}$/)
        .nullable()
        .optional(),
      timezone: z.string().trim().min(1).optional(),
      groupLabel: z.string().trim().min(1).nullable().optional(),
      moodLabel: z.string().trim().min(1).nullable().optional(),
    })
    .refine((patch) => Object.keys(patch).length > 0, "至少需要一个更新字段"),
});

export const deleteEventSchema = z.object({
  eventId: z.string().min(1),
});

export const listTimelineEventsSchema = eventFilterSchema.extend({
  timezone: z.string().trim().min(1).default("Asia/Shanghai"),
});

export type EventFilters = z.infer<typeof eventFilterSchema>;
export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type DeleteEventInput = z.infer<typeof deleteEventSchema>;
export type ListTimelineEventsInput = z.infer<typeof listTimelineEventsSchema>;
