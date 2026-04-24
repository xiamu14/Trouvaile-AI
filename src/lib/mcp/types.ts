export interface McpContext {
  userId: string;
}

export interface McpToolResult {
  content: Array<{
    type: "text";
    text: string;
  }>;
  structuredContent?: unknown;
}

export interface McpTool<TInput> {
  name: string;
  description: string;
  inputSchema: {
    parse: (input: unknown) => TInput;
  };
  execute: (input: TInput, context: McpContext) => Promise<McpToolResult>;
}

export interface RegisteredMcpTool {
  name: string;
  description: string;
  call: (input: unknown, context: McpContext) => Promise<McpToolResult>;
}

export function defineMcpTool<TInput>(tool: McpTool<TInput>): RegisteredMcpTool {
  return {
    name: tool.name,
    description: tool.description,
    call: (input, context) => tool.execute(tool.inputSchema.parse(input), context),
  };
}
