import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { _getUser } from "@/lib/auth/functions";
import { executeMcpTool, listMcpTools } from "@/lib/mcp/server";

const mcpRequestSchema = z.object({
  jsonrpc: z.literal("2.0").default("2.0"),
  id: z.union([z.string(), z.number()]).optional(),
  method: z.string(),
  params: z
    .object({
      name: z.string().optional(),
      arguments: z.unknown().optional(),
    })
    .optional(),
});

export const Route = createFileRoute("/api/mcp")({
  server: {
    handlers: {
      GET: () => {
        return Response.json({
          name: "trouvaile-mcp",
          tools: listMcpTools(),
        });
      },
      POST: async ({ request }) => {
        const user = await _getUser({ disableCookieCache: true });

        if (!user) {
          return Response.json({ error: "Unauthorized" }, { status: 401 });
        }

        const payload = mcpRequestSchema.parse(await request.json());

        if (payload.method === "tools/list") {
          return Response.json({
            jsonrpc: "2.0",
            id: payload.id,
            result: { tools: listMcpTools() },
          });
        }

        if (payload.method === "tools/call" && payload.params?.name) {
          const result = await executeMcpTool(payload.params.name, payload.params.arguments ?? {}, {
            userId: user.id,
          });

          return Response.json({
            jsonrpc: "2.0",
            id: payload.id,
            result,
          });
        }

        return Response.json(
          {
            jsonrpc: "2.0",
            id: payload.id,
            error: { code: -32601, message: "Method not found" },
          },
          { status: 404 },
        );
      },
    },
  },
});
