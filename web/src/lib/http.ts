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
  constructor(readonly status: number, readonly problem: P,
    readonly writeOutcome?: 'NOT_EXECUTED' | 'REJECTED') {
    super(problem.detail ?? problem.title);
  }
}

export class TransportError extends Error {
  readonly code?: 'RESULT_UNVERIFIED' | 'NOT_EXECUTED';

  constructor(readonly uncertain: boolean, cause?: unknown, readonly responseReceived = false, readonly status?: number,
    notExecuted = false) {
    super(uncertain ? '写入结果待核实。请先读取当前业务状态。'
      : responseReceived ? 'Planloom 服务返回了无法处理的响应。' : notExecuted ? '写入未发送。请恢复连接后再保存。' : '无法连接 Planloom 服务。', { cause });
    this.code = uncertain ? 'RESULT_UNVERIFIED' : notExecuted ? 'NOT_EXECUTED' : undefined;
  }
}

export function serviceUnavailable(error: unknown) {
  return error instanceof TransportError && !error.responseReceived;
}

type RequestOptions<T> = Omit<RequestInit, 'body'> & {
  json?: unknown;
  readOnly?: boolean;
  expectedStatus?: number;
  validateData?: (value: T) => boolean;
};

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isResult<T>(value: unknown, status: number): value is Result<T> {
  return [200, 201, 202].includes(status) && isObject(value)
    && value.code === (status === 202 ? 'PENDING_CHANGE_CREATED' : 'SUCCESS')
    && typeof value.message === 'string' && Object.hasOwn(value, 'data');
}

function isProblem(value: unknown, status: number): value is Problem {
  return isObject(value) && value.status === status && typeof value.type === 'string'
    && typeof value.code === 'string' && typeof value.title === 'string'
    && (value.detail === undefined || typeof value.detail === 'string');
}

export async function request<T>(url: string,
  { json, readOnly = false, expectedStatus, validateData, ...init }: RequestOptions<T> = {}): Promise<ApiResponse<T>> {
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
      throw new TransportError(false, undefined, false, undefined, writes);
    }
    if (!headers.has(servicePidHeader)) headers.set(servicePidHeader, String(workspace.pid));
  }
  if (protectsRequest) {
    if (serviceUnavailable(queryClient.getQueryState(healthQueryKey)?.error)) throw new TransportError(false, undefined, false, undefined, writes);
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
    const preflightRejection = ['SERVICE_PROCESS_CHANGED', 'MCP_TOKEN_INVALID', 'REQUEST_REJECTED'].includes(data.code);
    const outcome = preflightRejection ? 'NOT_EXECUTED' : 'REJECTED';
    const problem = new ProblemError(response.status, data, writes ? outcome : undefined);
    if (writes && (response.status < 400 || response.status >= 500 || [408, 429].includes(response.status))) {
      throw invalidResponse(problem);
    }
    throw problem;
  }
  if (!isResult<T>(data, response.status) || (expectedStatus !== undefined && response.status !== expectedStatus)) {
    throw invalidResponse();
  }
  if (validateData) {
    let valid: boolean;
    try {
      valid = validateData(data.data);
    } catch (cause) {
      throw invalidResponse(cause);
    }
    if (!valid) throw invalidResponse();
  }
  return { data, status: response.status, headers: response.headers };
}
