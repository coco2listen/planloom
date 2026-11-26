import type { z } from 'zod';
import type { createQuickFeedbackSchema, updateQuickFeedbackSchema } from './validation';
import { request } from '../../../lib/http';
import type { TaskCompletionResult } from '../../task/types/task';
import type { DayPlanItemVO } from '../../dayplan/types/dayplan';
import type {
  CreatePlanItemSegmentDTO, CreateUnplannedActivityDTO, CreateUnplannedActivitySegmentDTO,
  ExecutionSegmentVO, QuickFeedbackVO, StartPlanItemTimerDTO, StartUnplannedActivityTimerDTO, StopTimerDTO,
  UnplannedActivityDeletionPreviewVO, UnplannedActivityVO, UpdateExecutionSegmentDTO, UpdateExecutionStatusDTO, UpdatePlanItemExecutionDTO,
  UpdateUnplannedActivityDTO, VersionedActionDTO,
} from '../types/execution';

export function createUnplannedActivity(date: string, payload: CreateUnplannedActivityDTO, headers: HeadersInit) {
  return request<UnplannedActivityVO>(`/api/days/${date}/unplanned-activities`, { method: 'POST', json: payload, headers });
}

export function updateUnplannedActivity(id: string, payload: UpdateUnplannedActivityDTO, headers: HeadersInit) {
  return request<UnplannedActivityVO>(`/api/unplanned-activities/${id}`, { method: 'PATCH', json: payload, headers });
}

export function voidUnplannedActivity(id: string, payload: VersionedActionDTO, headers: HeadersInit) {
  return request<UnplannedActivityVO>(`/api/unplanned-activities/${id}/void`, { method: 'POST', json: payload, headers });
}

export function restoreUnplannedActivity(id: string, payload: VersionedActionDTO, headers: HeadersInit) {
  return request<UnplannedActivityVO>(`/api/unplanned-activities/${id}/restore`, { method: 'POST', json: payload, headers });
}

export function previewUnplannedActivityDeletion(id: string, signal?: AbortSignal) {
  return request<UnplannedActivityDeletionPreviewVO>(`/api/unplanned-activities/${id}/deletion-preview`, {
    method: 'POST', signal,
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

export function updatePlanItemExecution(id: string, payload: UpdatePlanItemExecutionDTO, headers: HeadersInit) {
  return request<DayPlanItemVO>(`/api/plan-items/${id}/execution`, { method: 'PATCH', json: payload, headers });
}

export function updatePlanItemExecutionStatus(id: string, payload: UpdateExecutionStatusDTO, headers: HeadersInit) {
  return request<DayPlanItemVO>(`/api/plan-items/${id}/execution/status`, { method: 'POST', json: payload, headers });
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

export function createQuickFeedback(id: string, payload: z.output<typeof createQuickFeedbackSchema>, headers: HeadersInit) {
  return request<QuickFeedbackVO>(`/api/plan-items/${id}/quick-feedback`, { method: 'POST', json: payload, headers });
}

export function updateQuickFeedback(id: string, payload: z.output<typeof updateQuickFeedbackSchema>, headers: HeadersInit) {
  return request<QuickFeedbackVO>(`/api/quick-feedback/${id}`, { method: 'PATCH', json: payload, headers });
}

export function deleteQuickFeedback(id: string, baseVersion: number, headers: HeadersInit) {
  return request<null>(`/api/quick-feedback/${id}?baseVersion=${baseVersion}`, { method: 'DELETE', headers });
}

export function setQuickFeedbackVoided(id: string, voided: boolean, payload: VersionedActionDTO, headers: HeadersInit) {
  const action = voided ? 'void' : 'restore';
  return request<QuickFeedbackVO>(`/api/quick-feedback/${id}/${action}`, { method: 'POST', json: payload, headers });
}

export function startPlanItemTimer(id: string, payload: StartPlanItemTimerDTO, headers: HeadersInit) {
  return request<ExecutionSegmentVO>(`/api/plan-items/${id}/timer`, { method: 'POST', json: payload, headers });
}

export function readStartPlanItemTimerResult(id: string, payload: StartPlanItemTimerDTO, headers: HeadersInit) {
  return request<ExecutionSegmentVO | null>(`/api/plan-items/${id}/timer/result`, { method: 'POST', json: payload, headers });
}

export function startUnplannedActivityTimer(id: string, payload: StartUnplannedActivityTimerDTO, headers: HeadersInit) {
  return request<ExecutionSegmentVO>(`/api/unplanned-activities/${id}/timer`, { method: 'POST', json: payload, headers });
}

export function readStartUnplannedActivityTimerResult(id: string, payload: StartUnplannedActivityTimerDTO, headers: HeadersInit) {
  return request<ExecutionSegmentVO | null>(`/api/unplanned-activities/${id}/timer/result`, { method: 'POST', json: payload, headers });
}

export function stopTimer(id: string, payload: StopTimerDTO, headers: HeadersInit) {
  return request<ExecutionSegmentVO>(`/api/execution-segments/${id}/stop`, { method: 'POST', json: payload, headers });
}

export function readStopTimerResult(id: string, payload: StopTimerDTO, headers: HeadersInit) {
  return request<ExecutionSegmentVO | null>(`/api/execution-segments/${id}/stop/result`, { method: 'POST', json: payload, headers });
}

export function createPlanItemExecutionSegment(id: string, payload: CreatePlanItemSegmentDTO, headers: HeadersInit) {
  return request<ExecutionSegmentVO>(`/api/plan-items/${id}/execution-segments`, { method: 'POST', json: payload, headers });
}

export function createUnplannedActivityExecutionSegment(id: string, payload: CreateUnplannedActivitySegmentDTO, headers: HeadersInit) {
  return request<ExecutionSegmentVO>(`/api/unplanned-activities/${id}/execution-segments`, {
    method: 'POST',
    json: payload,
    headers,
  });
}

export function updateExecutionSegment(id: string, payload: UpdateExecutionSegmentDTO, headers: HeadersInit) {
  return request<ExecutionSegmentVO>(`/api/execution-segments/${id}`, { method: 'PATCH', json: payload, headers });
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
