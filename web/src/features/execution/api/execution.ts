import { request } from '../../../lib/http';
import { isWrittenPlanItem } from '../../dayplan/api/dayplan';
import type { TaskCompletionResult } from '../../task/types/task';
import type { DayPlanItemVO } from '../../dayplan/types/dayplan';
import type {
  CreateScheduleActivityDTO, DispositionVO, ExecutionSegmentVO, QuickFeedbackKind, QuickFeedbackVO,
  UnplannedActivityDeletionPreviewVO, UnplannedActivityVO, UpdateExecutionStatusDTO, VersionedActionDTO,
} from '../types/execution';

type Owner = 'PLAN_ITEM' | 'UNPLANNED_ACTIVITY';
const writtenActivity = (v: UnplannedActivityVO, id?: string) =>
  typeof v?.unplannedActivityId === 'string' && (id === undefined || v.unplannedActivityId === id)
  && Number.isInteger(v?.version) && Array.isArray(v?.segments);
const writtenSegment = (v: ExecutionSegmentVO, id?: string) =>
  typeof v?.segmentId === 'string' && (id === undefined || v.segmentId === id)
  && Number.isInteger(v?.version) && (v?.state === 'RUNNING' || v?.state === 'ENDED');
const writtenFeedback = (v: QuickFeedbackVO, id?: string) =>
  typeof v?.quickFeedbackId === 'string' && (id === undefined || v.quickFeedbackId === id) && Number.isInteger(v?.version);
const feedbackPath = (r: QuickFeedbackVO) =>
  r.unplannedActivityId ? `/api/unplanned-activities/${r.unplannedActivityId}/quick-feedback/${r.kind}` : `/api/quick-feedback/${r.quickFeedbackId}`;
const ownerPath = (owner: Owner, id: string) => owner === 'PLAN_ITEM' ? `/api/plan-items/${id}` : `/api/unplanned-activities/${id}`;
const ownerValid = (owner: Owner, id: string) => (v: unknown) =>
  owner === 'PLAN_ITEM' ? isWrittenPlanItem(v as DayPlanItemVO, id) : writtenActivity(v as UnplannedActivityVO, id);
const segValid = (owner: Owner, id: string) => (v: ExecutionSegmentVO) =>
  writtenSegment(v) && v.ownerId === id && v.ownerType === owner;
const isNull = (v: null) => v === null;

export const ensureScheduleActivity = async (date: string, json: CreateScheduleActivityDTO) =>
  (await request<UnplannedActivityVO>(`/api/days/${date}/schedule-activities`, { method: 'POST', json, validateData: writtenActivity })).data.data;

export const updateUnplannedActivity = (id: string, json: Record<string, unknown>) =>
  request<UnplannedActivityVO>(`/api/unplanned-activities/${id}`, { method: 'PATCH', json, validateData: v => writtenActivity(v, id) });

export const recordActivityResult = (id: string, json: Record<string, unknown>) =>
  request<UnplannedActivityVO>(`/api/unplanned-activities/${id}/execution-result`, { method: 'POST', json, validateData: v => writtenActivity(v, id) });

export const previewUnplannedActivityDeletion = (id: string, signal?: AbortSignal) =>
  request<UnplannedActivityDeletionPreviewVO>(`/api/unplanned-activities/${id}/deletion-preview`, { method: 'POST', signal });

export const deleteUnplannedActivity = (id: string) =>
  request<null>(`/api/unplanned-activities/${id}`, { method: 'DELETE', validateData: isNull });

export const updatePlanItemExecution = (id: string, json: Record<string, unknown>) =>
  request<DayPlanItemVO>(`/api/plan-items/${id}/execution`, { method: 'PATCH', json, validateData: v => isWrittenPlanItem(v, id) });

export const updatePlanItemExecutionStatus = (id: string, json: UpdateExecutionStatusDTO) =>
  request<DayPlanItemVO>(`/api/plan-items/${id}/execution/status`, { method: 'POST', json, validateData: v => isWrittenPlanItem(v, id) });

export const completePlanItemWithTask = (id: string, json: { baseVersion: number; taskBaseVersion: number; stopRunningSegmentId?: string }) =>
  request<{ planItem: DayPlanItemVO; task: TaskCompletionResult }>(`/api/plan-items/${id}/execution/complete-with-task`, {
    method: 'POST', json, validateData: v => isWrittenPlanItem(v?.planItem, id) && v.task?.task?.status === 'COMPLETED' && typeof v.task?.taskId === 'string',
  });

export const updateDisposition = (owner: Owner, id: string, disposition: DispositionVO | null) =>
  request<DayPlanItemVO | UnplannedActivityVO>(`${ownerPath(owner, id)}/disposition`, { method: 'PATCH', json: { disposition }, validateData: ownerValid(owner, id) });

export const createQuickFeedback = (owner: Owner, id: string, json: { kind: QuickFeedbackKind; replaces?: { quickFeedbackId: string; baseVersion: number } }) =>
  request<QuickFeedbackVO>(`${ownerPath(owner, id)}/quick-feedback`, {
    method: 'POST', json, validateData: v => writtenFeedback(v) && (owner === 'PLAN_ITEM' ? v.planItemId : v.unplannedActivityId) === id,
  });

export const updateQuickFeedback = (row: QuickFeedbackVO, json: Record<string, unknown>) =>
  request<QuickFeedbackVO>(feedbackPath(row), { method: 'PATCH', json, validateData: v => writtenFeedback(v, row.quickFeedbackId) });

export const deleteQuickFeedback = (row: QuickFeedbackVO) =>
  request<null>(feedbackPath(row) + (row.unplannedActivityId ? '' : `?baseVersion=${row.version}`), { method: 'DELETE', validateData: isNull });

export const startTimer = (owner: Owner, id: string, json: Record<string, unknown>) =>
  request<ExecutionSegmentVO>(`${ownerPath(owner, id)}/timer`, { method: 'POST', json, validateData: segValid(owner, id) });

export const stopTimer = (id: string, json: Record<string, unknown>) =>
  request<ExecutionSegmentVO>(`/api/execution-segments/${id}/stop`, { method: 'POST', json, validateData: v => writtenSegment(v, id) && v.state === 'ENDED' });

export const createSegment = (owner: Owner, id: string, json: Record<string, unknown>) =>
  request<ExecutionSegmentVO>(`${ownerPath(owner, id)}/execution-segments`, { method: 'POST', json, validateData: segValid(owner, id) });

export const updateExecutionSegment = (id: string, json: Record<string, unknown>) =>
  request<ExecutionSegmentVO>(`/api/execution-segments/${id}`, { method: 'PATCH', json, validateData: v => writtenSegment(v, id) });

const fact = <T,>(path: string, baseVersion: number, validateData: (v: T) => boolean) => ({
  setVoided: (voided: boolean, json: VersionedActionDTO) => request<T>(`${path}/${voided ? 'void' : 'restore'}`, { method: 'POST', json, validateData }),
  remove: () => request<null>(`${path}?baseVersion=${baseVersion}`, { method: 'DELETE', validateData: isNull }),
});

export const segmentFact = (id: string, version: number) => fact<ExecutionSegmentVO>(`/api/execution-segments/${id}`, version, v => writtenSegment(v, id));
export const noteFact = (owner: Owner, id: string, version: number) =>
  fact<DayPlanItemVO | UnplannedActivityVO>(`${ownerPath(owner, id)}${owner === 'PLAN_ITEM' ? '/execution/note' : '/note'}`, version, ownerValid(owner, id));
export const setActivityVoided = (id: string, voided: boolean, json: VersionedActionDTO) =>
  request<UnplannedActivityVO>(`/api/unplanned-activities/${id}/${voided ? 'void' : 'restore'}`, { method: 'POST', json, validateData: v => writtenActivity(v, id) });
