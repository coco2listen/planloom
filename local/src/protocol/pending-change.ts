import { z } from "zod/v4";
import { id, timestamp, webReviewPath, type KnownFields } from "./primitives.js";

export const lastChange = z.looseObject({
  channel: z.enum(["WEB", "MCP", "SYSTEM"]),
  clientLabel: z.string().nullable(),
  changedAt: timestamp,
});

export const pendingChangeStatus = z.enum(["PENDING", "APPLIED", "REJECTED", "INVALIDATED", "SUPERSEDED"]);
export const pendingChangeTargetType = z.enum(["GOAL", "MILESTONE", "TASK", "RULE"]);
const operationId = z.string().regex(/^[1-9][0-9]{0,18}$/);
const pendingAction = z.enum(["CONFIRM", "REJECT", "REVALIDATE"]);

export const pendingChangeCore = {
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
  proposedOperationId: operationId.optional(),
  aiNote: z.string().nullable(),
  possiblyStale: z.boolean(),
  invalidReason: z.string().nullable(),
  rejectReason: z.string().nullable(),
  resolvedAt: timestamp.nullable(),
  resolvedBy: lastChange.nullable(),
  resolvedOperationId: operationId.nullable().optional(),
  supersededById: id.nullable(),
  supersedesId: id.nullable(),
  webPath: webReviewPath,
  allowedActions: z.array(pendingAction),
  blockedActions: z.array(z.looseObject({
    action: pendingAction,
    reason: z.enum(["GOAL_NOT_ACTIVE", "EVIDENCE_MISSING"]),
  })),
};

export type PendingChangeBase = KnownFields<z.output<z.ZodObject<typeof pendingChangeCore>>>;
