import type { z } from 'zod';
import type { createQuickFeedbackSchema, recordActivityResultSchema, updateQuickFeedbackSchema } from './validation';
import { request } from '../../../lib/http';
import type { ApiResponse } from '../../../types/api';
import { readTaskDetail } from '../../task/api/tasks';
import { findHistoryEvidence } from '../../audit/api/history';
import { taskStatuses, type TaskCompletionPreview, type TaskCompletionResult } from '../../task/types/task';
import type { DayPlanItemVO, DayPlanVO } from '../../dayplan/types/dayplan';
import { getDayPlan, isWrittenPlanItem } from '../../dayplan/api/dayplan';
import type {
  CreatePlanItemSegmentDTO, CreateScheduleActivityDTO, CreateUnplannedActivityDTO, CreateUnplannedActivitySegmentDTO,
  ExecutionSegmentVO, QuickFeedbackVO, StartPlanItemTimerDTO, StartUnplannedActivityTimerDTO, StopTimerDTO,
  UnplannedActivityDeletionPreviewVO, UnplannedActivityVO, UpdateExecutionSegmentDTO, UpdateExecutionStatusDTO, UpdatePlanItemExecutionDTO,
  UpdateUnplannedActivityDTO, VersionedActionDTO,
} from '../types/execution';

export interface ExecutionWrite<Payload, Response> {
  write: (payload: Payload) => Promise<ApiResponse<Response>>;
}

function executionWrite<Payload, Response>(path: string, method: 'POST' | 'PATCH',
  validateData: (value: Response) => boolean): ExecutionWrite<Payload, Response> {
  return { write: json => request<Response>(path, { method, json, validateData }) };
}

function writtenActivity(value: UnplannedActivityVO, id?: string) {
  return typeof value?.unplannedActivityId === 'string' && (id === undefined || value.unplannedActivityId === id)
    && Number.isInteger(value?.version) && Array.isArray(value?.segments);
}

function writtenSegment(value: ExecutionSegmentVO, id?: string) {
  return typeof value?.segmentId === 'string' && (id === undefined || value.segmentId === id)
    && Number.isInteger(value?.version) && (value?.state === 'RUNNING' || value?.state === 'ENDED');
}

function writtenFeedback(value: QuickFeedbackVO, id?: string) {
  return typeof value?.quickFeedbackId === 'string' && (id === undefined || value.quickFeedbackId === id)
    && Number.isInteger(value?.version);
}

export function createUnplannedActivity(date: string) {
  return executionWrite<CreateUnplannedActivityDTO, UnplannedActivityVO>(`/api/days/${date}/unplanned-activities`, 'POST', writtenActivity);
}

export async function ensureScheduleActivity(date: string, json: CreateScheduleActivityDTO) {
  const { data } = await request<UnplannedActivityVO>(`/api/days/${date}/schedule-activities`, {
    method: 'POST', json, validateData: writtenActivity,
  });
  return data.data;
}

export function updateUnplannedActivity(id: string) {
  return executionWrite<UpdateUnplannedActivityDTO, UnplannedActivityVO>(`/api/unplanned-activities/${id}`, 'PATCH', value => writtenActivity(value, id));
}

export function recordActivityResult(id: string) {
  return executionWrite<z.output<typeof recordActivityResultSchema>, UnplannedActivityVO>(
    `/api/unplanned-activities/${id}/execution-result`, 'POST', value => writtenActivity(value, id));
}

export function previewUnplannedActivityDeletion(id: string, signal?: AbortSignal) {
  return request<UnplannedActivityDeletionPreviewVO>(`/api/unplanned-activities/${id}/deletion-preview`, {
    method: 'POST', readOnly: true, signal,
  });
}

export function deleteUnplannedActivity(id: string, baseVersion: number, previewBasis: string) {
  const query = new URLSearchParams({ baseVersion: String(baseVersion), previewBasis });
  return request<null>(`/api/unplanned-activities/${id}?${query}`, { method: 'DELETE', validateData: value => value === null });
}

export function updatePlanItemExecution(id: string) {
  return executionWrite<UpdatePlanItemExecutionDTO, DayPlanItemVO>(`/api/plan-items/${id}/execution`, 'PATCH', value => isWrittenPlanItem(value, id));
}

export function executionStatusWrite(id: string) {
  return executionWrite<UpdateExecutionStatusDTO, DayPlanItemVO>(`/api/plan-items/${id}/execution/status`, 'POST', value => isWrittenPlanItem(value, id));
}

export function updatePlanItemExecutionStatus(id: string, payload: UpdateExecutionStatusDTO) {
  return executionStatusWrite(id).write(payload);
}

export function completePlanItemWithTaskWrite(id: string) {
  return executionWrite<{
    baseVersion: number;
    taskBaseVersion: number;
    taskPreviewBasis: string;
    stopRunningSegmentId?: string;
  }, { planItem: DayPlanItemVO; task: TaskCompletionResult }>(
    `/api/plan-items/${id}/execution/complete-with-task`, 'POST', value => isWrittenPlanItem(value?.planItem, id)
      && value.task?.task?.status === 'COMPLETED' && typeof value.task?.taskId === 'string');
}

export function completePlanItemWithTask(id: string,
  payload: Parameters<ReturnType<typeof completePlanItemWithTaskWrite>['write']>[0]) {
  return completePlanItemWithTaskWrite(id).write(payload);
}

export function createQuickFeedback(id: string) {
  return executionWrite<z.output<typeof createQuickFeedbackSchema>, QuickFeedbackVO>(`/api/plan-items/${id}/quick-feedback`, 'POST', value => writtenFeedback(value) && value.planItemId === id);
}

export function updateQuickFeedback(id: string) {
  return executionWrite<z.output<typeof updateQuickFeedbackSchema>, QuickFeedbackVO>(`/api/quick-feedback/${id}`, 'PATCH', value => writtenFeedback(value, id));
}

export function setQuickFeedbackVoided(id: string, voided: boolean) {
  const action = voided ? 'void' : 'restore';
  return executionWrite<VersionedActionDTO, QuickFeedbackVO>(`/api/quick-feedback/${id}/${action}`, 'POST', value => writtenFeedback(value, id));
}

export const startPlanItemTimer = (id: string) =>
  executionWrite<StartPlanItemTimerDTO, ExecutionSegmentVO>(`/api/plan-items/${id}/timer`, 'POST', value => writtenSegment(value) && value.ownerId === id && value.ownerType === 'PLAN_ITEM');

export const startUnplannedActivityTimer = (id: string) =>
  executionWrite<StartUnplannedActivityTimerDTO, ExecutionSegmentVO>(`/api/unplanned-activities/${id}/timer`, 'POST', value => writtenSegment(value) && value.ownerId === id && value.ownerType === 'UNPLANNED_ACTIVITY');

export const stopTimer = (id: string) =>
  executionWrite<StopTimerDTO, ExecutionSegmentVO>(`/api/execution-segments/${id}/stop`, 'POST', value => writtenSegment(value, id) && value.state === 'ENDED');

export function createPlanItemExecutionSegment(id: string) {
  return executionWrite<CreatePlanItemSegmentDTO, ExecutionSegmentVO>(`/api/plan-items/${id}/execution-segments`, 'POST', value => writtenSegment(value) && value.ownerId === id && value.ownerType === 'PLAN_ITEM');
}

export function createUnplannedActivityExecutionSegment(id: string) {
  return executionWrite<CreateUnplannedActivitySegmentDTO, ExecutionSegmentVO>(`/api/unplanned-activities/${id}/execution-segments`, 'POST', value => writtenSegment(value) && value.ownerId === id && value.ownerType === 'UNPLANNED_ACTIVITY');
}

export function updateExecutionSegment(id: string) {
  return executionWrite<UpdateExecutionSegmentDTO, ExecutionSegmentVO>(`/api/execution-segments/${id}`, 'PATCH', value => writtenSegment(value, id));
}

function executionFact<Response>(path: string, baseVersion: number, validateData: (value: Response) => boolean) {
  return {
    setVoided: (voided: boolean, payload: VersionedActionDTO) =>
      request<Response>(`${path}/${voided ? 'void' : 'restore'}`, { method: 'POST', json: payload, validateData }),
    remove: () =>
      request<null>(`${path}?baseVersion=${baseVersion}`, { method: 'DELETE', validateData: value => value === null }),
  };
}

export const segmentFact = (id: string, version: number) =>
  executionFact<ExecutionSegmentVO>(`/api/execution-segments/${id}`, version, value => writtenSegment(value, id));

export const deleteQuickFeedback = (id: string, version: number) =>
  executionFact<QuickFeedbackVO>(`/api/quick-feedback/${id}`, version, value => writtenFeedback(value, id)).remove();

export function noteFact(owner: 'PLAN_ITEM' | 'UNPLANNED_ACTIVITY', id: string, version: number) {
  return owner === 'PLAN_ITEM'
    ? executionFact<DayPlanItemVO>(`/api/plan-items/${id}/execution/note`, version, value => isWrittenPlanItem(value, id))
    : executionFact<UnplannedActivityVO>(`/api/unplanned-activities/${id}/note`, version, value => writtenActivity(value, id));
}

export function setActivityVoided(id: string, voided: boolean, payload: VersionedActionDTO) {
  return request<UnplannedActivityVO>(`/api/unplanned-activities/${id}/${voided ? 'void' : 'restore'}`, {
    method: 'POST', json: payload, validateData: value => writtenActivity(value, id),
  });
}

export async function readExecutionDay(date: string) {
  return (await getDayPlan(date)).data.data;
}

export function findActivity(day: DayPlanVO, id: string) {
  return [...day.unplannedActivities, ...(day.scheduleActivities ?? [])].find(activity => activity.unplannedActivityId === id);
}

export function findSegment(day: DayPlanVO, id: string) {
  if (day.runningTimer?.segmentId === id) return day.runningTimer;
  return [...day.items.flatMap(row => row.execution.segments),
    ...[...day.unplannedActivities, ...(day.scheduleActivities ?? [])].flatMap(row => row.segments)]
    .find(segment => segment.segmentId === id);
}

export async function readStoppedSegment(segment: ExecutionSegmentVO) {
  const day = await readExecutionDay(segment.ownerBusinessDate ?? segment.businessDate);
  return findSegment(day, segment.segmentId);
}

export type ExecutionDeletionTarget = 'EXECUTION_SEGMENT' | 'UNPLANNED_ACTIVITY' | 'QUICK_FEEDBACK'
  | 'PLAN_ITEM_NOTE' | 'UNPLANNED_ACTIVITY_NOTE';

export async function readExecutionDeletion(date: string, targetType: ExecutionDeletionTarget, targetId: string) {
  const query = new URLSearchParams({ targetType, targetId });
  const response = await request<{ targetType: ExecutionDeletionTarget; targetId: string;
    operationAffectedBusinessDate: string; operationId: string } | null>(`/api/days/${date}/execution-deletions?${query}`);
  const record = response.data.data;
  return record?.targetType === targetType && record.targetId === targetId && record.operationAffectedBusinessDate === date
    ? record : null;
}

export async function observePlanCompletion(plan: {
  businessDate: string; itemId: string; stopRunningSegmentId?: string; stopBusinessDate?: string;
}, taskId?: string, expected?: Pick<TaskCompletionPreview, 'completionBusinessDate' | 'reviewSequenceWillStart'>) {
  const day = await readExecutionDay(plan.businessDate);
  const item = day.items.find(row => row.planItemId === plan.itemId);
  const stopDate = plan.stopBusinessDate ?? plan.businessDate;
  const stopped = !plan.stopRunningSegmentId || findSegment(
    stopDate === plan.businessDate ? day : await readExecutionDay(stopDate), plan.stopRunningSegmentId,
  )?.state === 'ENDED';
  const itemComplete = item?.execution.status === 'COMPLETED';
  const fields = [itemComplete ? '当前计划项已完成' : '当前未读到计划项已完成'];
  if (plan.stopRunningSegmentId) fields.push(stopped ? '该执行时段已结束' : '该执行时段的结束状态待核实');
  let reached = itemComplete && stopped;
  if (taskId) {
    const { task, review } = await readTaskDetail(taskId);
    const status = await findHistoryEvidence('TASK', taskId, entry => entry.changes.some(change =>
      change.subject.type === 'TASK' && change.subject.id === taskId && change.field === 'STATUS'));
    const operation = status.entry;
    const proof = operation?.planItemCompletion;
    const sequence = proof?.reviewSequenceId ? review.sequences.find(row => row.reviewSequenceId === proof.reviewSequenceId) : undefined;
    const sequenceMatches = !proof?.reviewSequenceId || (sequence && sequence.status !== 'VOIDED'
      && sequence.baseBusinessDate === task.completedBusinessDate);
    const matchesPreview = !expected || (expected.completionBusinessDate === task.completedBusinessDate
      && expected.reviewSequenceWillStart === Boolean(proof?.reviewSequenceId));
    const linked = task.status === 'COMPLETED' && proof?.planItemId === plan.itemId && item?.task?.taskId === taskId
      && proof.stoppedSegmentId === plan.stopRunningSegmentId && task.completedAt && operation
      && Date.parse(task.completedAt) === Date.parse(operation.occurredAt) && sequenceMatches && matchesPreview;
    reached = reached && Boolean(linked);
    fields.push(`当前任务状态为「${taskStatuses[task.status]}」`);
    if (sequence) fields.push(`同一联合完成操作开启的复习序列开始于 ${sequence.baseBusinessDate}`);
    if (!linked) fields.push('尚无证据表明这些结果来自同一次联合完成');
    if (status.olderVersionsAvailable) fields.push('自动核实最多检查五页任务历史');
  }
  return { reached, observation: fields.join('，') + '。原请求结果仍待核实。' };
}
