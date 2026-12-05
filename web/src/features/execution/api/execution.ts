import type { z } from 'zod';
import type { createQuickFeedbackSchema, recordActivityResultSchema, updateQuickFeedbackSchema } from './validation';
import { request } from '../../../lib/http';
import { isWrittenPlanItem } from '../../dayplan/api/dayplan';
import type { TaskCompletionResult } from '../../task/types/task';
import type { ApiResponse } from '../../../types/api';
import type { DayPlanItemVO } from '../../dayplan/types/dayplan';
import type {
  CreatePlanItemSegmentDTO, CreateScheduleActivityDTO, DispositionVO, CreateUnplannedActivityDTO, CreateUnplannedActivitySegmentDTO,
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
    method: 'POST', signal,
  });
}

export function deleteUnplannedActivity(id: string) {
  return request<null>(`/api/unplanned-activities/${id}`, { method: 'DELETE', validateData: value => value === null });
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
    stopRunningSegmentId?: string;
  }, { planItem: DayPlanItemVO; task: TaskCompletionResult }>(
    `/api/plan-items/${id}/execution/complete-with-task`, 'POST', value => isWrittenPlanItem(value?.planItem, id)
      && value.task?.task?.status === 'COMPLETED' && typeof value.task?.taskId === 'string');
}

export function completePlanItemWithTask(id: string,
  payload: Parameters<ReturnType<typeof completePlanItemWithTaskWrite>['write']>[0]) {
  return completePlanItemWithTaskWrite(id).write(payload);
}

export function updateDisposition(owner: 'PLAN_ITEM' | 'UNPLANNED_ACTIVITY', id: string) {
  type Payload = { disposition: DispositionVO | null };
  if (owner === 'PLAN_ITEM') {
    return executionWrite<Payload, DayPlanItemVO>(`/api/plan-items/${id}/disposition`, 'PATCH',
      value => isWrittenPlanItem(value, id));
  }
  return executionWrite<Payload, UnplannedActivityVO>(`/api/unplanned-activities/${id}/disposition`, 'PATCH',
    value => writtenActivity(value, id));
}

export function createQuickFeedback(owner: 'PLAN_ITEM' | 'UNPLANNED_ACTIVITY', id: string) {
  const collection = owner === 'PLAN_ITEM' ? 'plan-items' : 'unplanned-activities';
  return executionWrite<z.output<typeof createQuickFeedbackSchema>, QuickFeedbackVO>(`/api/${collection}/${id}/quick-feedback`,
    'POST', value => writtenFeedback(value) && (owner === 'PLAN_ITEM' ? value.planItemId : value.unplannedActivityId) === id);
}

function feedbackPath(row: QuickFeedbackVO) {
  return row.unplannedActivityId
    ? `/api/unplanned-activities/${row.unplannedActivityId}/quick-feedback/${row.kind}`
    : `/api/quick-feedback/${row.quickFeedbackId}`;
}

export function updateQuickFeedback(row: QuickFeedbackVO) {
  return executionWrite<z.output<typeof updateQuickFeedbackSchema>, QuickFeedbackVO>(
    feedbackPath(row), 'PATCH', value => writtenFeedback(value, row.quickFeedbackId));
}

export function deleteQuickFeedback(row: QuickFeedbackVO) {
  const query = row.unplannedActivityId ? '' : `?baseVersion=${row.version}`;
  return request<null>(feedbackPath(row) + query, { method: 'DELETE', validateData: value => value === null });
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
