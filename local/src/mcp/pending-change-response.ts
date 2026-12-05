import { z } from "zod/v4";
import { ruleCreatePreview, ruleScopePreview, ruleStatusPreview } from "./rule-preview.js";
import { id, text } from "./schemas.js";

import { pendingChangeCore } from "../protocol/pending-change.js";
export { pendingChangeStatus, pendingChangeTargetType } from "../protocol/pending-change.js";

export const pendingChangeResponse = z.looseObject({
  ...pendingChangeCore,
  ruleCreate: ruleCreatePreview.optional(),
  ruleScopeChange: ruleScopePreview.optional(),
  ruleDisable: ruleStatusPreview.optional(),
  ruleEnable: ruleStatusPreview.optional(),
}).refine(({ proposedOperationId, resolvedOperationId }) =>
  (proposedOperationId === undefined) === (resolvedOperationId === undefined),
  "Operation IDs must both be present or both be absent for a legacy response.");

export const proposalMetadata = { aiNote: text.min(1).max(2000).optional(), supersedesPendingChangeId: id.optional() };

export function pendingOutcome<S extends z.ZodType>(pendingChange: S) {
  return z.looseObject({ outcome: z.literal("PENDING_CHANGE"), pendingChange });
}
