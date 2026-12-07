import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { date, id, queryPath, text, uniqueStrings } from "./schemas.js";
import { registerReadTool } from "./tools.js";
import { registerWriteTool } from "./write.js";

const ruleText = text.min(1).max(4000);
const ruleScopeInput = {
  goalIds: uniqueStrings(z.array(id)),
  dateFrom: date.nullable(),
  dateTo: date.nullable(),
};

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
    request: args => ({ path: queryPath("/api/rules", args) }),
  });

  registerWriteTool(server, "create_rule", {
    description: "Save a rule after the user confirms its wording and scope. Use an empty goalIds array for global scope; supply both dates for a temporary rule or null for both for an unrestricted period.",
    inputSchema: z.strictObject({ body: ruleText, ...ruleScopeInput }),
    request: body => ({ path: "/api/rules", method: "POST", body, status: 201 }),
  });

  registerWriteTool(server, "update_rule_text", {
    description: "Replace the current rule text.",
    inputSchema: z.strictObject({ ruleId: id, body: ruleText }),
    request: ({ ruleId, ...body }) => ({ path: `/api/rules/${ruleId}`, method: "PATCH", body }),
  });

  registerWriteTool(server, "change_rule_scope", {
    description: "Replace the goal set and date range of an active rule after the user confirms the scope. Use both dates as null for no date limit, and an empty goalIds array for global scope.",
    inputSchema: z.strictObject({ ruleId: id, ...ruleScopeInput }),
    request: ({ ruleId, ...body }) => ({ path: `/api/rules/${ruleId}/scope`, method: "PUT", body }),
  });

  registerWriteTool(server, "disable_rule", {
    description: "Disable an active rule after the user confirms.",
    inputSchema: z.strictObject({ ruleId: id }),
    request: ({ ruleId }) => ({ path: `/api/rules/${ruleId}/disable`, method: "POST" }),
  });

  registerWriteTool(server, "enable_rule", {
    description: "Enable a disabled rule after the user confirms. Supply replacement goal IDs only if the rule was disabled because its goal scope became empty.",
    inputSchema: z.strictObject({
      ruleId: id,
      goalIds: uniqueStrings(z.array(id).min(1)).optional(),
    }),
    request: ({ ruleId, ...body }) => ({ path: `/api/rules/${ruleId}/enable`, method: "POST", body }),
  });
}
