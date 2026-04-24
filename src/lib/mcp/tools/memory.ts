import { z } from "zod";

import { defineMcpTool } from "@/lib/mcp/types";
import { appendMemoryNote, getOrCreateMemory } from "@/lib/memory/repository.server";

const emptySchema = z.object({});
const appendMemoryNoteSchema = z.object({
  note: z.string().trim().min(1).max(600),
});

export const memoryTools = [
  defineMcpTool({
    name: "memory.read",
    description: "Read the current user's Markdown memory.",
    inputSchema: emptySchema,
    execute: async (_input, context) => {
      const markdown = await getOrCreateMemory(context.userId);
      return {
        content: [{ type: "text", text: markdown }],
        structuredContent: { markdown },
      };
    },
  }),
  defineMcpTool({
    name: "memory.append_note",
    description: "Append one concise long-term memory note.",
    inputSchema: appendMemoryNoteSchema,
    execute: async (input, context) => {
      const markdown = await appendMemoryNote(context.userId, input.note);
      return {
        content: [{ type: "text", text: "Memory updated" }],
        structuredContent: { markdown },
      };
    },
  }),
];
