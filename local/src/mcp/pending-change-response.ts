import { z } from "zod/v4";
import { lastChange, ruleCreatePreview, ruleScopePreview, ruleStatusPreview } from "./rule-preview.js";
import { id, timestamp, webReviewPath } from "./schemas.js";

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
