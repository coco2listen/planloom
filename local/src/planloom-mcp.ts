#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { registerPlanTools } from "./mcp/plan.js";
import { registerGoalTools } from "./mcp/goal-tools.js";
import { registerHealthTools } from "./mcp/health.js";
import { registerRuleTools } from "./mcp/rule.js";
import { registerDecisionTools } from "./mcp/decision.js";
import { registerPendingChangeTools } from "./mcp/pending-change.js";
import { registerTaskTools } from "./mcp/task.js";
import { registerReadContextTools } from "./mcp/read-context.js";

serveStdio(() => {
  const server = new McpServer({ name: "planloom", version: "0.0.1" });
  registerHealthTools(server);
  registerPlanTools(server);
  registerRuleTools(server);
  registerDecisionTools(server);
  registerPendingChangeTools(server);
  registerTaskTools(server);
  registerGoalTools(server);
  registerReadContextTools(server);
  return server;
});
