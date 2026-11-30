import { useQuery, type UseQueryOptions } from '@tanstack/react-query';
import { request } from '../../../lib/http';
import type { ApiResponse } from '../../../types/api';
import type {
  ActivityTagCategory, ActivityTagListVO, ActivityTagVO, CreateActivityTagDTO, CreateScheduleExceptionDTO,
  DeleteScheduleExceptionParams, EffectiveScheduleVO, SaveScheduleTemplateDTO, ScheduleExceptionVO, SchedulePageVO, ScheduleSettingsVO,
  UpdateActivityTagDTO, UpdateScheduleExceptionDTO, UpdateScheduleSettingsDTO,
  ScheduleTemplateVersionVO,
} from '../types/schedule';

type ActivityTagsParams = { category?: ActivityTagCategory; includeDisabled?: boolean };

const schedulePath = '/api/schedule';
const exceptionPath = '/api/schedule/exceptions';
const activityTagsPath = '/api/activity-tags';

function withQuery(path: string, params?: Record<string, string | number | boolean | undefined>) {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(params ?? {})) {
    if (value !== undefined) query.append(name, String(value));
  }
  const search = query.toString();
  return search ? `${path}?${search}` : path;
}

export function schedulePageQueryKey() {
  return [schedulePath] as const;
}

export function getSchedulePage(signal?: AbortSignal) {
  return request<SchedulePageVO>(schedulePath, { signal });
}

export function getEffectiveSchedule(date: string, signal?: AbortSignal) {
  return request<EffectiveScheduleVO>(withQuery(schedulePath + '/effective', { from: date, to: date }), { signal });
}

export function listActivityTags(params?: ActivityTagsParams, signal?: AbortSignal) {
  return request<ActivityTagListVO>(withQuery(activityTagsPath, params), { signal });
}

export function useGetSchedulePage(
  options?: Pick<UseQueryOptions<ApiResponse<SchedulePageVO>>, 'enabled' | 'refetchInterval' | 'refetchOnMount'>,
) {
  return useQuery({
    queryKey: schedulePageQueryKey(),
    queryFn: ({ signal }) => getSchedulePage(signal),
    ...options,
  });
}

export function useGetEffectiveSchedule(date: string, enabled: boolean) {
  return useQuery({
    queryKey: [schedulePath + '/effective', date],
    queryFn: ({ signal }) => getEffectiveSchedule(date, signal),
    enabled,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    select: response => response.data.data.days[0],
  });
}

export function useListActivityTags<TData = ApiResponse<ActivityTagListVO>>(
  params?: ActivityTagsParams,
  options?: Pick<UseQueryOptions<ApiResponse<ActivityTagListVO>, Error, TData>, 'select'>,
) {
  return useQuery({
    queryKey: params ? [activityTagsPath, params] as const : [activityTagsPath] as const,
    queryFn: ({ signal }) => listActivityTags(params, signal),
    ...options,
  });
}

export function saveScheduleTemplate(payload: SaveScheduleTemplateDTO, headers: HeadersInit) {
  return request<ScheduleTemplateVersionVO>('/api/schedule/template', {
    method: 'PUT', json: payload, headers,
  });
}

export function readScheduleTemplateResult(payload: SaveScheduleTemplateDTO, key: string) {
  return request<ScheduleTemplateVersionVO | null>('/api/schedule/template/result', {
    method: 'POST', readOnly: true, json: payload, headers: { 'Idempotency-Key': key },
  });
}

export function createScheduleException(payload: CreateScheduleExceptionDTO, headers: HeadersInit) {
  return request<ScheduleExceptionVO>(exceptionPath, { method: 'POST', json: payload, headers });
}

export function updateScheduleException(id: string, payload: UpdateScheduleExceptionDTO, headers: HeadersInit) {
  return request<ScheduleExceptionVO>(`${exceptionPath}/${id}`, { method: 'PUT', json: payload, headers });
}

export function deleteScheduleException(id: string, params: DeleteScheduleExceptionParams, headers: HeadersInit) {
  return request<null>(withQuery(`${exceptionPath}/${id}`, { baseVersion: params.baseVersion }), {
    method: 'DELETE', headers,
  });
}

export function createActivityTag(payload: CreateActivityTagDTO, headers: HeadersInit) {
  return request<ActivityTagVO>(activityTagsPath, { method: 'POST', json: payload, headers });
}

export function updateActivityTag(id: string, payload: UpdateActivityTagDTO, headers: HeadersInit) {
  return request<ActivityTagVO>(`${activityTagsPath}/${id}`, { method: 'PATCH', json: payload, headers });
}

export function disableActivityTag(id: string, payload: { baseVersion: number }, headers: HeadersInit) {
  return request<ActivityTagVO>(`${activityTagsPath}/${id}/disable`, { method: 'POST', json: payload, headers });
}

export function enableActivityTag(id: string, payload: { baseVersion: number }, headers: HeadersInit) {
  return request<ActivityTagVO>(`${activityTagsPath}/${id}/enable`, { method: 'POST', json: payload, headers });
}

export function updateScheduleSettings(payload: UpdateScheduleSettingsDTO, headers: HeadersInit) {
  return request<ScheduleSettingsVO>('/api/schedule/settings', { method: 'PATCH', json: payload, headers });
}

export function readScheduleSettingsResult(payload: UpdateScheduleSettingsDTO, headers: HeadersInit) {
  return request<ScheduleSettingsVO | null>('/api/schedule/settings/result', { method: 'POST', readOnly: true, json: payload, headers });
}
