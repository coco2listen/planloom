import { useQuery } from '@tanstack/react-query';
import { request } from '../../../lib/http';
import type {
  CreatePlanItemDTO, DayPlanItemVO, DayPlanVO,
  FormalPlanSummaryVO,
  UpdatePlanItemDTO,
} from '../types/dayplan';

export const dayPlanQueryKey = (date: string) => [`/api/days/${date}`] as const;

export function playBreakTimerChime() {
  return request<null>('/api/break-timers/chime', { method: 'POST', keepalive: true, validateData: value => value === null });
}

export function getDayPlan(date: string, signal?: AbortSignal) {
  return request<DayPlanVO>(dayPlanQueryKey(date)[0], { signal });
}

export function useGetDayPlan(date: string, options: { enabled?: boolean; refetchInterval?: number }) {
  return useQuery({
    queryKey: dayPlanQueryKey(date),
    queryFn: ({ signal }) => getDayPlan(date, signal),
    select: (response) => response.data.data,
    ...options,
  });
}

export function isWrittenPlanItem(value: DayPlanItemVO, planItemId?: string) {
  return typeof value?.planItemId === 'string' && (planItemId === undefined || value.planItemId === planItemId)
    && Number.isInteger(value?.execution?.version);
}

export function createPlanItem(date: string, json: CreatePlanItemDTO) {
  return request<DayPlanItemVO>(`/api/days/${date}/plan-items`, { method: 'POST', json, validateData: isWrittenPlanItem });
}

export function updatePlanItem(planItemId: string, json: UpdatePlanItemDTO) {
  return request<DayPlanItemVO>(`/api/plan-items/${planItemId}`, { method: 'PATCH', json, validateData: value => isWrittenPlanItem(value, planItemId) });
}

export function deletePlanItem(planItemId: string) {
  return request<FormalPlanSummaryVO>(`/api/plan-items/${planItemId}`, {
    method: 'DELETE', validateData: value => typeof value?.businessDate === 'string' && typeof value?.publishedAt === 'string',
  });
}

export function createDayPlan(date: string, items: CreatePlanItemDTO[] = []) {
  return request<{ formalPlan: FormalPlanSummaryVO; items: DayPlanItemVO[] }>(`/api/days/${date}/plan`, {
    method: 'POST', json: { items },
    validateData: value => value?.formalPlan?.businessDate === date && Array.isArray(value?.items),
  });
}
