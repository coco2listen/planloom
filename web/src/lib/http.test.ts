import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { queryClient } from '../app/providers';
import { publishWorkspaceAdmission } from '../app/workspace-admission';
import { publishDraft, updatePlanItem } from '../features/dayplan/api/dayplan';
import { createUnplannedActivity, previewUnplannedActivityDeletion } from '../features/execution/api/execution';
import { repetitionSettingsWrite } from '../features/repetition/api/repetition';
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
  const badEnvelopes = [
    ['空对象', {}],
    ['缺少状态码', { message: '成功', data: null }],
    ['缺少消息', { code: 'SUCCESS', data: null }],
    ['缺少数据', { code: 'SUCCESS', message: '成功' }],
  ] as const;
  const badProblems = [
    ['空值', null],
    ['缺少必填字段', { title: '临时错误' }],
    ['状态不一致', { type: 'about:blank', title: '临时错误', code: 'SERVICE_UNAVAILABLE', status: 500 }],
  ] as const;
  const errors = [
    ...badEnvelopes.map(([label, body]) => [label, JSON.stringify(body), 200, 'application/json'] as const),
    ...badProblems.map(([label, body]) => [label, JSON.stringify(body), 503, 'application/problem+json'] as const),
    ...[404, 502, 503].flatMap(status => [
      ['HTML', '<p>服务异常</p>', status, 'text/html'],
      ['普通 JSON', '{"error":"服务异常"}', status, 'application/json'],
    ] as const),
  ];
  const problem = { type: 'about:blank', title: '临时错误', code: 'SERVICE_UNAVAILABLE', status: 503 };
  const withoutProblemFields = (['type', 'title', 'code', 'status'] as const).map(field => {
    const { [field]: _removed, ...body } = problem;
    return ['Problem 缺少 ' + field, JSON.stringify(body), problem.status, 'application/problem+json'] as const;
  });
  const fetch = vi.spyOn(globalThis, 'fetch');
  vi.stubGlobal('document', { cookie: 'XSRF-TOKEN=fixture' });
  try {
    const results = [];
    const counterexamples = [];
    for (const [label, body, status, type] of [...errors, ...withoutProblemFields]) {
      const observations = [];
      for (const readOnly of [true, false]) {
        fetch.mockResolvedValueOnce(new Response(body, { status, headers: { 'Content-Type': type } }));
        try {
          observations.push((await request('/api/health', { method: 'POST', readOnly })).data);
        } catch (error) {
          if (!(error instanceof TransportError)) throw error;
          const sent = fetch.mock.lastCall?.[1]?.headers as Headers;
          observations.push([error.status, error.uncertain, error.responseReceived, sent.get('X-XSRF-TOKEN'),
            readOnly ? error.message : null]);
        }
      }
      const expected = [
        [status, false, true, 'fixture', 'Planloom 服务返回了无法处理的响应。'],
        [status, true, true, 'fixture', null],
      ];
      if (JSON.stringify(observations) !== JSON.stringify(expected)) {
        counterexamples.push({ label, body, status, type, expected, actual: observations });
      }
      if (!label.startsWith('Problem 缺少 ')) {
        results.push(label + ' / ' + status + ' → ' + JSON.stringify(observations));
      }
    }
    results.push('反例 ' + JSON.stringify(counterexamples));
    fetch.mockResolvedValueOnce(Response.json({ code: 'SUCCESS', message: '成功', data: null }));
    results.push(JSON.stringify((await request('/api/health')).data));
    expect(results.join('\n')).toMatchInlineSnapshot(`
      "空对象 / 200 → [[200,false,true,"fixture","Planloom 服务返回了无法处理的响应。"],[200,true,true,"fixture",null]]
      缺少状态码 / 200 → [[200,false,true,"fixture","Planloom 服务返回了无法处理的响应。"],[200,true,true,"fixture",null]]
      缺少消息 / 200 → [[200,false,true,"fixture","Planloom 服务返回了无法处理的响应。"],[200,true,true,"fixture",null]]
      缺少数据 / 200 → [[200,false,true,"fixture","Planloom 服务返回了无法处理的响应。"],[200,true,true,"fixture",null]]
      空值 / 503 → [[503,false,true,"fixture","Planloom 服务返回了无法处理的响应。"],[503,true,true,"fixture",null]]
      缺少必填字段 / 503 → [[503,false,true,"fixture","Planloom 服务返回了无法处理的响应。"],[503,true,true,"fixture",null]]
      状态不一致 / 503 → [[503,false,true,"fixture","Planloom 服务返回了无法处理的响应。"],[503,true,true,"fixture",null]]
      HTML / 404 → [[404,false,true,"fixture","Planloom 服务返回了无法处理的响应。"],[404,true,true,"fixture",null]]
      普通 JSON / 404 → [[404,false,true,"fixture","Planloom 服务返回了无法处理的响应。"],[404,true,true,"fixture",null]]
      HTML / 502 → [[502,false,true,"fixture","Planloom 服务返回了无法处理的响应。"],[502,true,true,"fixture",null]]
      普通 JSON / 502 → [[502,false,true,"fixture","Planloom 服务返回了无法处理的响应。"],[502,true,true,"fixture",null]]
      HTML / 503 → [[503,false,true,"fixture","Planloom 服务返回了无法处理的响应。"],[503,true,true,"fixture",null]]
      普通 JSON / 503 → [[503,false,true,"fixture","Planloom 服务返回了无法处理的响应。"],[503,true,true,"fixture",null]]
      反例 []
      {"code":"SUCCESS","message":"成功","data":null}"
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
    const publication = publishDraft('24');
    const payload = { name: '测试活动', activityTagId: '1' };
    const headers = { 'Idempotency-Key': 'fixture-key' };
    const pairs = [
      [() => activity.readResult(payload, headers), () => activity.write(payload, headers)],
      [() => publication.receipt({ baseDraftVersion: 0 }, headers),
        () => publication.write({ baseDraftVersion: 0 }, headers)],
    ] as const;
    const endpoints = [
      ...pairs.flatMap(([read, write]) => [{ send: read, writes: false }, { send: write, writes: true }]),
      ...[
        () => previewUnplannedActivityDeletion('22'),
        () => previewTaskCompletion('23', 0),
        () => previewTaskCompletionUndo('23', 0),
        () => repetitionSettingsWrite.receipt({ baseVersion: 0 }, headers),
        () => updatePlanItem('25').receipt({ basePlanVersion: 0, timeRange: {
          start: { local: '2026-11-19T08:00' }, end: { local: '2026-11-19T09:00' },
        } }, headers),
      ].map(send => ({ send, writes: false })),
    ];
    const failures = [];
    const counterexamples = [];
    for (const { send, writes } of endpoints) {
      try {
        await send();
        counterexamples.push({ writes, actual: '返回成功' });
      } catch (error) {
        if (!(error instanceof TransportError)) throw error;
        const [url, init] = fetch.mock.lastCall ?? [];
        const sent = init?.headers as Headers;
        const observed = [url, init?.method, sent.get('X-Planloom-Service-Pid'), sent.get('X-XSRF-TOKEN'),
          error.uncertain, error.responseReceived, error.message];
        const expected = ['POST', '420', 'fixture', writes, false,
          writes ? '结果待核实，请刷新读回后再重试。' : '无法连接 Planloom 服务。'];
        if (JSON.stringify(observed.slice(1)) !== JSON.stringify(expected)) {
          counterexamples.push({ url, writes, expected, actual: observed.slice(1) });
        }
        failures.push(observed);
      }
    }
    expect(counterexamples).toMatchInlineSnapshot(`[]`);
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
          "/api/days/2026-11-19/unplanned-activities",
          "POST",
          "420",
          "fixture",
          true,
          false,
          "结果待核实，请刷新读回后再重试。",
        ],
        [
          "/api/drafts/24/publish/result",
          "POST",
          "420",
          "fixture",
          false,
          false,
          "无法连接 Planloom 服务。",
        ],
        [
          "/api/drafts/24/publish",
          "POST",
          "420",
          "fixture",
          true,
          false,
          "结果待核实，请刷新读回后再重试。",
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
          "/api/repetition/settings/result",
          "POST",
          "420",
          "fixture",
          false,
          false,
          "无法连接 Planloom 服务。",
        ],
        [
          "/api/plan-items/25/update/result",
          "POST",
          "420",
          "fixture",
          false,
          false,
          "无法连接 Planloom 服务。",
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
    const counterexamples = [];
    for (const phase of ['before', 'headers', 'body']) {
      for (const reason of [new Error('取消读取'), new DOMException('请求已结束', 'AbortError'), { fixture: '取消标记' }]) {
        const abort = new AbortController();
        const calls = fetch.mock.calls.length;
        let markReached!: () => void;
        const reached = new Promise<void>(resolve => { markReached = resolve; });
        if (phase === 'before') {
          abort.abort(reason);
          markReached();
        } else {
          const reading = new Promise<never>((_, reject) => {
            abort.signal.addEventListener('abort', () => reject(reason), { once: true });
          });
          if (phase === 'headers') {
            fetch.mockImplementationOnce(() => {
              markReached();
              return reading;
            });
          } else {
            const response = new Response(null, { headers: { 'Content-Type': 'application/json' } });
            vi.spyOn(response, 'json').mockImplementationOnce(() => {
              markReached();
              return reading;
            });
            fetch.mockResolvedValueOnce(response);
          }
        }
        const cancelled = previewTaskCompletion('23', 0, abort.signal).catch(error => error);
        const enteredPhase = await Promise.race([reached.then(() => true), cancelled.then(() => false)]);
        if (enteredPhase) abort.abort(reason);
        const actual: unknown = await cancelled;
        const sent = fetch.mock.calls.length - calls;
        if (!enteredPhase || actual !== reason || sent !== (phase === 'before' ? 0 : 1)) {
          counterexamples.push({ phase, enteredPhase, sent, reason, actual });
        }
        if (phase !== 'before' && reason instanceof Error) {
          results.push(phase + ' / ' + (actual === reason ? reason.message : String(actual)));
        }
      }
    }
    expect({ concrete: results, counterexamples }).toMatchInlineSnapshot(`
      {
        "concrete": [
          "headers / 取消读取",
          "headers / 请求已结束",
          "body / 取消读取",
          "body / 请求已结束",
        ],
        "counterexamples": [],
      }
    `);
  } finally {
    unpublish();
    queryClient.removeQueries({ queryKey: healthQueryKey });
    vi.unstubAllGlobals();
    fetch.mockRestore();
  }
});
