import { getWorkspaceAdmission } from '../app/workspace-admission';
import { queryClient } from '../app/providers';
import type { HealthVO } from '../features/settings/types/health';
import type { ApiResponse, Problem, Result } from '../types/api';

export const healthQueryKey = ['/api/health'] as const;
export const servicePidHeader = 'X-Planloom-Service-Pid';

// 这些接口用于核对连接或恢复本地服务，不读取当前数据库中的业务对象。
export function localServiceResource(resource: unknown) {
  return typeof resource === 'string' &&
    /^\/api\/(?:health|time-zones|integrations|break-timers\/chime|settings\/(?:planning-space|runtime))(?:[/?]|$)/.test(resource);
}

export class ProblemError<P extends Problem = Problem> extends Error {
  constructor(readonly status: number, readonly problem: P) {
    super(problem.detail ?? problem.title);
  }
}

export class TransportError extends Error {
  constructor(readonly uncertain: boolean, cause?: unknown, readonly responseReceived = false, readonly status?: number) {
    super(uncertain ? '结果待核实，请刷新读回后再重试。'
      : responseReceived ? 'Planloom 服务返回了无法处理的响应。' : '无法连接 Planloom 服务。', { cause });
  }
}

export function serviceUnavailable(error: unknown) {
  return error instanceof TransportError && !error.responseReceived;
}

type RequestOptions = Omit<RequestInit, 'body'> & { json?: unknown; readOnly?: boolean };

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isResult<T>(value: unknown): value is Result<T> {
  return isObject(value) && (value.code === 'SUCCESS' || value.code === 'PENDING_CHANGE_CREATED')
    && typeof value.message === 'string' && Object.hasOwn(value, 'data');
}

function isProblem(value: unknown, status: number): value is Problem {
  return isObject(value) && value.status === status && typeof value.type === 'string'
    && typeof value.code === 'string' && typeof value.title === 'string'
    && (value.detail === undefined || typeof value.detail === 'string');
}

export async function request<T>(url: string, { json, readOnly = false, ...init }: RequestOptions = {}): Promise<ApiResponse<T>> {
  const headers = new Headers(init.headers);
  if (json !== undefined && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const protectsRequest = !['GET', 'HEAD', 'OPTIONS'].includes(init.method?.toUpperCase() ?? 'GET');
  const writes = protectsRequest && !readOnly;
  init.signal?.throwIfAborted();
  if (!localServiceResource(url)) {
    const { workspace, ready } = getWorkspaceAdmission();
    const health = queryClient.getQueryData<ApiResponse<HealthVO>>(healthQueryKey)?.data.data;
    // 新进程接管之后，先核对规划空间，再允许业务查询或用旧页面发起操作。
    if (!workspace || health?.pid !== workspace.pid || (protectsRequest && (!ready || health.status !== 'UP'))) {
      throw new TransportError(false);
    }
    if (!headers.has(servicePidHeader)) headers.set(servicePidHeader, String(workspace.pid));
  }
  if (protectsRequest) {
    if (serviceUnavailable(queryClient.getQueryState(healthQueryKey)?.error)) throw new TransportError(false);
    const token = document.cookie.split('; ').find((entry) => entry.startsWith('XSRF-TOKEN='))?.slice(11);
    if (token) headers.set('X-XSRF-TOKEN', decodeURIComponent(token));
  }
  const body = json === undefined ? undefined : JSON.stringify(json);
  let response: Response;
  try {
    response = await fetch(url, { ...init, body, headers, credentials: 'same-origin' });
  } catch (cause) {
    if (!writes && init.signal?.aborted) throw init.signal.reason;
    throw new TransportError(writes, cause);
  }
  const contentType = response.headers.get('content-type') ?? '';
  const problemResponse = contentType.startsWith('application/problem+json');
  const invalidResponse = (cause?: unknown) => new TransportError(writes, cause, true, response.status);
  if (!problemResponse && (!response.ok || !contentType.includes('json'))) throw invalidResponse();

  let data: unknown;
  try {
    data = await response.json();
  } catch (cause) {
    if (!writes && init.signal?.aborted) throw init.signal.reason;
    throw invalidResponse(cause);
  }
  if (problemResponse) {
    if (!isProblem(data, response.status)) throw invalidResponse();
    if (data.code === 'SERVICE_PROCESS_CHANGED') void queryClient.invalidateQueries({ queryKey: healthQueryKey });
    throw new ProblemError(response.status, data);
  }
  if (!isResult<T>(data)) throw invalidResponse();
  return { data, status: response.status, headers: response.headers };
}
