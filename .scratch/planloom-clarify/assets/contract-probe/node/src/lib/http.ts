// Orval fetch mutator（ADR 0012）：统一 CSRF 请求头与 Problem 错误；成功响应原样返回 Orval 声明的 {data, status, headers}，不解包。
import type { Problem } from '../generated/web/model';

export class ProblemError<P extends Problem = Problem> extends Error {
  constructor(readonly status: number, readonly problem: P) {
    super(problem.detail ?? problem.title);
  }
}

// Orval 用它声明 hook 的错误类型：与运行时抛出的 ProblemError 一致
export type ErrorType<E> = E extends Problem ? ProblemError<E> : ProblemError;

const BASE = process.env.PROBE_BASE ?? 'http://127.0.0.1:18080';

function csrfToken(): string | undefined {
  return process.env.PROBE_CSRF;
}

export async function http<T>(url: string, init: RequestInit): Promise<T> {
  const headers = new Headers(init.headers);
  const token = csrfToken();
  if (token && init.method && !['GET', 'HEAD'].includes(init.method)) {
    headers.set('X-XSRF-TOKEN', token);
    headers.set('Cookie', `XSRF-TOKEN=${token}`);
  }
  const res = await fetch(BASE + url, { ...init, headers });
  const body = await res.text();
  const json: unknown = body ? JSON.parse(body) : undefined;
  if (res.headers.get('content-type')?.startsWith('application/problem+json')) {
    throw new ProblemError(res.status, json as Problem);
  }
  return { data: json, status: res.status, headers: res.headers } as T;
}

export default http;
