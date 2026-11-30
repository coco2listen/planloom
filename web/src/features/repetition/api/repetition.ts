import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { request } from '../../../lib/http';
import type { DueReviewRoundListVO, RepetitionSettingsVO } from '../types/repetition';

const interval = z.int().min(1).max(2_147_483_647);

export const repetitionSettingsSchema = z.object({
  baseVersion: z.int().nonnegative(),
  round1Days: interval,
  round2Days: interval,
  round3Days: interval,
  round4Days: interval,
  round5Days: interval,
});

export type UpdateRepetitionSettingsDTO = Pick<z.infer<typeof repetitionSettingsSchema>, 'baseVersion'>
  & Partial<Omit<z.infer<typeof repetitionSettingsSchema>, 'baseVersion'>>;

export function updateRepetitionSettings(payload: UpdateRepetitionSettingsDTO, headers: HeadersInit) {
  return request<RepetitionSettingsVO>('/api/repetition/settings', { method: 'PATCH', json: payload, headers });
}

export function readRepetitionSettingsResult(payload: UpdateRepetitionSettingsDTO, headers: HeadersInit) {
  return request<RepetitionSettingsVO | null>('/api/repetition/settings/result', { method: 'POST', readOnly: true, json: payload, headers });
}

export function useDueReviewRounds(date: string, enabled = true) {
  return useQuery({
    queryKey: ['due-review-rounds', date],
    queryFn: ({ signal }) => request<DueReviewRoundListVO>('/api/review-rounds/due?' + new URLSearchParams({ date }), { signal }),
    select: (response) => response.data.data,
    enabled,
  });
}
