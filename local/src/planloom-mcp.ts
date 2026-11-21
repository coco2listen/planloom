#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { registerHealthTools } from "./mcp/health.js";
import { registerCreateRuleTool } from "./mcp/rule-create.js";

serveStdio(() => {
  const server = new McpServer({ name: "planloom", version: "0.0.1" });
  registerHealthTools(server);
  registerCreateRuleTool(server);
  return server;
});
