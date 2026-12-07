import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { id, queryPath, text, uniqueStrings } from "./schemas.js";
import { registerReadTool } from "./tools.js";
import { registerWriteTool } from "./write.js";

const status = z.enum(["CONFIRMED", "SKIPPED", "PENDING"]);
const targetType = z.enum(["GOAL", "PHASE", "TASK", "RULE"]);
const question = text.min(1).max(2000);
const optionalFields = {
  conclusion: text.max(4000).nullable().optional(),
  links: z.array(z.strictObject({ targetType, targetId: id })).optional(),
  dependsOnDecisionIds: z.array(id).optional(),
};

export function registerDecisionTools(server: McpServer) {
  registerReadTool(server, "list_decisions", {
    description: "List decisions by status and optional linked target, grouped by status and newest first within a group.",
    inputSchema: z.strictObject({
      status: uniqueStrings(z.array(status).min(1)).optional(),
      targetType: targetType.optional().describe("Supply together with targetId."),
      targetId: id.optional().describe("Supply together with targetType. Object ID as a decimal string."),
    }),
    request: args => ({ path: queryPath("/api/decisions", args) }),
  });

  registerWriteTool(server, "create_decision", {
    description: "Save a planning decision with optional links and dependencies. CONFIRMED requires a conclusion.",
    inputSchema: z.strictObject({ question, status, ...optionalFields }),
    request: body => ({ path: "/api/decisions", method: "POST", body, status: 201 }),
  });

  registerWriteTool(server, "update_decision", {
    description: "Update a decision. Supplied links and dependencies replace existing lists. CONFIRMED requires a conclusion and records the planning decision only.",
    inputSchema: z.strictObject({
      decisionId: id,
      question: question.optional(),
      status: status.optional(),
      ...optionalFields,
    }).refine(args => Object.keys(args).length > 1, "Supply at least one field to update.")
      .meta({ minProperties: 2 }),
    request: ({ decisionId, ...body }) => ({ path: `/api/decisions/${decisionId}`, method: "PATCH", body }),
  });
}
