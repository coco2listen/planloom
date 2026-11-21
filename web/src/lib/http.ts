import { queryClient } from '../app/providers';
import type { ApiResponse, Problem, Result } from '../types/api';

export const healthQueryKey = ['/api/health'] as const;
export const initializationLost = new EventTarget();

export class ProblemError<P extends Problem = Problem> extends Error {
  constructor(readonly status: number, readonly problem: P) {
    super(problem.detail ?? problem.title);
  }
}

export class TransportError extends Error {
  constructor(readonly uncertain: boolean, cause?: unknown, readonly responseReceived = false) {
    super(uncertain ? '结果待核实，请刷新读回后再重试。' : '无法连接 Planloom 服务。', { cause });
  }
}

export function serviceUnavailable(error: unknown) {
  return error instanceof TransportError && !error.responseReceived;
}

type RequestOptions = Omit<RequestInit, 'body'> & { json?: unknown };

export async function request<T>(url: string, { json, ...init }: RequestOptions = {}): Promise<ApiResponse<T>> {
  const headers = new Headers(init.headers);
  if (json !== undefined && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const writes = !['GET', 'HEAD', 'OPTIONS'].includes(init.method?.toUpperCase() ?? 'GET');
  if (writes) {
    if (serviceUnavailable(queryClient.getQueryState(healthQueryKey)?.error)) throw new TransportError(false);
    const token = document.cookie.split('; ').find((entry) => entry.startsWith('XSRF-TOKEN='))?.slice(11);
    if (token) headers.set('X-XSRF-TOKEN', decodeURIComponent(token));
  }
  const body = json === undefined ? undefined : JSON.stringify(json);
  let response: Response;
  try {
    response = await fetch(url, { ...init, body, headers, credentials: 'same-origin' });
  } catch (cause) {
    if (init.signal?.aborted) throw cause;
    throw new TransportError(writes, cause);
  }
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.startsWith('application/problem+json')) {
    const problem = await response.json().catch(cause => { throw new TransportError(writes, cause, true); }) as Problem;
    if (problem.code === 'NOT_INITIALIZED') initializationLost.dispatchEvent(new Event('lost'));
    throw new ProblemError(response.status, problem);
  }
  if (!response.ok || !contentType.includes('json')) throw new TransportError(writes, undefined, true);
  try {
    const data = await response.json() as Result<T>;
    return { data, status: response.status, headers: response.headers };
  } catch (cause) {
    throw new TransportError(writes, cause, true);
  }
}
