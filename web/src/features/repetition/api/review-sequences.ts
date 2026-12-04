import { z } from 'zod';
import { request } from '../../../lib/http';
import { readTaskDetail } from '../../task/api/tasks';
import { findHistoryEvidence } from '../../audit/api/history';
import type { HistoryEntry } from '../../audit/types/history';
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

type ReviewRound = { reviewSequenceId: string; round: number };
type ReviewPassObservation = {
  operationId: string;
  covered: ReturnType<typeof scopedPasses>;
};

function scopedPasses(entry: HistoryEntry, carrier: ReviewPassCarrier, undo = false) {
  const carrierId = 'planItemId' in carrier ? carrier.planItemId : carrier.unplannedActivityId;
  const carrierType = 'planItemId' in carrier ? 'PLAN_ITEM' : 'UNPLANNED_ACTIVITY';
  return entry.changes.flatMap(change => {
    const value = undo ? change.oldValue : change.newValue;
    if (value?.type !== 'REVIEW_PASS' || value.reviewPass.carrier.type !== carrierType
      || value.reviewPass.carrier.id !== carrierId) return [];
    return [{ id: change.subject.id, ...value.reviewPass }];
  });
}

function matchingRound(pass: { id: string; roundNo: number }, scope: ReviewRound) {
  return pass.id === scope.reviewSequenceId && pass.roundNo === scope.round;
}

export async function findReviewPassToUndo(taskId: string, primary: ReviewRound, carrier: ReviewPassCarrier,
  row: ReviewSequence['rounds'][number]): Promise<ReviewPassObservation | undefined> {
  const { entry } = await findHistoryEvidence('TASK', taskId, operation =>
    operation.operationType === 'CONFIRM_REVIEW_PASS' && !!row.passConfirmedAt
    && Date.parse(operation.occurredAt) === Date.parse(row.passConfirmedAt)
    && scopedPasses(operation, carrier).some(pass => matchingRound(pass, primary)
      && pass.completionBusinessDate === row.passBusinessDate));
  if (entry) return { operationId: entry.operationId, covered: scopedPasses(entry, carrier) };
}

export async function observeReviewUndo(taskId: string, carrier: ReviewPassCarrier, anchor?: ReviewPassObservation) {
  if (!anchor) return '尚未读到原确认组。自动核实最多检查五页任务历史。';
  const [{ review }, history] = await Promise.all([
    readTaskDetail(taskId),
    findHistoryEvidence('TASK', taskId, entry => {
      if (entry.operationType !== 'UNDO_REVIEW_PASS') return false;
      const covered = scopedPasses(entry, carrier, true);
      return covered.length === anchor.covered.length && covered.every(pass =>
        pass.confirmedOperationId === anchor.operationId && anchor.covered.some(original =>
          original.id === pass.id && original.roundNo === pass.roundNo
          && original.completionBusinessDate === pass.completionBusinessDate));
    }),
  ]);
  const rounds = anchor.covered.map(pass => {
    const sequence = review.sequences.find(sequence => sequence.reviewSequenceId === pass.id);
    const row = sequence?.rounds.find(row => row.round === pass.roundNo);
    const name = sequence?.learningCompletion?.topic ?? (sequence?.learningCompletion ? '整项学习' : '复习序列');
    return { cleared: row?.passBusinessDate === null, current: `${name}第 ${pass.roundNo} 轮` +
      (row?.passBusinessDate ? `当前于 ${row.passBusinessDate} 达标` : '当前未见有效达标') };
  });
  if (history.entry && rounds.every(row => row.cleared)) return true;
  const fact = history.entry ? '已读到原确认组的撤销记录。'
    : '尚未读到原确认组的撤销记录。' + (history.olderVersionsAvailable ? '自动核实最多检查五页任务历史。' : '');
  return fact + rounds.map(row => row.current).join('，') + '。';
}

export async function observeReviewPass(taskId: string, primary: ReviewRound, carrier: ReviewPassCarrier,
  additionalCoverage: z.output<typeof confirmReviewPassSchema>['additionalCoverage']) {
  const { review } = await readTaskDetail(taskId);
  const requested = [primary, ...(additionalCoverage ?? [])];
  const current = (id: string, round: number) => review.sequences.find(sequence => sequence.reviewSequenceId === id)
    ?.rounds.find(row => row.round === round);
  const { entry, olderVersionsAvailable } = await findHistoryEvidence('TASK', taskId, operation => {
    if (operation.operationType !== 'CONFIRM_REVIEW_PASS') return false;
    const covered = scopedPasses(operation, carrier);
    return covered.length === requested.length && requested.every(scope => covered.some(pass => matchingRound(pass, scope)))
      && covered.every(pass => {
        const row = current(pass.id, pass.roundNo);
        return row?.passConfirmedAt && row.passBusinessDate === pass.completionBusinessDate
          && Date.parse(row.passConfirmedAt) === Date.parse(operation.occurredAt);
      });
  });
  if (entry) return true;
  const rounds = requested.map(({ reviewSequenceId, round }) => {
    const row = current(reviewSequenceId, round);
    return row?.passBusinessDate ? `第 ${round} 轮于 ${row.passBusinessDate} 达标` : `第 ${round} 轮未见有效达标`;
  });
  return rounds.join('，') + '。当前证据尚未核实整组变化。' +
    (olderVersionsAvailable ? '自动核实最多检查五页任务历史。' : '');
}
