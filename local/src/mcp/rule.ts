import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import {
  registerCreateRuleTool, ruleList, ruleResponse, ruleScopeInput, ruleText,
} from "./rule-create.js";
import type { WriteReadBack } from "./http.js";
import { pendingChangeList } from "./pending-change.js";
import { pendingChangeResponse, pendingChangeStatus, pendingOutcome, proposalMetadata } from "./pending-change-response.js";
import { ruleScopePreview, ruleStatusPreview } from "./rule-preview.js";
import { date, id, queryPath, uniqueStrings, version } from "./schemas.js";
import { registerReadTool } from "./tools.js";
import { registerWriteTool, requestId } from "./write.js";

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

async function readRuleProposal(ruleId: string, changeType: 'RULE_SCOPE_CHANGE' | 'RULE_ENABLE' | 'RULE_DISABLE',
  read: Parameters<WriteReadBack>[0]) {
  const { data: { items } } = await read({
    path: queryPath("/api/pending-changes", { targetType: "RULE", targetId: ruleId, status: pendingChangeStatus.options }),
    responses: { 200: pendingChangeList },
  });
  return { goalReached: false, fields: { proposals: items.filter(item => item.changeType === changeType) } };
}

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
    legacyIdempotency: false,
    description: "Replace the current rule text.",
    readBack: async ({ ruleId, body }, read) => {
      const { data } = await read({ path: "/api/rules?includeDisabled=true", responses: { 200: ruleList } });
      const current = data.items.find(item => item.ruleId === ruleId);
      return current && { goalReached: current.body === body, fields: { body: current.body, status: current.status }, version: current.version };
    },
    inputSchema: z.strictObject({ ruleId: id, requestId: requestId.optional(), baseVersion: version.optional(), body: ruleText }),
    request: ({ ruleId, requestId, ...body }) => ({
      path: `/api/rules/${ruleId}`, method: "PATCH", body,
      headers: requestId ? { "Idempotency-Key": requestId } : undefined,
      responses: { 200: ruleResponse },
    }),
  });

  registerWriteTool(server, "change_rule_scope", {
    legacyIdempotency: false,
    description: "Propose replacing the goal set and business date range of an active rule for Web review. Use both dates as null for no date limit, and an empty goalIds array for global scope.",
    inputSchema: z.strictObject({ ruleId: id, baseVersion: version, ...ruleScopeInput, ...proposalMetadata }),
    readBack: ({ ruleId }, read) => readRuleProposal(ruleId, "RULE_SCOPE_CHANGE", read),
    outcome: "wrapped",
    request: ({ ruleId, ...body }) => ({
      path: `/api/rules/${ruleId}/scope`, method: "PUT", body, responses: { 202: scopeProposal },
    }),
  });

  registerWriteTool(server, "disable_rule", {
    legacyIdempotency: false,
    description: "Propose disabling an active rule for Web review.",
    inputSchema: z.strictObject({ ruleId: id, baseVersion: version, ...proposalMetadata }),
    readBack: ({ ruleId }, read) => readRuleProposal(ruleId, "RULE_DISABLE", read),
    outcome: "wrapped",
    request: ({ ruleId, ...body }) => ({
      path: `/api/rules/${ruleId}/disable`, method: "POST", body, responses: { 202: disableProposal },
    }),
  });

  registerWriteTool(server, "enable_rule", {
    legacyIdempotency: false,
    description: "Propose restoring a disabled rule for Web review. Supply replacement goal IDs only if the rule was disabled because its goal scope became empty.",
    inputSchema: z.strictObject({
      ruleId: id,
      baseVersion: version,
      goalIds: uniqueStrings(z.array(id).min(1)).optional(),
      ...proposalMetadata,
    }),
    readBack: ({ ruleId }, read) => readRuleProposal(ruleId, "RULE_ENABLE", read),
    outcome: "wrapped",
    request: ({ ruleId, ...body }) => ({
      path: `/api/rules/${ruleId}/enable`, method: "POST", body, responses: { 202: enableProposal },
    }),
  });
}
