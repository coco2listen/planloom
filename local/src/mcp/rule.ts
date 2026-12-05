import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { goalStatus } from "../protocol/goal.js";
import { date, id, queryPath, reference, text, timestamp, uniqueStrings, version as count } from "./schemas.js";
import { registerReadTool } from "./tools.js";
import { registerWriteTool } from "./write.js";

const ruleText = text.min(1).max(4000);
const ruleScopeInput = {
  goalIds: uniqueStrings(z.array(id)),
  dateFrom: date.nullable(),
  dateTo: date.nullable(),
};
const rule = z.looseObject({
  ruleId: id, body: text, status: z.enum(["ACTIVE", "DISABLED"]),
  displayStatus: z.enum(["ACTIVE", "EXPIRED", "DISABLED"]),
  disabledReason: z.enum(["USER", "GOAL_SCOPE_EMPTIED"]).nullable(),
  disabledAt: timestamp.nullable(),
  scope: z.looseObject({
    goals: z.array(z.looseObject({ goal: reference, status: goalStatus })),
    dateFrom: date.nullable(), dateTo: date.nullable(),
    kind: z.enum(["GLOBAL", "LONG_TERM", "TEMPORARY", "GOAL_SCOPE_EMPTIED"]),
  }),
  allowedActions: z.array(text),
  blockedActions: z.array(z.looseObject({ action: text, reason: text })),
});
const ruleOutcome = z.looseObject({ outcome: z.literal("APPLIED"), rule });
const ruleList = z.looseObject({
  items: z.array(rule), total: count,
  statusCounts: z.looseObject({ active: count, expired: count, disabled: count }),
});
export function registerRuleTools(server: McpServer) {
  registerReadTool(server, "list_rules", {
    description: "With a business date, list only rules in effect, optionally limited to global rules and rules matching the supplied goals. Without a date, list rules with optional inclusion of disabled rules.",
    inputSchema: z.strictObject({
      includeDisabled: z.boolean().optional().meta({ default: false }).describe("Only without a date."),
      date: date.optional(),
      goalIds: uniqueStrings(z.array(id).min(1)).optional().describe("Only with a date."),
    }).refine(args => args.date === undefined || args.includeDisabled === undefined, {
      path: ["includeDisabled"], error: "includeDisabled is only allowed without a date.",
    }).refine(args => args.goalIds === undefined || args.date !== undefined, {
      path: ["goalIds"], error: "goalIds requires a date.",
    }).meta({
      dependentRequired: { goalIds: ["date"] },
      not: { required: ["date", "includeDisabled"] },
    }),
    request: args => ({ path: queryPath("/api/rules", args), responses: { 200: ruleList } }),
  });

  registerWriteTool(server, "create_rule", {
    description: "Save a rule after the user confirms its wording and scope. Use an empty goalIds array for global scope; supply both dates for a temporary rule or null for both for an unrestricted period.",
    inputSchema: z.strictObject({ body: ruleText, ...ruleScopeInput }),
    request: body => ({ path: "/api/rules", method: "POST", body, responses: { 201: ruleOutcome } }),
  });

  registerWriteTool(server, "update_rule_text", {
    description: "Replace the current rule text.",
    inputSchema: z.strictObject({ ruleId: id, body: ruleText }),
    request: ({ ruleId, ...body }) => ({
      path: `/api/rules/${ruleId}`, method: "PATCH", body,
      responses: { 200: rule },
    }),
  });

  registerWriteTool(server, "change_rule_scope", {
    description: "Replace the goal set and date range of an active rule after the user confirms the scope. Use both dates as null for no date limit, and an empty goalIds array for global scope.",
    inputSchema: z.strictObject({ ruleId: id, ...ruleScopeInput }),
    request: ({ ruleId, ...body }) => ({
      path: `/api/rules/${ruleId}/scope`, method: "PUT", body, responses: { 200: ruleOutcome },
    }),
  });

  registerWriteTool(server, "disable_rule", {
    description: "Disable an active rule after the user confirms.",
    inputSchema: z.strictObject({ ruleId: id }),
    request: ({ ruleId }) => ({
      path: `/api/rules/${ruleId}/disable`, method: "POST", responses: { 200: ruleOutcome },
    }),
  });

  registerWriteTool(server, "enable_rule", {
    description: "Enable a disabled rule after the user confirms. Supply replacement goal IDs only if the rule was disabled because its goal scope became empty.",
    inputSchema: z.strictObject({
      ruleId: id,
      goalIds: uniqueStrings(z.array(id).min(1)).optional(),
    }),
    request: ({ ruleId, ...body }) => ({
      path: `/api/rules/${ruleId}/enable`, method: "POST", body, responses: { 200: ruleOutcome },
    }),
  });
}
