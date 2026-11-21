import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { date, id, text, timestamp, uniqueStrings, version } from "./schemas.js";
import { registerWriteTool, webReviewPath } from "./write.js";

const lastChange = z.looseObject({
  channel: z.enum(["WEB", "MCP", "SYSTEM"]),
  clientLabel: z.string().nullable(),
  changedAt: timestamp,
});
const previewReference = z.looseObject({ id, name: text.nullable(), deleted: z.boolean() });
const goalReference = previewReference.extend({ type: z.literal("GOAL") });
const ruleReference = previewReference.extend({ type: z.literal("RULE") });
const scope = z.looseObject({
  goals: z.array(z.looseObject({
    goal: goalReference,
    status: z.enum(["ACTIVE", "PAUSED", "COMPLETED", "CANCELLED"]),
  })),
  dateFrom: date.nullable(),
  dateTo: date.nullable(),
  kind: z.enum(["GLOBAL", "LONG_TERM", "TEMPORARY", "GOAL_SCOPE_EMPTIED"]),
});
const previewBasis = z.string().regex(/^pv1:[0-9a-f]{64}$/);
const ruleStatus = z.enum(["ACTIVE", "DISABLED"]);
const ruleCreatePreview = z.looseObject({ previewBasis, body: text, scope });
export const ruleScopePreview = z.looseObject({
  previewBasis,
  rule: ruleReference,
  before: scope,
  after: scope,
  addedGoals: z.array(goalReference),
  removedGoals: z.array(goalReference),
});
export const ruleStatusPreview = z.looseObject({
  previewBasis,
  rule: ruleReference,
  fromStatus: ruleStatus,
  toStatus: ruleStatus,
  scopeAfter: scope,
});

export const pendingChangeStatus = z.enum(["PENDING", "APPLIED", "REJECTED", "INVALIDATED", "SUPERSEDED"]);
export const pendingChangeTargetType = z.enum(["GOAL", "MILESTONE", "TASK", "RULE"]);
const pendingAction = z.enum(["CONFIRM", "REJECT", "REVALIDATE"]);

export const pendingChangeResponse = z.looseObject({
  pendingChangeId: id,
  changeType: z.enum([
    "GOAL_PAUSE", "GOAL_RESUME", "GOAL_CANCEL", "MILESTONE_POSTPONE", "MILESTONE_PAUSE", "MILESTONE_RESUME",
    "MILESTONE_CANCEL", "ROUTE_CHANGE", "PHASE_SWITCH", "TASK_ATTRIBUTION_CORRECTION", "RULE_CREATE",
    "RULE_SCOPE_CHANGE", "RULE_DISABLE", "RULE_ENABLE",
  ]),
  status: pendingChangeStatus,
  target: z.looseObject({
    type: pendingChangeTargetType,
    id: id.nullable(),
    name: z.string().nullable(),
    deleted: z.boolean(),
  }),
  goalId: id.nullable(),
  proposedBy: lastChange,
  aiNote: z.string().nullable(),
  possiblyStale: z.boolean(),
  invalidReason: z.string().nullable(),
  rejectReason: z.string().nullable(),
  resolvedAt: timestamp.nullable(),
  resolvedBy: lastChange.nullable(),
  supersededById: id.nullable(),
  supersedesId: id.nullable(),
  webPath: webReviewPath,
  allowedActions: z.array(pendingAction),
  blockedActions: z.array(z.looseObject({
    action: pendingAction,
    reason: z.enum(["GOAL_NOT_ACTIVE", "EVIDENCE_MISSING"]),
  })),
  ruleCreate: ruleCreatePreview.optional(),
  ruleScopeChange: ruleScopePreview.optional(),
  ruleDisable: ruleStatusPreview.optional(),
  ruleEnable: ruleStatusPreview.optional(),
});

const ruleAction = z.enum(["UPDATE_TEXT", "CHANGE_SCOPE", "DISABLE", "ENABLE"]);

export const ruleResponse = z.looseObject({
  ruleId: id,
  version,
  body: z.string(),
  status: ruleStatus,
  displayStatus: z.enum(["ACTIVE", "EXPIRED", "DISABLED"]),
  disabledReason: z.enum(["USER", "GOAL_SCOPE_EMPTIED"]).nullable(),
  disabledAt: timestamp.nullable(),
  scope,
  lastChange,
  lastChangeViaProposal: z.boolean(),
  pendingChanges: z.array(pendingChangeResponse),
  allowedActions: z.array(ruleAction),
  blockedActions: z.array(z.looseObject({ action: ruleAction, reason: z.literal("RULE_DISABLED") })),
});

const applied = z.looseObject({ outcome: z.literal("APPLIED"), rule: ruleResponse });
const pending = z.looseObject({
  outcome: z.literal("PENDING_CHANGE"),
  pendingChange: pendingChangeResponse.extend({
    changeType: z.literal("RULE_CREATE"),
    ruleCreate: ruleCreatePreview,
  }),
});

export const ruleText = text.min(1).max(4000);
export const ruleScopeInput = {
  goalIds: uniqueStrings(z.array(id)),
  dateFrom: date.nullable(),
  dateTo: date.nullable(),
};
export const ruleProposalInput = {
  aiNote: text.min(1).max(2000).optional(),
  supersedesPendingChangeId: id.optional(),
};

export function registerCreateRuleTool(server: McpServer) {
  registerWriteTool(server, "create_rule", {
    description: "Create a temporary rule when both dates are set, or propose a long-term rule for Web review when both are null. Use an empty goalIds array for global scope. Use proposal metadata only for a long-term rule.",
    inputSchema: z.strictObject({
      body: ruleText,
      ...ruleScopeInput,
      ...ruleProposalInput,
    }),
    outcome: "wrapped",
    request: (args) => ({
      path: "/api/rules",
      method: "POST",
      body: args,
      responses: { 201: applied, 202: pending },
    }),
  });
}
