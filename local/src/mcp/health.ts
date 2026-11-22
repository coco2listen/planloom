import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { registerReadTool } from "./tools.js";

const health = z.looseObject({
  pid: z.int().positive(),
  service: z.literal("planloom"),
  status: z.enum(["UP", "DEGRADED"]),
});

export function registerHealthTools(server: McpServer) {
  registerReadTool(server, "get_health", {
    description: "Check whether the local Planloom service is healthy.",
    inputSchema: z.strictObject({}),
    request: () => ({ path: "/api/health", responses: { 200: health } }),
  });
}
