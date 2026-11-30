import type { z } from 'zod';
import type { createQuickFeedbackSchema, updateQuickFeedbackSchema } from './validation';
import { request } from '../../../lib/http';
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
  return {
    write: (json, headers) => request<Response>(path, { method, json, headers }),
    readResult: async (json, headers) => {
      const { data } = await request<{ committed: boolean }>(path + '/result', { method: 'POST', readOnly: true, json, headers });
      return data.data.committed;
    },
  };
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

export function voidUnplannedActivity(id: string, payload: VersionedActionDTO, headers: HeadersInit) {
  return request<UnplannedActivityVO>(`/api/unplanned-activities/${id}/void`, { method: 'POST', json: payload, headers });
}

export function restoreUnplannedActivity(id: string, payload: VersionedActionDTO, headers: HeadersInit) {
  return request<UnplannedActivityVO>(`/api/unplanned-activities/${id}/restore`, { method: 'POST', json: payload, headers });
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

export function deleteUnplannedActivityNote(id: string, baseVersion: number, headers: HeadersInit) {
  return request<null>(`/api/unplanned-activities/${id}/note?baseVersion=${baseVersion}`, { method: 'DELETE', headers });
}

export function voidUnplannedActivityNote(id: string, payload: VersionedActionDTO, headers: HeadersInit) {
  return request<UnplannedActivityVO>(`/api/unplanned-activities/${id}/note/void`, { method: 'POST', json: payload, headers });
}

export function restoreUnplannedActivityNote(id: string, payload: VersionedActionDTO, headers: HeadersInit) {
  return request<UnplannedActivityVO>(`/api/unplanned-activities/${id}/note/restore`, { method: 'POST', json: payload, headers });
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

export function completePlanItemWithTask(id: string, payload: {
  baseVersion: number;
  taskBaseVersion: number;
  taskPreviewBasis: string;
  stopRunningSegmentId?: string;
}, headers: HeadersInit) {
  return request<{ planItem: DayPlanItemVO; task: TaskCompletionResult }>(
    `/api/plan-items/${id}/execution/complete-with-task`, { method: 'POST', json: payload, headers });
}

export function deletePlanItemNote(id: string, baseVersion: number, headers: HeadersInit) {
  return request<null>(`/api/plan-items/${id}/execution/note?baseVersion=${baseVersion}`, { method: 'DELETE', headers });
}

export function voidPlanItemNote(id: string, payload: VersionedActionDTO, headers: HeadersInit) {
  return request<DayPlanItemVO>(`/api/plan-items/${id}/execution/note/void`, { method: 'POST', json: payload, headers });
}

export function restorePlanItemNote(id: string, payload: VersionedActionDTO, headers: HeadersInit) {
  return request<DayPlanItemVO>(`/api/plan-items/${id}/execution/note/restore`, { method: 'POST', json: payload, headers });
}

export function createQuickFeedback(id: string) {
  return executionWrite<z.output<typeof createQuickFeedbackSchema>, QuickFeedbackVO>(`/api/plan-items/${id}/quick-feedback`, 'POST');
}

export function updateQuickFeedback(id: string) {
  return executionWrite<z.output<typeof updateQuickFeedbackSchema>, QuickFeedbackVO>(`/api/quick-feedback/${id}`, 'PATCH');
}

export function deleteQuickFeedback(id: string, baseVersion: number, headers: HeadersInit) {
  return request<null>(`/api/quick-feedback/${id}?baseVersion=${baseVersion}`, { method: 'DELETE', headers });
}

export function setQuickFeedbackVoided(id: string, voided: boolean) {
  const action = voided ? 'void' : 'restore';
  return executionWrite<VersionedActionDTO, QuickFeedbackVO>(`/api/quick-feedback/${id}/${action}`, 'POST');
}

export function startPlanItemTimer(id: string, payload: StartPlanItemTimerDTO, headers: HeadersInit) {
  return request<ExecutionSegmentVO>(`/api/plan-items/${id}/timer`, { method: 'POST', json: payload, headers });
}

export function readStartPlanItemTimerResult(id: string, payload: StartPlanItemTimerDTO, headers: HeadersInit) {
  return request<ExecutionSegmentVO | null>(`/api/plan-items/${id}/timer/result`, { method: 'POST', readOnly: true, json: payload, headers });
}

export function startUnplannedActivityTimer(id: string, payload: StartUnplannedActivityTimerDTO, headers: HeadersInit) {
  return request<ExecutionSegmentVO>(`/api/unplanned-activities/${id}/timer`, { method: 'POST', json: payload, headers });
}

export function readStartUnplannedActivityTimerResult(id: string, payload: StartUnplannedActivityTimerDTO, headers: HeadersInit) {
  return request<ExecutionSegmentVO | null>(`/api/unplanned-activities/${id}/timer/result`, { method: 'POST', readOnly: true, json: payload, headers });
}

export function stopTimer(id: string, payload: StopTimerDTO, headers: HeadersInit) {
  return request<ExecutionSegmentVO>(`/api/execution-segments/${id}/stop`, { method: 'POST', json: payload, headers });
}

export function readStopTimerResult(id: string, payload: StopTimerDTO, headers: HeadersInit) {
  return request<ExecutionSegmentVO | null>(`/api/execution-segments/${id}/stop/result`, { method: 'POST', readOnly: true, json: payload, headers });
}

export function createPlanItemExecutionSegment(id: string) {
  return executionWrite<CreatePlanItemSegmentDTO, ExecutionSegmentVO>(`/api/plan-items/${id}/execution-segments`, 'POST');
}

export function createUnplannedActivityExecutionSegment(id: string) {
  return executionWrite<CreateUnplannedActivitySegmentDTO, ExecutionSegmentVO>(`/api/unplanned-activities/${id}/execution-segments`, 'POST');
}

export function updateExecutionSegment(id: string) {
  return executionWrite<UpdateExecutionSegmentDTO, ExecutionSegmentVO>(`/api/execution-segments/${id}`, 'PATCH');
}

export function deleteExecutionSegment(id: string, baseVersion: number, headers: HeadersInit) {
  return request<null>(`/api/execution-segments/${id}?baseVersion=${baseVersion}`, { method: 'DELETE', headers });
}

export function voidExecutionSegment(id: string, payload: VersionedActionDTO, headers: HeadersInit) {
  return request<ExecutionSegmentVO>(`/api/execution-segments/${id}/void`, { method: 'POST', json: payload, headers });
}

export function restoreExecutionSegment(id: string, payload: VersionedActionDTO, headers: HeadersInit) {
  return request<ExecutionSegmentVO>(`/api/execution-segments/${id}/restore`, { method: 'POST', json: payload, headers });
}
