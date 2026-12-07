import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { registerReadTool } from "./tools.js";

export function registerHealthTools(server: McpServer) {
  registerReadTool(server, "get_health", {
    description: "Check whether the local Planloom service is healthy.",
    inputSchema: z.strictObject({}),
    request: () => ({ path: "/api/health" }),
  });
}
