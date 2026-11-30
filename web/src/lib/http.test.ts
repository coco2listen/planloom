import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { queryClient } from '../app/providers';
import { publishWorkspaceAdmission } from '../app/workspace-admission';
import { createUnplannedActivity, previewUnplannedActivityDeletion } from '../features/execution/api/execution';
import { previewTaskCompletion, previewTaskCompletionUndo } from '../features/task/api/tasks';
import { healthQueryKey, request, TransportError } from './http';
import { getHealth } from '../app/service-health';

const server = setupServer(http.get('http://planloom.test/api/health', () => HttpResponse.json({
  code: 'SUCCESS',
  message: '成功',
  data: { service: 'planloom', pid: 420, status: 'UP', initialized: true },
})));

beforeAll(() => server.listen());
afterAll(() => server.close());

it('读取健康响应时保留 HTTP 状态和完整 Result', async () => {
  const interceptedFetch = globalThis.fetch;
  const fetchAtOrigin = vi.spyOn(globalThis, 'fetch').mockImplementation((path, options) =>
    interceptedFetch(new URL(String(path), 'http://planloom.test'), options));
  try {
    const health = await getHealth();
    expect({ status: health.status, result: health.data }).toMatchInlineSnapshot(`
      {
        "result": {
          "code": "SUCCESS",
          "data": {
            "initialized": true,
            "pid": 420,
            "service": "planloom",
            "status": "UP",
          },
          "message": "成功",
        },
        "status": 200,
      }
    `);
  } finally {
    fetchAtOrigin.mockRestore();
  }
});

it('验证响应信封并按业务语义报告已收到响应的错误', async () => {
  const errors = [
    { body: '{}', status: 200, type: 'application/json' },
    { body: 'null', status: 503, type: 'application/problem+json' },
    { body: '{"title":"临时错误"}', status: 503, type: 'application/problem+json' },
    { body: '<p>服务异常</p>', status: 503, type: 'text/html' },
  ];
  const fetch = vi.spyOn(globalThis, 'fetch');
  vi.stubGlobal('document', { cookie: 'XSRF-TOKEN=fixture' });
  try {
    const results = [];
    for (const { body, status, type } of errors) {
      for (const readOnly of [true, false]) {
        fetch.mockResolvedValueOnce(new Response(body, { status, headers: { 'Content-Type': type } }));
        try {
          results.push((await request('/api/health', { method: 'POST', readOnly })).data);
        } catch (error) {
          if (!(error instanceof TransportError)) throw error;
          const sent = fetch.mock.lastCall?.[1]?.headers as Headers;
          results.push([error.status, error.uncertain, error.responseReceived, sent.get('X-XSRF-TOKEN')]);
          if (type === 'text/html' && readOnly) results.push(error.message);
        }
      }
    }
    fetch.mockResolvedValueOnce(Response.json({ code: 'SUCCESS', message: '成功', data: null }));
    results.push((await request('/api/health')).data);
    expect(results).toMatchInlineSnapshot(`
      [
        [
          200,
          false,
          true,
          "fixture",
        ],
        [
          200,
          true,
          true,
          "fixture",
        ],
        [
          503,
          false,
          true,
          "fixture",
        ],
        [
          503,
          true,
          true,
          "fixture",
        ],
        [
          503,
          false,
          true,
          "fixture",
        ],
        [
          503,
          true,
          true,
          "fixture",
        ],
        [
          503,
          false,
          true,
          "fixture",
        ],
        "Planloom 服务返回了无法处理的响应。",
        [
          503,
          true,
          true,
          "fixture",
        ],
        {
          "code": "SUCCESS",
          "data": null,
          "message": "成功",
        },
      ]
    `);
  } finally {
    vi.unstubAllGlobals();
    fetch.mockRestore();
  }
});

it('读回和预览 POST 网络失败时保留保护头与只读错误语义', async () => {
  const fetch = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('断开连接'));
  vi.stubGlobal('document', { cookie: 'XSRF-TOKEN=fixture' });
  queryClient.setQueryData(healthQueryKey, { data: { data: { pid: 420, status: 'UP' } } });
  const unpublish = publishWorkspaceAdmission({ generation: 0, ready: true, readOnly: false,
    workspace: { pid: 420, path: '/isolated/planloom.sqlite' } });
  try {
    const activity = createUnplannedActivity('2026-11-19');
    const payload = { name: '测试活动', activityTagId: '1' };
    const headers = { 'Idempotency-Key': 'fixture-key' };
    const endpoints = [
      () => activity.readResult(payload, headers),
      () => previewUnplannedActivityDeletion('22'),
      () => previewTaskCompletion('23', 0),
      () => previewTaskCompletionUndo('23', 0),
      () => activity.write(payload, headers),
    ];
    const failures = [];
    for (const send of endpoints) {
      try {
        await send();
        failures.push('返回成功');
      } catch (error) {
        if (!(error instanceof TransportError)) throw error;
        const [url, init] = fetch.mock.lastCall ?? [];
        const sent = init?.headers as Headers;
        failures.push([url, init?.method, sent.get('X-Planloom-Service-Pid'), sent.get('X-XSRF-TOKEN'),
          error.uncertain, error.responseReceived, error.message]);
      }
    }
    expect(failures).toMatchInlineSnapshot(`
      [
        [
          "/api/days/2026-11-19/unplanned-activities/result",
          "POST",
          "420",
          "fixture",
          false,
          false,
          "无法连接 Planloom 服务。",
        ],
        [
          "/api/unplanned-activities/22/deletion-preview",
          "POST",
          "420",
          "fixture",
          false,
          false,
          "无法连接 Planloom 服务。",
        ],
        [
          "/api/tasks/23/complete/preview",
          "POST",
          "420",
          "fixture",
          false,
          false,
          "无法连接 Planloom 服务。",
        ],
        [
          "/api/tasks/23/undo-completion/preview",
          "POST",
          "420",
          "fixture",
          false,
          false,
          "无法连接 Planloom 服务。",
        ],
        [
          "/api/days/2026-11-19/unplanned-activities",
          "POST",
          "420",
          "fixture",
          true,
          false,
          "结果待核实，请刷新读回后再重试。",
        ],
      ]
    `);
  } finally {
    unpublish();
    queryClient.removeQueries({ queryKey: healthQueryKey });
    vi.unstubAllGlobals();
    fetch.mockRestore();
  }
});

it('响应头前后取消读取都保留相同的取消原因', async () => {
  const fetch = vi.spyOn(globalThis, 'fetch');
  vi.stubGlobal('document', { cookie: '' });
  queryClient.setQueryData(healthQueryKey, { data: { data: { pid: 420, status: 'UP' } } });
  const unpublish = publishWorkspaceAdmission({ generation: 0, ready: true, readOnly: false,
    workspace: { pid: 420, path: '/isolated/planloom.sqlite' } });
  try {
    const results = [];
    for (const phase of ['headers', 'body']) {
      const abort = new AbortController();
      const reason = new Error('取消读取');
      const reading = new Promise<never>((_, reject) => {
        abort.signal.addEventListener('abort', () => reject(reason), { once: true });
      });
      if (phase === 'headers') fetch.mockReturnValueOnce(reading);
      else {
        const response = new Response(null, { headers: { 'Content-Type': 'application/json' } });
        vi.spyOn(response, 'json').mockReturnValueOnce(reading);
        fetch.mockResolvedValueOnce(response);
      }
      const cancelled = previewTaskCompletion('23', 0, abort.signal).catch(error => (error === reason ? error.message : String(error)));
      await Promise.resolve();
      abort.abort(reason);
      results.push(await cancelled);
    }
    expect(results).toMatchInlineSnapshot(`
      [
        "取消读取",
        "取消读取",
      ]
    `);
  } finally {
    unpublish();
    queryClient.removeQueries({ queryKey: healthQueryKey });
    vi.unstubAllGlobals();
    fetch.mockRestore();
  }
});
