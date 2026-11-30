import { z } from "zod/v4";
import { goalStatus } from "./goal-status.js";
import { date, id, text, timestamp } from "./schemas.js";

export const lastChange = z.looseObject({
  channel: z.enum(["WEB", "MCP", "SYSTEM"]),
  clientLabel: z.string().nullable(),
  changedAt: timestamp,
});
const previewReference = z.looseObject({ id, name: text.nullable(), deleted: z.boolean() });
const goalReference = previewReference.extend({ type: z.literal("GOAL") });
const ruleReference = previewReference.extend({ type: z.literal("RULE") });
export const ruleScope = z.looseObject({
  goals: z.array(z.looseObject({
    goal: goalReference,
    status: goalStatus,
  })),
  dateFrom: date.nullable(),
  dateTo: date.nullable(),
  kind: z.enum(["GLOBAL", "LONG_TERM", "TEMPORARY", "GOAL_SCOPE_EMPTIED"]),
});
const previewBasis = z.string().regex(/^pv1:[0-9a-f]{64}$/);
export const ruleStatus = z.enum(["ACTIVE", "DISABLED"]);
export const ruleCreatePreview = z.looseObject({ previewBasis, body: text, scope: ruleScope });
export const ruleScopePreview = z.looseObject({
  previewBasis,
  rule: ruleReference,
  before: ruleScope,
  after: ruleScope,
  addedGoals: z.array(goalReference),
  removedGoals: z.array(goalReference),
});
export const ruleStatusPreview = z.looseObject({
  previewBasis,
  rule: ruleReference,
  fromStatus: ruleStatus,
  toStatus: ruleStatus,
  scopeAfter: ruleScope,
});
