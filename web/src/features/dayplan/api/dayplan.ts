import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { request } from '../../../lib/http';
import type {
  CreateDraftItemDTO, CreatePlanItemDTO, DayPlanItemVO, DayPlanVO,
  DraftHistoryPageVO, DraftRecordVO, DraftVO,
  FormalPlanSummaryVO, PlanItemWriteResultVO, PlanVersionPageVO,
  PublishDraftDTO, RejectDraftDTO, UpdateDraftItemDTO, UpdatePlanItemDTO,
} from '../types/dayplan';

export const dayPlanQueryKey = (date: string) => [`/api/days/${date}`] as const;
export const draftQueryKey = (date: string) => [`/api/days/${date}/draft`] as const;
export const draftRevisionsQueryKey = (date: string) => [`/api/days/${date}/draft-revisions`] as const;
export const planVersionsQueryKey = (date: string) => [`/api/days/${date}/plan-versions`] as const;

export function getDayPlan(date: string, signal?: AbortSignal) {
  return request<DayPlanVO>(dayPlanQueryKey(date)[0], { signal });
}

function getDraft(date: string, signal?: AbortSignal) {
  return request<DraftVO | null>(draftQueryKey(date)[0], { signal });
}

function listDraftRevisions(date: string, signal?: AbortSignal) {
  return request<DraftHistoryPageVO>(draftRevisionsQueryKey(date)[0], { signal });
}

function listPlanVersions(date: string, before: string | null, signal?: AbortSignal) {
  const path = planVersionsQueryKey(date)[0];
  const url = before ? `${path}?${new URLSearchParams({ before })}` : path;
  return request<PlanVersionPageVO>(url, { signal });
}

export function useGetDayPlan(date: string, options: { enabled?: boolean; refetchInterval?: number }) {
  return useQuery({
    queryKey: dayPlanQueryKey(date),
    queryFn: ({ signal }) => getDayPlan(date, signal),
    select: (response) => response.data.data,
    ...options,
  });
}

export function useGetDraft(date: string) {
  return useQuery({
    queryKey: draftQueryKey(date),
    queryFn: ({ signal }) => getDraft(date, signal),
    select: (response) => response.data.data,
  });
}

export function useListDraftRevisions(date: string, enabled: boolean) {
  return useQuery({
    queryKey: draftRevisionsQueryKey(date),
    queryFn: ({ signal }) => listDraftRevisions(date, signal),
    select: (response) => response.data.data,
    enabled,
  });
}

export function usePlanVersions(date: string) {
  return useInfiniteQuery({
    queryKey: [...planVersionsQueryKey(date), 'pages'],
    queryFn: ({ signal, pageParam }) => listPlanVersions(date, pageParam, signal)
      .then((response) => response.data.data),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

export function createDraftItem(draftId: string, payload: CreateDraftItemDTO, headers: HeadersInit) {
  return request<DraftVO>(`/api/drafts/${draftId}/items`, { method: 'POST', json: payload, headers });
}

export function updateDraftItem(draftId: string, planItemId: string, payload: UpdateDraftItemDTO, headers: HeadersInit) {
  return request<DraftVO>(`/api/drafts/${draftId}/items/${planItemId}`, { method: 'PATCH', json: payload, headers });
}

export function deleteDraftItem(draftId: string, planItemId: string, baseDraftVersion: number, headers: HeadersInit) {
  return request<DraftVO>(`/api/drafts/${draftId}/items/${planItemId}?baseDraftVersion=${baseDraftVersion}`, {
    method: 'DELETE',
    headers,
  });
}

export function publishDraft(draftId: string, payload: PublishDraftDTO, headers: HeadersInit) {
  return request<FormalPlanSummaryVO>(`/api/drafts/${draftId}/publish`, { method: 'POST', json: payload, headers });
}

export function readPublishDraftResult(draftId: string, payload: PublishDraftDTO, headers: HeadersInit) {
  return request<FormalPlanSummaryVO | null>(`/api/drafts/${draftId}/publish/result`, { method: 'POST', readOnly: true, json: payload, headers });
}

export function rejectDraft(draftId: string, payload: RejectDraftDTO, headers: HeadersInit) {
  return request<DraftRecordVO>(`/api/drafts/${draftId}/reject`, { method: 'POST', json: payload, headers });
}

export function readRejectDraftResult(draftId: string, payload: RejectDraftDTO, headers: HeadersInit) {
  return request<DraftRecordVO | null>(`/api/drafts/${draftId}/reject/result`, { method: 'POST', readOnly: true, json: payload, headers });
}

export function createPlanItem(date: string, payload: CreatePlanItemDTO, headers: HeadersInit) {
  return request<DayPlanItemVO>(`/api/days/${date}/plan-items`, { method: 'POST', json: payload, headers });
}

export function readCreatePlanItemResult(date: string, payload: CreatePlanItemDTO, headers: HeadersInit) {
  return request<PlanItemWriteResultVO | null>(`/api/days/${date}/plan-items/result`, { method: 'POST', readOnly: true, json: payload, headers });
}

export function updatePlanItem(planItemId: string, payload: UpdatePlanItemDTO, headers: HeadersInit) {
  return request<DayPlanItemVO>(`/api/plan-items/${planItemId}`, { method: 'PATCH', json: payload, headers });
}

export function readUpdatePlanItemResult(planItemId: string, payload: UpdatePlanItemDTO, headers: HeadersInit) {
  return request<PlanItemWriteResultVO | null>(`/api/plan-items/${planItemId}/update/result`, { method: 'POST', readOnly: true, json: payload, headers });
}

export function deletePlanItem(planItemId: string, basePlanVersion: number, headers: HeadersInit) {
  return request<FormalPlanSummaryVO>(`/api/plan-items/${planItemId}?basePlanVersion=${basePlanVersion}`, {
    method: 'DELETE',
    headers,
  });
}

export function readDeletePlanItemResult(planItemId: string, basePlanVersion: number, headers: HeadersInit) {
  return request<PlanItemWriteResultVO | null>(`/api/plan-items/${planItemId}/delete/result?basePlanVersion=${basePlanVersion}`, {
    method: 'POST', readOnly: true,
    headers,
  });
}
