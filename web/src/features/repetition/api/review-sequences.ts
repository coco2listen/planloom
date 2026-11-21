import { z } from 'zod';
import { request } from '../../../lib/http';
import type { ReviewSequence } from '../types/repetition';

const intervalSchema = z.object({
  round: z.int().min(1).max(5),
  days: z.int().min(1).max(2_147_483_647),
});

const updateIntervalsSchema = z.object({
  baseVersion: z.int().nonnegative(),
  intervals: z.array(intervalSchema).min(1),
});

export type ReviewInterval = z.infer<typeof intervalSchema>;

export function updateReviewIntervals(id: string, baseVersion: number, intervals: ReviewInterval[], headers: HeadersInit) {
  return request<ReviewSequence>(`/api/review-sequences/${id}/intervals`, {
    method: 'PATCH', json: updateIntervalsSchema.parse({ baseVersion, intervals }), headers,
  });
}

export function transitionReviewSequence(id: string, action: 'pause' | 'resume', baseVersion: number, headers: HeadersInit) {
  return request<ReviewSequence>(`/api/review-sequences/${id}/${action}`, {
    method: 'POST', json: { baseVersion }, headers,
  });
}
