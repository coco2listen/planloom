#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { registerPlanTools } from "./mcp/plan.js";
import { registerHealthTools } from "./mcp/health.js";
import { registerCreateRuleTool } from "./mcp/rule-create.js";
import { registerTaskTools } from "./mcp/task.js";

serveStdio(() => {
  const server = new McpServer({ name: "planloom", version: "0.0.1" });
  registerHealthTools(server);
  registerPlanTools(server);
  registerCreateRuleTool(server);
  registerTaskTools(server);
  return server;
});
