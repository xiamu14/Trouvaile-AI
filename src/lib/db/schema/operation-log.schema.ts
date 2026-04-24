import { index, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

import { user } from "./auth.schema";

export const eventOperationLog = pgTable(
  "event_operation_log",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    eventId: text("event_id"),
    operation: text("operation").notNull(),
    input: jsonb("input").notNull(),
    result: jsonb("result"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("event_operation_log_user_created_at_idx").on(table.userId, table.createdAt),
    index("event_operation_log_event_id_idx").on(table.eventId),
  ],
);
