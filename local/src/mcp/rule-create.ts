import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { date, id, text, timestamp, uniqueStrings, version } from "./schemas.js";
import { pendingChangeResponse, pendingOutcome, proposalMetadata } from "./pending-change-response.js";
import { lastChange, ruleCreatePreview, ruleScope, ruleStatus } from "./rule-preview.js";
import { registerWriteTool } from "./write.js";

const ruleAction = z.enum(["UPDATE_TEXT", "CHANGE_SCOPE", "DISABLE", "ENABLE"]);

export const ruleResponse = z.looseObject({
  ruleId: id,
  version,
  body: z.string(),
  status: ruleStatus,
  displayStatus: z.enum(["ACTIVE", "EXPIRED", "DISABLED"]),
  disabledReason: z.enum(["USER", "GOAL_SCOPE_EMPTIED"]).nullable(),
  disabledAt: timestamp.nullable(),
  scope: ruleScope,
  lastChange,
  lastChangeViaProposal: z.boolean(),
  pendingChanges: z.array(pendingChangeResponse),
  allowedActions: z.array(ruleAction),
  blockedActions: z.array(z.looseObject({ action: ruleAction, reason: z.literal("RULE_DISABLED") })),
});

export const ruleList = z.looseObject({
  items: z.array(ruleResponse),
  total: version,
  statusCounts: z.looseObject({ active: version, expired: version, disabled: version }),
  newRuleProposals: z.array(pendingChangeResponse),
});

const applied = z.looseObject({ outcome: z.literal("APPLIED"), rule: ruleResponse });
const pending = pendingOutcome(pendingChangeResponse.safeExtend({
  changeType: z.literal("RULE_CREATE"),
  ruleCreate: ruleCreatePreview,
}));

export const ruleText = text.min(1).max(4000);
export const ruleScopeInput = {
  goalIds: uniqueStrings(z.array(id)),
  dateFrom: date.nullable(),
  dateTo: date.nullable(),
};

export function registerCreateRuleTool(server: McpServer) {
  registerWriteTool(server, "create_rule", {
    legacyIdempotency: false,
    description: "Create a temporary rule when both dates are set, or propose a long-term rule for Web review when both are null. Use an empty goalIds array for global scope. Use proposal metadata only for a long-term rule.",
    inputSchema: z.strictObject({
      body: ruleText,
      ...ruleScopeInput,
      ...proposalMetadata,
    }),
    outcome: "wrapped",
    appliedField: "rule",
    readBack: async (args, read) => {
      const { data } = await read({ path: "/api/rules?includeDisabled=true", responses: { 200: ruleList } });
      const candidates = data.items.filter(item => item.body === args.body).slice(0, 10);
      const proposals = data.newRuleProposals.filter(item => item.ruleCreate?.body === args.body).slice(0, 10);
      return { goalReached: false, fields: { candidates, proposals } };
    },
    request: (args) => ({
      path: "/api/rules",
      method: "POST",
      body: args,
      responses: { 201: applied, 202: pending },
    }),
  });
}
