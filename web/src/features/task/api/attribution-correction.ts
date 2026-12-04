import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { request, TransportError } from '../../../lib/http';
import { id, reference, timestamp } from '../../../../../local/src/protocol/primitives.js';
import type { AppliedAttributionCorrection, AttributionCorrectionPreview } from '../types/attribution-correction';

const goalId = z.string().regex(/^[0-9]{1,19}$/);
export const attributionScope = z.strictObject({
  baseVersion: z.number().int().min(0),
  dateFrom: z.iso.date(),
  dateTo: z.iso.date(),
  fromGoalId: goalId,
  toGoalId: goalId.nullable(),
}).refine(scope => scope.dateFrom <= scope.dateTo && scope.fromGoalId !== scope.toGoalId);

type Scope = z.infer<typeof attributionScope>;

function path(taskId: string) {
  return '/api/tasks/' + encodeURIComponent(taskId) + '/attribution-corrections';
}

export function useAttributionCorrectionPreview(taskId: string, scope: Scope | undefined) {
  return useQuery({
    queryKey: ['tasks', 'attribution-correction-preview', taskId, scope],
    enabled: scope != null,
    retry: false,
    gcTime: 0,
    queryFn: ({ signal }) => request<AttributionCorrectionPreview>(path(taskId) + '/preview', {
      method: 'POST', readOnly: true, json: scope, signal,
    }).then(response => response.data.data),
  });
}

const appliedCorrection = z.object({
  outcome: z.literal('APPLIED'),
  correction: z.object({
    correctionId: id, taskId: id, dateFrom: z.iso.date(), dateTo: z.iso.date(), confirmedAt: timestamp,
    fromGoal: reference.extend({ type: z.literal('GOAL') }), toGoal: reference.extend({ type: z.literal('GOAL') }).nullable(),
  }),
});

export async function correctTaskAttribution(taskId: string, input: Scope & { previewBasis: string }) {
  const { data: result, status } = await request<AppliedAttributionCorrection>(path(taskId), {
    method: 'POST', json: input,
    validateData: value => appliedCorrection.safeParse(value).success
      && value.correction.taskId === taskId && value.correction.dateFrom === input.dateFrom
      && value.correction.dateTo === input.dateTo && value.correction.fromGoal.id === input.fromGoalId
      && (value.correction.toGoal?.id ?? null) === input.toGoalId,
  });
  if (status !== 200 || result.code !== 'SUCCESS') throw new TransportError(true, undefined, true, status);
  return result.data;
}

const segmentEvidence = z.object({
  segmentId: id, businessDate: z.iso.date(), startedAt: timestamp, endedAt: timestamp.nullable(),
  voided: z.boolean(), goals: z.array(reference.extend({ type: z.literal('GOAL') })),
});
const segmentEvidenceList = z.object({ items: z.array(segmentEvidence), total: z.number().int().nonnegative() });
export type CorrectionSegment = z.infer<typeof segmentEvidence>;

export async function readCorrectionSegments(taskId: string, scope: Pick<Scope, 'dateFrom' | 'dateTo'>) {
  const query = new URLSearchParams({ dateFrom: scope.dateFrom, dateTo: scope.dateTo });
  const { data: { data } } = await request<z.infer<typeof segmentEvidenceList>>(path(taskId) + '?' + query, {
    validateData: value => segmentEvidenceList.safeParse(value).success,
  });
  return data.items;
}
