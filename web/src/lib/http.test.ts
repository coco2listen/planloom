import { afterEach, expect, it, vi } from 'vitest';
import { ProblemError, request, TransportError } from './http';

afterEach(() => vi.restoreAllMocks());

const result = { code: 'SUCCESS', message: '成功', data: { id: '1' } };
const problem = { type: 'about:blank', title: '服务异常', code: 'SERVICE_UNAVAILABLE', status: 503 };

it.each(['GET', 'POST', 'PATCH', 'DELETE'])('%s 使用固定请求头并保留响应信封', async method => {
  const status = method === 'POST' ? 201 : 200;
  const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(result, { status }));
  const response = await request('/api/example', {
    method,
    headers: { 'X-Planloom-Request': 'override', Accept: 'application/json' },
    ...(method === 'POST' && { json: { name: '测试' } }),
  });
  const options = fetch.mock.calls[0][1];
  const headers = new Headers(options?.headers);
  expect(headers.get('X-Planloom-Request')).toBe('1');
  expect(headers.get('X-XSRF-TOKEN')).toBeNull();
  expect(headers.get('X-Planloom-Service-Pid')).toBeNull();
  expect(headers.get('Accept')).toBe('application/json');
  if (method === 'POST') {
    expect(headers.get('Content-Type')).toBe('application/json');
    expect(options?.body).toBe('{"name":"测试"}');
  }
  expect({ status: response.status, data: response.data }).toEqual({ status, data: result });
});

it.each([
  [200, 'application/json', '{}'],
  [200, 'application/json', '{"message":"成功","data":null}'],
  [200, 'application/json', '{"code":"SUCCESS","data":null}'],
  [200, 'application/json', '{"code":"SUCCESS","message":"成功"}'],
  [200, 'application/json', '{'],
  [202, 'application/json', JSON.stringify(result)],
  [202, 'application/json', JSON.stringify({ ...result, code: 'PENDING_CHANGE_CREATED' })],
  [503, 'application/problem+json', '{}'],
  [503, 'application/problem+json', 'null'],
  [503, 'application/problem+json', JSON.stringify({ ...problem, status: 500 })],
  ...(['type', 'title', 'code', 'status'] as const).map(field => {
    const { [field]: _, ...rest } = problem;
    return [503, 'application/problem+json', JSON.stringify(rest)] as const;
  }),
  ...[404, 502, 503].flatMap(status => [
    [status, 'text/html', '<p>服务异常</p>'] as const,
    [status, 'application/json', '{"error":"服务异常"}'] as const,
  ]),
] as const)('拒绝格式错误的响应 %i %s %s', async (status, type, body) => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(body, {
    status,
    headers: { 'Content-Type': type },
  }));
  await expect(request('/api/example')).rejects.toMatchObject({ responseReceived: true });
});

it('保留业务错误的 HTTP 状态与 Problem', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(problem, {
    status: problem.status,
    headers: { 'Content-Type': 'application/problem+json' },
  }));
  await expect(request('/api/example', { method: 'POST' })).rejects.toEqual(new ProblemError(503, problem));
});

it('写入连接中断时保留普通错误，且只请求一次', async () => {
  const cause = new TypeError('断开连接');
  const fetch = vi.spyOn(globalThis, 'fetch').mockRejectedValue(cause);
  await expect(request('/api/example', { method: 'PATCH' })).rejects.toEqual(new TransportError(false, cause));
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('请求取消时保留取消原因', async () => {
  const fetch = vi.spyOn(globalThis, 'fetch');
  const signal = AbortSignal.abort(new Error('已取消'));
  await expect(request('/api/example', { signal })).rejects.toBe(signal.reason);
  expect(fetch).not.toHaveBeenCalled();
});

it.each(['headers', 'body'])('取消请求时保留原因 (%s)', async phase => {
  const controller = new AbortController();
  const reason = new Error('已取消');
  let entered!: () => void;
  const started = new Promise<void>(resolve => { entered = resolve; });
  function pending() {
    entered();
    return new Promise<never>((_, reject) => {
      controller.signal.addEventListener('abort', () => reject(reason), { once: true });
    });
  }
  const fetch = vi.spyOn(globalThis, 'fetch');
  if (phase === 'headers') {
    fetch.mockImplementation(pending);
  } else {
    const response = new Response(null, { headers: { 'Content-Type': 'application/json' } });
    vi.spyOn(response, 'json').mockImplementation(pending);
    fetch.mockResolvedValue(response);
  }
  const result = request('/api/example', { method: 'POST', signal: controller.signal }).catch(error => error);
  await started;
  controller.abort(reason);
  expect(await result).toBe(reason);
});
