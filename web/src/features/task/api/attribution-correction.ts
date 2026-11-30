import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { request } from '../../../lib/http';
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

export async function correctTaskAttribution(taskId: string, input: Scope & { previewBasis: string }, headers: HeadersInit) {
  const response = await request<AppliedAttributionCorrection>(path(taskId), {
    method: 'POST', json: input, headers,
  });
  return response.data.data;
}
