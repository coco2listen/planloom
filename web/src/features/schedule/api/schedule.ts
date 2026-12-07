import { useQuery, type UseQueryOptions } from '@tanstack/react-query';
import { activityTagSchema, scheduleExceptionSchema, scheduleSettingsSchema } from './validation';
import { request } from '../../../lib/http';
import type { ApiResponse } from '../../../types/api';
import type {
  ActivityTagCategory, ActivityTagListVO, ActivityTagVO, CreateActivityTagDTO, CreateScheduleExceptionDTO,
  EffectiveScheduleVO, SaveScheduleTemplateDTO, ScheduleExceptionVO, SchedulePageVO, ScheduleSettingsVO,
  ScheduleTemplateVO, UpdateActivityTagDTO, UpdateScheduleExceptionDTO, UpdateScheduleSettingsDTO,
} from '../types/schedule';

type ActivityTagsParams = { category?: ActivityTagCategory; includeDisabled?: boolean };
const schedulePath = '/api/schedule', exceptionPath = '/api/schedule/exceptions', tagsPath = '/api/activity-tags';

function withQuery(path: string, params?: Record<string, string | number | boolean | undefined>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params ?? {})) if (v !== undefined) q.append(k, String(v));
  return q.size ? `${path}?${q}` : path;
}

export const schedulePageQueryKey = () => [schedulePath] as const;
export const effectiveScheduleQueryKey = (date?: string) => date === undefined ? [`${schedulePath}/effective`] as const : [`${schedulePath}/effective`, date] as const;
export const getSchedulePage = (signal?: AbortSignal) => request<SchedulePageVO>(schedulePath, { signal });
export const getEffectiveSchedule = (date: string, signal?: AbortSignal) => request<EffectiveScheduleVO>(withQuery(`${schedulePath}/effective`, { from: date, to: date }), { signal });
export const listActivityTags = (params?: ActivityTagsParams, signal?: AbortSignal) => request<ActivityTagListVO>(withQuery(tagsPath, params), { signal });

export const useGetSchedulePage = (options?: Pick<UseQueryOptions<ApiResponse<SchedulePageVO>>, 'enabled' | 'refetchInterval' | 'refetchOnMount'>) =>
  useQuery({ queryKey: schedulePageQueryKey(), queryFn: ({ signal }) => getSchedulePage(signal), ...options });

export const useGetEffectiveSchedule = (date: string, enabled: boolean) => useQuery({
  queryKey: effectiveScheduleQueryKey(date), queryFn: ({ signal }) => getEffectiveSchedule(date, signal),
  enabled, refetchOnMount: 'always', refetchOnWindowFocus: false, refetchOnReconnect: false, select: r => r.data.data.days[0],
});

export function useListActivityTags<TData = ApiResponse<ActivityTagListVO>>(
  params?: ActivityTagsParams, options?: Pick<UseQueryOptions<ApiResponse<ActivityTagListVO>, Error, TData>, 'select'>,
) {
  return useQuery({ queryKey: params ? [tagsPath, params] as const : [tagsPath] as const, queryFn: ({ signal }) => listActivityTags(params, signal), ...options });
}

export const saveScheduleTemplate = (json: SaveScheduleTemplateDTO) =>
  request<ScheduleTemplateVO>(`${schedulePath}/template`, { method: 'PUT', json, validateData: v => Array.isArray(v?.baseSlots) });
export const createScheduleException = (json: CreateScheduleExceptionDTO) =>
  request<ScheduleExceptionVO>(exceptionPath, { method: 'POST', json, validateData: v => scheduleExceptionSchema.safeParse(v).success && v.businessDate === json.businessDate });
export const updateScheduleException = (id: string, json: UpdateScheduleExceptionDTO) =>
  request<ScheduleExceptionVO>(`${exceptionPath}/${id}`, { method: 'PUT', json, validateData: v => scheduleExceptionSchema.safeParse(v).success && v.exceptionId === id });
export const deleteScheduleException = (id: string) =>
  request<null>(`${exceptionPath}/${id}`, { method: 'DELETE', validateData: v => v === null });
export const createActivityTag = (json: CreateActivityTagDTO) =>
  request<ActivityTagVO>(tagsPath, { method: 'POST', json, validateData: v => activityTagSchema.safeParse(v).success && v.category === json.category });
export const updateActivityTag = (id: string, json: UpdateActivityTagDTO) =>
  request<ActivityTagVO>(`${tagsPath}/${id}`, { method: 'PATCH', json, validateData: v => activityTagSchema.safeParse(v).success && v.activityTagId === id });
export const disableActivityTag = (id: string) =>
  request<ActivityTagVO>(`${tagsPath}/${id}/disable`, { method: 'POST', validateData: v => activityTagSchema.safeParse(v).success && v.activityTagId === id && v.disabledAt !== null });
export const enableActivityTag = (id: string) =>
  request<ActivityTagVO>(`${tagsPath}/${id}/enable`, { method: 'POST', validateData: v => activityTagSchema.safeParse(v).success && v.activityTagId === id && v.disabledAt === null });
export const updateScheduleSettings = (json: UpdateScheduleSettingsDTO) =>
  request<ScheduleSettingsVO>(`${schedulePath}/settings`, { method: 'PATCH', json, validateData: v => scheduleSettingsSchema.safeParse(v).success });
