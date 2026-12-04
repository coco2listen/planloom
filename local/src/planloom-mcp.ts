#!/usr/bin/env node
import { createRequire } from "node:module";
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { registerPlanTools } from "./mcp/plan.js";
import { registerGoalTools } from "./mcp/goal-tools.js";
import { registerHealthTools } from "./mcp/health.js";
import { registerRuleTools } from "./mcp/rule.js";
import { registerDecisionTools } from "./mcp/decision.js";
import { registerPendingChangeTools } from "./mcp/pending-change.js";
import { registerItemCollectionTools } from "./mcp/item-collections.js";
import { registerTaskTools } from "./mcp/task.js";
import { registerNoteTools } from "./mcp/notes.js";
import { registerReadContextTools } from "./mcp/read-context.js";

const metadata = createRequire(import.meta.url)("../package.json") as { version?: string };

serveStdio(() => {
  const server = new McpServer({ name: "planloom", version: metadata.version ?? "0.0.1" }, {
    instructions: "For navigation questions, answer directly with the Planloom Web entry point. " +
      "Edit a date exception from /day/<businessDate> using 「调整当日作息」. View the saved formal plan at /day/<businessDate>. " +
      "Confirm task completion at /tasks/<taskId> with 「确认任务完成」. " +
      "Confirm a review-round pass at /day/<businessDate> on its review plan item or eligible unplanned activity. " +
      "Recording execution does not confirm a review pass. " +
      "When a Web link or instruction includes a concrete business date for today or tomorrow, first use get_business_day_settings.",
  });
  registerHealthTools(server);
  registerPlanTools(server);
  registerRuleTools(server);
  registerDecisionTools(server);
  registerPendingChangeTools(server);
  registerTaskTools(server);
  registerItemCollectionTools(server);
  registerGoalTools(server);
  registerReadContextTools(server);
  registerNoteTools(server);
  return server;
});
