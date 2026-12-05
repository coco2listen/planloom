import { z } from 'zod';
import { request } from '../../../lib/http';
import type { ReviewSequence } from '../types/repetition';

const intervalSchema = z.object({
  round: z.int32().positive(),
  days: z.int32().nonnegative(),
});

const updateIntervalsSchema = z.object({
  intervals: z.array(intervalSchema).min(1),
});

export type ReviewInterval = z.infer<typeof intervalSchema>;

function writtenSequence(id: string) {
  return (value: ReviewSequence) => value?.reviewSequenceId === id
    && Array.isArray(value?.rounds);
}

export function updateReviewIntervals(id: string, intervals: ReviewInterval[]) {
  return request<ReviewSequence>(`/api/review-sequences/${id}/intervals`, {
    method: 'PATCH', json: updateIntervalsSchema.parse({ intervals }), validateData: writtenSequence(id),
  });
}

export function transitionReviewSequence(id: string, action: 'pause' | 'resume') {
  return request<ReviewSequence>(`/api/review-sequences/${id}/${action}`, {
    method: 'POST', validateData: writtenSequence(id),
  });
}

export function appendReviewRound(id: string, days: number) {
  const json = z.object({ days: z.int32().nonnegative() }).parse({ days });
  return request<ReviewSequence>(`/api/review-sequences/${id}/append-round`, { method: 'POST', json, validateData: writtenSequence(id) });
}

export function endReviewSequence(id: string) {
  return request<ReviewSequence>(`/api/review-sequences/${id}/end`, { method: 'POST', validateData: writtenSequence(id) });
}

const passCarrierSchema = z.union([
  z.strictObject({ planItemId: z.string().regex(/^\d{1,19}$/) }),
  z.strictObject({ unplannedActivityId: z.string().regex(/^\d{1,19}$/) }),
]);
export type ReviewPassCarrier = z.output<typeof passCarrierSchema>;

export function previewReviewPassDate(id: string, round: number, carrier: ReviewPassCarrier,
  stopRunningSegmentId: string | undefined, signal: AbortSignal) {
  const query = stopRunningSegmentId ? `?stopRunningSegmentId=${encodeURIComponent(stopRunningSegmentId)}` : '';
  return request<{ completionBusinessDate: string }>(`/api/review-sequences/${id}/rounds/${round}/pass/preview${query}`, {
    method: 'POST', json: passCarrierSchema.parse(carrier), signal,
  });
}

const confirmReviewPassSchema = z.object({
  carrier: passCarrierSchema,
  additionalCoverage: z.array(z.object({
    reviewSequenceId: z.string().regex(/^\d{1,19}$/),
    round: z.int32().positive(),
  })).optional(),
  execution: z.object({
    stopRunningSegmentId: z.string().regex(/^\d{1,19}$/).optional(),
  }).optional(),
});

export function confirmReviewPassWrite(id: string, round: number) {
  return {
    write: (value: z.input<typeof confirmReviewPassSchema>) => request<ReviewSequence>(`/api/review-sequences/${id}/rounds/${round}/pass`, {
      method: 'POST', json: confirmReviewPassSchema.parse(value), validateData: writtenSequence(id),
    }),
  };
}

export function undoReviewPass(id: string, round: number) {
  return request<ReviewSequence>(`/api/review-sequences/${id}/rounds/${round}/pass/undo`, {
    method: 'POST', validateData: writtenSequence(id),
  });
}
