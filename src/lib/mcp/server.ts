import "@tanstack/react-start/server-only";
import { eventTools } from "@/lib/mcp/tools/events";
import { memoryTools } from "@/lib/mcp/tools/memory";
import type { McpContext, RegisteredMcpTool } from "@/lib/mcp/types";

const tools = [...eventTools, ...memoryTools];

export function listMcpTools() {
  return tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
  }));
}

export async function executeMcpTool(name: string, input: unknown, context: McpContext) {
  const tool = getTool(name);
  return tool.call(input, context);
}

function getTool(name: string): RegisteredMcpTool {
  const tool = tools.find((item) => item.name === name);

  if (!tool) {
    throw new Error(`Unknown MCP tool: ${name}`);
  }

  return tool;
}
