import type { ApiResponse, Problem, Result } from '../types/api';

export class ProblemError<P extends Problem = Problem> extends Error {
  constructor(readonly status: number, readonly problem: P) {
    super(problem.detail ?? problem.title);
  }
}

export class TransportError extends Error {
  constructor(readonly responseReceived = false, cause?: unknown) {
    super(responseReceived ? 'Planloom 服务返回了无法处理的响应。' : '无法连接 Planloom 服务。', { cause });
  }
}

export function serviceUnavailable(error: unknown) {
  return error instanceof TransportError && !error.responseReceived;
}

type RequestOptions<T> = Omit<RequestInit, 'body'> & {
  json?: unknown;
  expectedStatus?: number;
  validateData?: (value: T) => boolean;
};

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isResult<T>(value: unknown, status: number): value is Result<T> {
  return [200, 201].includes(status) && isObject(value)
    && value.code === 'SUCCESS'
    && typeof value.message === 'string' && Object.hasOwn(value, 'data');
}

function isProblem(value: unknown, status: number): value is Problem {
  return isObject(value) && value.status === status && typeof value.type === 'string'
    && typeof value.code === 'string' && typeof value.title === 'string'
    && (value.detail === undefined || typeof value.detail === 'string');
}

export async function request<T>(url: string,
  { json, expectedStatus, validateData, ...init }: RequestOptions<T> = {}): Promise<ApiResponse<T>> {
  const headers = new Headers(init.headers);
  if (json !== undefined && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  headers.set('X-Planloom-Request', '1');
  init.signal?.throwIfAborted();
  const body = json === undefined ? undefined : JSON.stringify(json);
  let response: Response;
  try {
    response = await fetch(url, { ...init, body, headers, credentials: 'same-origin' });
  } catch (cause) {
    if (init.signal?.aborted) throw init.signal.reason;
    throw new TransportError(false, cause);
  }
  const contentType = response.headers.get('content-type') ?? '';
  const problemResponse = contentType.startsWith('application/problem+json');
  const invalidResponse = (cause?: unknown) => new TransportError(true, cause);
  if (!problemResponse && (!response.ok || !contentType.includes('json'))) throw invalidResponse();

  let data: unknown;
  try {
    data = await response.json();
  } catch (cause) {
    if (init.signal?.aborted) throw init.signal.reason;
    throw invalidResponse(cause);
  }
  if (problemResponse) {
    if (!isProblem(data, response.status)) throw invalidResponse();
    throw new ProblemError(response.status, data);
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
