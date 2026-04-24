import { index, pgTable, text, timestamp } from "drizzle-orm/pg-core";

import { user } from "./auth.schema";

export const lifeEvent = pgTable(
  "life_event",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    content: text("content").notNull(),
    occurredAt: timestamp("occurred_at").notNull(),
    localDate: text("local_date").notNull(),
    localTime: text("local_time"),
    timezone: text("timezone").notNull(),
    groupLabel: text("group_label"),
    moodLabel: text("mood_label"),
    source: text("source").default("ai").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    deletedAt: timestamp("deleted_at"),
  },
  (table) => [
    index("life_event_user_occurred_at_idx").on(table.userId, table.occurredAt),
    index("life_event_user_local_date_idx").on(table.userId, table.localDate),
    index("life_event_user_group_label_idx").on(table.userId, table.groupLabel),
    index("life_event_user_mood_label_idx").on(table.userId, table.moodLabel),
    index("life_event_user_deleted_at_idx").on(table.userId, table.deletedAt),
  ],
);
