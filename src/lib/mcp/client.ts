import "@tanstack/react-start/server-only";
import { executeMcpTool } from "@/lib/mcp/server";

export async function callMcpTool(input: { userId: string; name: string; arguments: unknown }) {
  return executeMcpTool(input.name, input.arguments, { userId: input.userId });
}
