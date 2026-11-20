import { request } from '../../../lib/http';
import type { DayPlanItemVO } from '../../dayplan/types/dayplan';
import type {
  CreatePlanItemSegmentDTO, CreateUnplannedActivityDTO, CreateUnplannedActivitySegmentDTO,
  ExecutionSegmentVO, StartPlanItemTimerDTO, StartUnplannedActivityTimerDTO, StopTimerDTO,
  UnplannedActivityVO, UpdateExecutionSegmentDTO, UpdateExecutionStatusDTO, UpdatePlanItemExecutionDTO,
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

export function voidPlanItemNote(id: string, payload: VersionedActionDTO, headers: HeadersInit) {
  return request<DayPlanItemVO>(`/api/plan-items/${id}/execution/note/void`, { method: 'POST', json: payload, headers });
}

export function restorePlanItemNote(id: string, payload: VersionedActionDTO, headers: HeadersInit) {
  return request<DayPlanItemVO>(`/api/plan-items/${id}/execution/note/restore`, { method: 'POST', json: payload, headers });
}

export function startPlanItemTimer(id: string, payload: StartPlanItemTimerDTO, headers: HeadersInit) {
  return request<ExecutionSegmentVO>(`/api/plan-items/${id}/timer`, { method: 'POST', json: payload, headers });
}

export function startUnplannedActivityTimer(id: string, payload: StartUnplannedActivityTimerDTO, headers: HeadersInit) {
  return request<ExecutionSegmentVO>(`/api/unplanned-activities/${id}/timer`, { method: 'POST', json: payload, headers });
}

export function stopTimer(id: string, payload: StopTimerDTO, headers: HeadersInit) {
  return request<ExecutionSegmentVO>(`/api/execution-segments/${id}/stop`, { method: 'POST', json: payload, headers });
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

export function voidExecutionSegment(id: string, payload: VersionedActionDTO, headers: HeadersInit) {
  return request<ExecutionSegmentVO>(`/api/execution-segments/${id}/void`, { method: 'POST', json: payload, headers });
}

export function restoreExecutionSegment(id: string, payload: VersionedActionDTO, headers: HeadersInit) {
  return request<ExecutionSegmentVO>(`/api/execution-segments/${id}/restore`, { method: 'POST', json: payload, headers });
}
