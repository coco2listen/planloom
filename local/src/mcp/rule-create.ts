import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { registerWriteTool, webReviewPath } from "./write.js";

const decimalId = z.string().regex(/^[0-9]{1,19}$/);
const businessDate = z.iso.date().nullable();
const instant = z.iso.datetime({ offset: true });
const lastChange = z.looseObject({
  channel: z.enum(["WEB", "MCP", "SYSTEM"]),
  clientLabel: z.string().nullable(),
  changedAt: instant,
});
const scope = z.looseObject({
  goals: z.array(z.looseObject({
    goal: z.looseObject({
      type: z.literal("GOAL"),
      id: decimalId,
      name: z.string().nullable(),
      deleted: z.boolean(),
    }),
    status: z.enum(["ACTIVE", "PAUSED", "COMPLETED", "CANCELLED"]),
  })),
  dateFrom: businessDate,
  dateTo: businessDate,
  kind: z.enum(["GLOBAL", "LONG_TERM", "TEMPORARY", "GOAL_SCOPE_EMPTIED"]),
});
const pendingAction = z.enum(["CONFIRM", "REJECT", "REVALIDATE"]);

export const pendingChangeResponse = z.looseObject({
  pendingChangeId: decimalId,
  changeType: z.enum([
    "GOAL_PAUSE", "GOAL_RESUME", "GOAL_CANCEL", "MILESTONE_POSTPONE", "MILESTONE_PAUSE", "MILESTONE_RESUME",
    "MILESTONE_CANCEL", "ROUTE_CHANGE", "PHASE_SWITCH", "TASK_ATTRIBUTION_CORRECTION", "RULE_CREATE",
    "RULE_SCOPE_CHANGE", "RULE_DISABLE", "RULE_ENABLE",
  ]),
  status: z.enum(["PENDING", "APPLIED", "REJECTED", "INVALIDATED", "SUPERSEDED"]),
  target: z.looseObject({
    type: z.enum(["GOAL", "MILESTONE", "TASK", "RULE"]),
    id: decimalId.nullable(),
    name: z.string().nullable(),
    deleted: z.boolean(),
  }),
  goalId: decimalId.nullable(),
  proposedBy: lastChange,
  aiNote: z.string().nullable(),
  possiblyStale: z.boolean(),
  invalidReason: z.string().nullable(),
  rejectReason: z.string().nullable(),
  resolvedAt: instant.nullable(),
  resolvedBy: lastChange.nullable(),
  supersededById: decimalId.nullable(),
  supersedesId: decimalId.nullable(),
  webPath: webReviewPath,
  allowedActions: z.array(pendingAction),
  blockedActions: z.array(z.looseObject({
    action: pendingAction,
    reason: z.enum(["GOAL_NOT_ACTIVE", "EVIDENCE_MISSING"]),
  })),
});

const ruleAction = z.enum(["UPDATE_TEXT", "CHANGE_SCOPE", "DISABLE", "ENABLE"]);

export const ruleResponse = z.looseObject({
  ruleId: decimalId,
  version: z.int().nonnegative(),
  body: z.string(),
  status: z.enum(["ACTIVE", "DISABLED"]),
  displayStatus: z.enum(["ACTIVE", "EXPIRED", "DISABLED"]),
  disabledReason: z.enum(["USER", "GOAL_SCOPE_EMPTIED"]).nullable(),
  disabledAt: instant.nullable(),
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
    ruleCreate: z.looseObject({
      previewBasis: z.string().regex(/^pv1:[0-9a-f]{64}$/),
      body: z.string(),
      scope,
    }),
  }),
});

export function registerCreateRuleTool(server: McpServer) {
  registerWriteTool(server, "create_rule", {
    description: "Create a temporary rule when both dates are set, or propose a long-term rule for Web review when both are null. Use an empty goalIds array for global scope.",
    inputSchema: z.strictObject({
      body: z.string().min(1).max(4000),
      goalIds: z.array(decimalId).refine(ids => new Set(ids).size === ids.length, "Goal IDs must be unique.")
        .meta({ uniqueItems: true }),
      dateFrom: businessDate,
      dateTo: businessDate,
      aiNote: z.string().min(1).max(2000).optional(),
      supersedesPendingChangeId: decimalId.optional(),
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
