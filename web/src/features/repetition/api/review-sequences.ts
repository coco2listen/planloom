import { z } from 'zod';
import { request } from '../../../lib/http';
import { readTaskDetail } from '../../task/api/tasks';
import { readEntityHistory } from '../../audit/api/history';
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

function writtenSequence(id: string) {
  return (value: ReviewSequence) => value?.reviewSequenceId === id
    && Number.isInteger(value?.version) && Array.isArray(value?.rounds);
}

export function updateReviewIntervals(id: string, baseVersion: number, intervals: ReviewInterval[]) {
  return request<ReviewSequence>(`/api/review-sequences/${id}/intervals`, {
    method: 'PATCH', json: updateIntervalsSchema.parse({ baseVersion, intervals }), validateData: writtenSequence(id),
  });
}

export function transitionReviewSequence(id: string, action: 'pause' | 'resume', baseVersion: number) {
  return request<ReviewSequence>(`/api/review-sequences/${id}/${action}`, {
    method: 'POST', json: { baseVersion }, validateData: writtenSequence(id),
  });
}

export function appendReviewRound(id: string, baseVersion: number, days: number) {
  const json = z.object({ baseVersion: z.int().nonnegative(), days: z.int32().nonnegative() }).parse({ baseVersion, days });
  return request<ReviewSequence>(`/api/review-sequences/${id}/append-round`, { method: 'POST', json, validateData: writtenSequence(id) });
}

export function endReviewSequence(id: string, baseVersion: number) {
  const json = z.object({ baseVersion: z.int().nonnegative() }).parse({ baseVersion });
  return request<ReviewSequence>(`/api/review-sequences/${id}/end`, { method: 'POST', json, validateData: writtenSequence(id) });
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
  return {
    write: (value: z.input<typeof confirmReviewPassSchema>) => request<ReviewSequence>(`/api/review-sequences/${id}/rounds/${round}/pass`, {
      method: 'POST', json: confirmReviewPassSchema.parse(value), validateData: writtenSequence(id),
    }),
  };
}

export function undoReviewPass(id: string, round: number, baseVersion: number) {
  const json = z.object({ baseVersion: z.int().nonnegative() }).parse({ baseVersion });
  return request<ReviewSequence>(`/api/review-sequences/${id}/rounds/${round}/pass/undo`, {
    method: 'POST', json, validateData: writtenSequence(id),
  });
}

export async function observeReviewPass(taskId: string, primary: { reviewSequenceId: string; round: number },
  carrier: ReviewPassCarrier, additionalCoverage: z.output<typeof confirmReviewPassSchema>['additionalCoverage'], undo = false) {
  const { review } = await readTaskDetail(taskId);
  const history = await readEntityHistory('TASK', taskId);
  const carrierId = 'planItemId' in carrier ? carrier.planItemId : carrier.unplannedActivityId;
  const carrierType = 'planItemId' in carrier ? 'PLAN_ITEM' : 'UNPLANNED_ACTIVITY';
  const requested = [primary, ...(additionalCoverage ?? [])];
  const current = (id: string, round: number) => review.sequences.find(sequence => sequence.reviewSequenceId === id)
    ?.rounds.find(row => row.round === round);
  const matches = history.items.find(entry => {
    if (entry.operationType !== (undo ? 'UNDO_REVIEW_PASS' : 'CONFIRM_REVIEW_PASS')) return false;
    const covered = entry.changes.flatMap(change => {
      const value = undo ? change.oldValue : change.newValue;
      if (value?.type !== 'REVIEW_PASS' || value.reviewPass.carrier.type !== carrierType || value.reviewPass.carrier.id !== carrierId) return [];
      return [{ id: change.subject.id, ...value.reviewPass }];
    });
    if (!covered.length || (!undo && covered.length !== requested.length)) return false;
    return requested.every(scope => covered.some(pass => pass.id === scope.reviewSequenceId && pass.roundNo === scope.round))
      && covered.every(pass => {
        const row = current(pass.id, pass.roundNo);
        return row && (undo ? row.passBusinessDate === null
          : row.passBusinessDate === pass.completionBusinessDate && row.passConfirmedAt === entry.occurredAt);
      });
  });
  if (matches) return true;
  const rounds = requested.map(({ reviewSequenceId, round }) => {
    const row = current(reviewSequenceId, round);
    return row?.passBusinessDate ? `第 ${round} 轮于 ${row.passBusinessDate} 达标` : `第 ${round} 轮未见有效达标`;
  });
  return rounds.join('，') + '。当前证据尚未核实整组变化。';
}
