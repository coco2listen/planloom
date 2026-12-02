import type { z } from 'zod';
import type { createQuickFeedbackSchema, recordActivityResultSchema, updateQuickFeedbackSchema } from './validation';
import { request } from '../../../lib/http';
import { writeWithReceipt } from '../../../lib/write-with-receipt';
import type { ApiResponse } from '../../../types/api';
import type { TaskCompletionResult } from '../../task/types/task';
import type { DayPlanItemVO } from '../../dayplan/types/dayplan';
import type {
  CreatePlanItemSegmentDTO, CreateScheduleActivityDTO, CreateUnplannedActivityDTO, CreateUnplannedActivitySegmentDTO,
  ExecutionSegmentVO, QuickFeedbackVO, StartPlanItemTimerDTO, StartUnplannedActivityTimerDTO, StopTimerDTO,
  UnplannedActivityDeletionPreviewVO, UnplannedActivityVO, UpdateExecutionSegmentDTO, UpdateExecutionStatusDTO, UpdatePlanItemExecutionDTO,
  UpdateUnplannedActivityDTO, VersionedActionDTO,
} from '../types/execution';

export interface ExecutionWrite<Payload, Response> {
  write: (payload: Payload, headers: HeadersInit) => Promise<ApiResponse<Response>>;
  readResult: (payload: Payload, headers: HeadersInit) => Promise<boolean>;
}

function executionWrite<Payload, Response>(path: string, method: 'POST' | 'PATCH'): ExecutionWrite<Payload, Response> {
  const { write, receipt } = writeWithReceipt<Payload, Response, { committed: boolean }>(path, method);
  return { write, readResult: async (json, headers) => (await receipt(json, headers)).data.data.committed };
}

export function createUnplannedActivity(date: string) {
  return executionWrite<CreateUnplannedActivityDTO, UnplannedActivityVO>(`/api/days/${date}/unplanned-activities`, 'POST');
}

export async function ensureScheduleActivity(date: string, json: CreateScheduleActivityDTO, headers: HeadersInit) {
  const { data } = await request<UnplannedActivityVO>(`/api/days/${date}/schedule-activities`, { method: 'POST', json, headers });
  return data.data;
}

export function updateUnplannedActivity(id: string) {
  return executionWrite<UpdateUnplannedActivityDTO, UnplannedActivityVO>(`/api/unplanned-activities/${id}`, 'PATCH');
}

export function recordActivityResult(id: string) {
  return executionWrite<z.output<typeof recordActivityResultSchema>, UnplannedActivityVO>(
    `/api/unplanned-activities/${id}/execution-result`, 'POST');
}

export function previewUnplannedActivityDeletion(id: string, signal?: AbortSignal) {
  return request<UnplannedActivityDeletionPreviewVO>(`/api/unplanned-activities/${id}/deletion-preview`, {
    method: 'POST', readOnly: true, signal,
  });
}

export function deleteUnplannedActivity(id: string, baseVersion: number, previewBasis: string, headers: HeadersInit) {
  const query = new URLSearchParams({ baseVersion: String(baseVersion), previewBasis });
  return request<null>(`/api/unplanned-activities/${id}?${query}`, { method: 'DELETE', headers });
}

export function updatePlanItemExecution(id: string) {
  return executionWrite<UpdatePlanItemExecutionDTO, DayPlanItemVO>(`/api/plan-items/${id}/execution`, 'PATCH');
}

export function executionStatusWrite(id: string) {
  return executionWrite<UpdateExecutionStatusDTO, DayPlanItemVO>(`/api/plan-items/${id}/execution/status`, 'POST');
}

export function updatePlanItemExecutionStatus(id: string, payload: UpdateExecutionStatusDTO, headers: HeadersInit) {
  return executionStatusWrite(id).write(payload, headers);
}

export function completePlanItemWithTaskWrite(id: string) {
  return executionWrite<{
    baseVersion: number;
    taskBaseVersion: number;
    taskPreviewBasis: string;
    stopRunningSegmentId?: string;
  }, { planItem: DayPlanItemVO; task: TaskCompletionResult }>(
    `/api/plan-items/${id}/execution/complete-with-task`, 'POST');
}

export function completePlanItemWithTask(id: string,
  payload: Parameters<ReturnType<typeof completePlanItemWithTaskWrite>['write']>[0], headers: HeadersInit) {
  return completePlanItemWithTaskWrite(id).write(payload, headers);
}

export function createQuickFeedback(id: string) {
  return executionWrite<z.output<typeof createQuickFeedbackSchema>, QuickFeedbackVO>(`/api/plan-items/${id}/quick-feedback`, 'POST');
}

export function updateQuickFeedback(id: string) {
  return executionWrite<z.output<typeof updateQuickFeedbackSchema>, QuickFeedbackVO>(`/api/quick-feedback/${id}`, 'PATCH');
}

export function setQuickFeedbackVoided(id: string, voided: boolean) {
  const action = voided ? 'void' : 'restore';
  return executionWrite<VersionedActionDTO, QuickFeedbackVO>(`/api/quick-feedback/${id}/${action}`, 'POST');
}

export const startPlanItemTimer = (id: string) =>
  writeWithReceipt<StartPlanItemTimerDTO, ExecutionSegmentVO>(`/api/plan-items/${id}/timer`, 'POST');

export const startUnplannedActivityTimer = (id: string) =>
  writeWithReceipt<StartUnplannedActivityTimerDTO, ExecutionSegmentVO>(`/api/unplanned-activities/${id}/timer`, 'POST');

export const stopTimer = (id: string) =>
  writeWithReceipt<StopTimerDTO, ExecutionSegmentVO>(`/api/execution-segments/${id}/stop`, 'POST');

export function createPlanItemExecutionSegment(id: string) {
  return executionWrite<CreatePlanItemSegmentDTO, ExecutionSegmentVO>(`/api/plan-items/${id}/execution-segments`, 'POST');
}

export function createUnplannedActivityExecutionSegment(id: string) {
  return executionWrite<CreateUnplannedActivitySegmentDTO, ExecutionSegmentVO>(`/api/unplanned-activities/${id}/execution-segments`, 'POST');
}

export function updateExecutionSegment(id: string) {
  return executionWrite<UpdateExecutionSegmentDTO, ExecutionSegmentVO>(`/api/execution-segments/${id}`, 'PATCH');
}

function executionFact<Response>(path: string, baseVersion: number) {
  return {
    setVoided: (voided: boolean, payload: VersionedActionDTO, headers: HeadersInit) =>
      request<Response>(`${path}/${voided ? 'void' : 'restore'}`, { method: 'POST', json: payload, headers }),
    remove: (headers: HeadersInit) =>
      request<null>(`${path}?baseVersion=${baseVersion}`, { method: 'DELETE', headers }),
  };
}

export const segmentFact = (id: string, version: number) =>
  executionFact<ExecutionSegmentVO>(`/api/execution-segments/${id}`, version);

export const deleteQuickFeedback = (id: string, version: number, headers: HeadersInit) =>
  executionFact<QuickFeedbackVO>(`/api/quick-feedback/${id}`, version).remove(headers);

export function noteFact(owner: 'PLAN_ITEM' | 'UNPLANNED_ACTIVITY', id: string, version: number) {
  return owner === 'PLAN_ITEM'
    ? executionFact<DayPlanItemVO>(`/api/plan-items/${id}/execution/note`, version)
    : executionFact<UnplannedActivityVO>(`/api/unplanned-activities/${id}/note`, version);
}

export function setActivityVoided(id: string, voided: boolean, payload: VersionedActionDTO, headers: HeadersInit) {
  return request<UnplannedActivityVO>(`/api/unplanned-activities/${id}/${voided ? 'void' : 'restore'}`, {
    method: 'POST', json: payload, headers,
  });
}
