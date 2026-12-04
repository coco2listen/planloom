import { z } from "zod/v4";
import { ruleCreatePreview, ruleScopePreview, ruleStatusPreview } from "./rule-preview.js";
import type { WriteReadBack } from "./http.js";
import { id, queryPath, text } from "./schemas.js";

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

export async function readProposalCandidates(
  read: Parameters<WriteReadBack>[0], targetType: "GOAL" | "MILESTONE" | "TASK", targetId: string, changeType: string,
) {
  const { data } = await read({
    path: queryPath("/api/pending-changes", { targetType, targetId, limit: 10,
      status: ["PENDING", "APPLIED", "REJECTED", "INVALIDATED", "SUPERSEDED"] }),
    responses: { 200: z.object({ items: z.array(pendingChangeResponse), nextCursor: text.nullable() }) },
  });
  return { goalReached: false, fields: {
    proposals: data.items.filter(change => change.changeType === changeType), nextCursor: data.nextCursor,
  } };
}
