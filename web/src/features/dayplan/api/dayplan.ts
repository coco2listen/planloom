import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { request } from '../../../lib/http';
import type {
  CreatePlanItemDTO, DayPlanItemVO, DayPlanVO,
  FormalPlanSummaryVO, PlanVersionPageVO,
  UpdatePlanItemDTO,
} from '../types/dayplan';

export const dayPlanQueryKey = (date: string) => [`/api/days/${date}`] as const;
export const planVersionsQueryKey = (date: string) => [`/api/days/${date}/plan-versions`] as const;

export function playBreakTimerChime() {
  return request<null>('/api/break-timers/chime', { method: 'POST', keepalive: true, validateData: value => value === null });
}

export function getDayPlan(date: string, signal?: AbortSignal) {
  return request<DayPlanVO>(dayPlanQueryKey(date)[0], { signal });
}

export function listPlanVersions(date: string, before: string | null = null, signal?: AbortSignal) {
  const path = planVersionsQueryKey(date)[0];
  const url = before ? `${path}?${new URLSearchParams({ before })}` : path;
  return request<PlanVersionPageVO>(url, { signal });
}

export async function findPlanVersion(date: string, basePlanVersion: number, matches: (entry: PlanVersionPageVO["items"][number]) => boolean) {
  let before: string | null = null;
  for (let page = 0; page < 5; page++) {
    const { data: { data: history } } = await listPlanVersions(date, before);
    const entry = history.items.find(version => version.versionNo > basePlanVersion && matches(version));
    before = history.nextCursor;
    if (entry || !before || history.items.some(version => version.versionNo <= basePlanVersion)) {
      return { entry, olderVersionsAvailable: false };
    }
  }
  return { entry: undefined, olderVersionsAvailable: true };
}

export function useGetDayPlan(date: string, options: { enabled?: boolean; refetchInterval?: number }) {
  return useQuery({
    queryKey: dayPlanQueryKey(date),
    queryFn: ({ signal }) => getDayPlan(date, signal),
    select: (response) => response.data.data,
    ...options,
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

export function isWrittenPlanItem(value: DayPlanItemVO, planItemId?: string) {
  return typeof value?.planItemId === 'string' && (planItemId === undefined || value.planItemId === planItemId)
    && Number.isInteger(value?.planVersion) && Number.isInteger(value?.execution?.version);
}

export function createPlanItem(date: string, json: CreatePlanItemDTO) {
  return request<DayPlanItemVO>(`/api/days/${date}/plan-items`, { method: 'POST', json, validateData: isWrittenPlanItem });
}

export function updatePlanItem(planItemId: string, json: UpdatePlanItemDTO) {
  return request<DayPlanItemVO>(`/api/plan-items/${planItemId}`, { method: 'PATCH', json, validateData: value => isWrittenPlanItem(value, planItemId) });
}

export function deletePlanItem(planItemId: string, basePlanVersion: number) {
  return request<FormalPlanSummaryVO>(`/api/plan-items/${planItemId}?basePlanVersion=${basePlanVersion}`, {
    method: 'DELETE', validateData: value => typeof value?.businessDate === 'string' && Number.isInteger(value?.versionNo),
  });
}
