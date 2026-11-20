import type { Problem } from '../api/generated/model';

export const initializationLost = new EventTarget();

export class ProblemError<P extends Problem = Problem> extends Error {
  constructor(readonly status: number, readonly problem: P) {
    super(problem.detail ?? problem.title);
  }
}

export class TransportError extends Error {
  constructor(readonly uncertain: boolean, cause?: unknown) {
    super(uncertain ? '结果待核实，请刷新读回后再重试。' : '无法连接 Planloom 服务。', { cause });
  }
}

export type ErrorType<E> = (E extends Problem ? ProblemError<E> : ProblemError) | TransportError;

export async function http<T>(url: string, init: RequestInit): Promise<T> {
  const headers = new Headers(init.headers);
  const writes = !['GET', 'HEAD', 'OPTIONS'].includes(init.method?.toUpperCase() ?? 'GET');
  if (writes) {
    const token = document.cookie.split('; ').find((entry) => entry.startsWith('XSRF-TOKEN='))?.slice(11);
    if (token) headers.set('X-XSRF-TOKEN', decodeURIComponent(token));
  }
  let response: Response;
  try {
    response = await fetch(url, { ...init, headers, credentials: 'same-origin' });
  } catch (cause) {
    if (init.signal?.aborted) throw cause;
    throw new TransportError(writes, cause);
  }
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.startsWith('application/problem+json')) {
    const problem = await response.json() as Problem;
    if (problem.code === 'NOT_INITIALIZED') initializationLost.dispatchEvent(new Event('lost'));
    throw new ProblemError(response.status, problem);
  }
  if (!response.ok || !contentType.includes('json')) throw new TransportError(writes);
  try {
    return { data: await response.json(), status: response.status, headers: response.headers } as T;
  } catch (cause) {
    throw new TransportError(writes, cause);
  }
}
