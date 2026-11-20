import { useQuery, type UseQueryOptions } from '@tanstack/react-query';
import { request } from '../../../lib/http';
import type { ApiResponse } from '../../../types/api';
import type {
  ActivityTagCategory, ActivityTagListVO, ActivityTagVO, CreateActivityTagDTO, CreateScheduleExceptionDTO,
  DeleteScheduleExceptionParams, SaveWeekTemplateDTO, ScheduleExceptionVO, SchedulePageVO, ScheduleSettingsVO,
  UpdateActivityTagDTO, UpdateScheduleExceptionDTO, UpdateScheduleSettingsDTO, WeekTemplateDraftDTO,
  WeekTemplatePreviewVO, WeekTemplateVersionPageVO, WeekTemplateVersionVO, WeekTemplateVO,
} from '../types/schedule';

type SchedulePageParams = { date?: string };
type ScheduleVersionsParams = { before?: string; limit?: number };
type ActivityTagsParams = { category?: ActivityTagCategory; includeDisabled?: boolean };

const schedulePath = '/api/schedule';
const versionsPath = '/api/schedule/versions';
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

export function schedulePageQueryKey(params?: SchedulePageParams) {
  return params ? [schedulePath, params] as const : [schedulePath] as const;
}

export function scheduleVersionsQueryKey(params?: ScheduleVersionsParams) {
  return params ? [versionsPath, params] as const : [versionsPath] as const;
}

export function getSchedulePage(params?: SchedulePageParams, signal?: AbortSignal) {
  return request<SchedulePageVO>(withQuery(schedulePath, params), { signal });
}

export function listScheduleVersions(params?: ScheduleVersionsParams, signal?: AbortSignal) {
  return request<WeekTemplateVersionPageVO>(withQuery(versionsPath, params), { signal });
}

export function getScheduleVersion(versionId: string, signal?: AbortSignal) {
  return request<WeekTemplateVO>(`${versionsPath}/${versionId}`, { signal });
}

export function listActivityTags(params?: ActivityTagsParams, signal?: AbortSignal) {
  return request<ActivityTagListVO>(withQuery(activityTagsPath, params), { signal });
}

export function useGetSchedulePage(params?: SchedulePageParams, refetchInterval?: number) {
  return useQuery({
    queryKey: schedulePageQueryKey(params),
    queryFn: ({ signal }) => getSchedulePage(params, signal),
    refetchInterval,
  });
}

export function useListScheduleVersions(params?: ScheduleVersionsParams) {
  return useQuery({
    queryKey: scheduleVersionsQueryKey(params),
    queryFn: ({ signal }) => listScheduleVersions(params, signal),
  });
}

export function useGetScheduleVersion(versionId: string, enabled: boolean) {
  return useQuery({
    queryKey: [`${versionsPath}/${versionId}`] as const,
    queryFn: ({ signal }) => getScheduleVersion(versionId, signal),
    enabled,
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

export function previewWeekTemplate(payload: WeekTemplateDraftDTO) {
  return request<WeekTemplatePreviewVO>('/api/schedule/week-template/preview', { method: 'POST', json: payload });
}

export function saveWeekTemplate(payload: SaveWeekTemplateDTO, headers: HeadersInit) {
  return request<WeekTemplateVersionVO>('/api/schedule/week-template', {
    method: 'PUT', json: payload, headers,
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
