import "@tanstack/react-start/server-only";
import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { userMemory } from "@/lib/db/schema";

const DEFAULT_MEMORY = `# User Memory

## Preferences

- 事件记录保持简洁、具体，保留原始生活感。

## People

## Tag Habits

- 常用 group：家人、朋友、工作、独处
- 常用 mood：激动、开心、放松、期待、成就感、释然、疲惫、难过、遗憾、平静
`;

export async function getOrCreateMemory(userId: string) {
  const [existing] = await db
    .select()
    .from(userMemory)
    .where(eq(userMemory.userId, userId))
    .limit(1);

  if (existing) {
    return existing.markdown;
  }

  const [created] = await db
    .insert(userMemory)
    .values({
      id: crypto.randomUUID(),
      userId,
      markdown: DEFAULT_MEMORY,
    })
    .returning();

  return created.markdown;
}

export async function appendMemoryNote(userId: string, note: string) {
  const current = await getOrCreateMemory(userId);
  const markdown = `${current.trim()}\n\n## Notes\n\n- ${note}\n`;

  await db.update(userMemory).set({ markdown }).where(eq(userMemory.userId, userId));

  return markdown;
}
