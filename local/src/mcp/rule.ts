import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import {
  registerCreateRuleTool, ruleResponse, ruleScopeInput, ruleText,
} from "./rule-create.js";
import { pendingChangeResponse, pendingOutcome, proposalMetadata } from "./pending-change-response.js";
import { ruleScopePreview, ruleStatusPreview } from "./rule-preview.js";
import { date, id, queryPath, uniqueStrings, version } from "./schemas.js";
import { registerReadTool } from "./tools.js";
import { registerWriteTool, requestId } from "./write.js";

const ruleList = z.looseObject({
  items: z.array(ruleResponse),
  total: version,
  statusCounts: z.looseObject({ active: version, expired: version, disabled: version }),
  newRuleProposals: z.array(pendingChangeResponse),
});
const scopeProposal = pendingOutcome(pendingChangeResponse.safeExtend({
  changeType: z.literal("RULE_SCOPE_CHANGE"),
  ruleScopeChange: ruleScopePreview,
}));
const disableProposal = pendingOutcome(pendingChangeResponse.safeExtend({
  changeType: z.literal("RULE_DISABLE"),
  ruleDisable: ruleStatusPreview,
}));
const enableProposal = pendingOutcome(pendingChangeResponse.safeExtend({
  changeType: z.literal("RULE_ENABLE"),
  ruleEnable: ruleStatusPreview,
}));

export function registerRuleTools(server: McpServer) {
  registerReadTool(server, "list_rules", {
    description: "With a business date, list only rules in effect, optionally limited to global rules and rules matching the supplied goals. Without a date, list rules and new rule proposals for review.",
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

  registerCreateRuleTool(server);

  registerWriteTool(server, "update_rule_text", {
    description: "Replace the current rule text.",
    inputSchema: z.strictObject({ ruleId: id, requestId: requestId.optional(), baseVersion: version.optional(), body: ruleText }),
    request: ({ ruleId, requestId, ...body }) => ({
      path: `/api/rules/${ruleId}`, method: "PATCH", body,
      headers: requestId ? { "Idempotency-Key": requestId } : undefined,
      responses: { 200: ruleResponse },
    }),
  });

  registerWriteTool(server, "change_rule_scope", {
    description: "Propose replacing the goal set and business date range of an active rule for Web review. Use both dates as null for no date limit, and an empty goalIds array for global scope.",
    inputSchema: z.strictObject({ ruleId: id, baseVersion: version, ...ruleScopeInput, ...proposalMetadata }),
    outcome: "wrapped",
    request: ({ ruleId, ...body }) => ({
      path: `/api/rules/${ruleId}/scope`, method: "PUT", body, responses: { 202: scopeProposal },
    }),
  });

  registerWriteTool(server, "disable_rule", {
    description: "Propose disabling an active rule for Web review.",
    inputSchema: z.strictObject({ ruleId: id, baseVersion: version, ...proposalMetadata }),
    outcome: "wrapped",
    request: ({ ruleId, ...body }) => ({
      path: `/api/rules/${ruleId}/disable`, method: "POST", body, responses: { 202: disableProposal },
    }),
  });

  registerWriteTool(server, "enable_rule", {
    description: "Propose restoring a disabled rule for Web review. Supply replacement goal IDs only if the rule was disabled because its goal scope became empty.",
    inputSchema: z.strictObject({
      ruleId: id,
      baseVersion: version,
      goalIds: uniqueStrings(z.array(id).min(1)).optional(),
      ...proposalMetadata,
    }),
    outcome: "wrapped",
    request: ({ ruleId, ...body }) => ({
      path: `/api/rules/${ruleId}/enable`, method: "POST", body, responses: { 202: enableProposal },
    }),
  });
}
