import { writeWithReceipt } from '../../../lib/write-with-receipt';
import { z } from 'zod';
import { request } from '../../../lib/http';
import type { ReviewSequence } from '../types/repetition';

const intervalSchema = z.object({
  round: z.int32().positive(),
  days: z.int32().nonnegative(),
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

export function appendReviewRound(id: string, baseVersion: number, days: number) {
  const json = z.object({ baseVersion: z.int().nonnegative(), days: z.int32().nonnegative() }).parse({ baseVersion, days });
  return request<ReviewSequence>(`/api/review-sequences/${id}/append-round`, { method: 'POST', json });
}

export function endReviewSequence(id: string, baseVersion: number) {
  const json = z.object({ baseVersion: z.int().nonnegative() }).parse({ baseVersion });
  return request<ReviewSequence>(`/api/review-sequences/${id}/end`, { method: 'POST', json });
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
    method: 'POST', json: passCarrierSchema.parse(carrier), readOnly: true, signal,
  });
}

const confirmReviewPassSchema = z.object({
  baseVersion: z.int().nonnegative(),
  carrier: passCarrierSchema,
  additionalCoverage: z.array(z.object({
    reviewSequenceId: z.string().regex(/^\d{1,19}$/),
    round: z.int32().positive(),
    baseVersion: z.int().nonnegative(),
  })).optional(),
  execution: z.object({
    baseVersion: z.int().nonnegative(),
    stopRunningSegmentId: z.string().regex(/^\d{1,19}$/).optional(),
  }).optional(),
});

export function confirmReviewPassWrite(id: string, round: number) {
  const endpoint = writeWithReceipt<z.output<typeof confirmReviewPassSchema>, ReviewSequence, { committed: boolean }>(
    `/api/review-sequences/${id}/rounds/${round}/pass`, 'POST');
  return {
    write: (value: z.input<typeof confirmReviewPassSchema>, headers: HeadersInit) =>
      endpoint.write(confirmReviewPassSchema.parse(value), headers),
    receipt: (value: z.input<typeof confirmReviewPassSchema>, headers: HeadersInit) =>
      endpoint.receipt(confirmReviewPassSchema.parse(value), headers),
  };
}

export function undoReviewPass(id: string, round: number, baseVersion: number, headers: HeadersInit) {
  const json = z.object({ baseVersion: z.int().nonnegative() }).parse({ baseVersion });
  return request<ReviewSequence>(`/api/review-sequences/${id}/rounds/${round}/pass/undo`, {
    method: 'POST', json, headers,
  });
}
