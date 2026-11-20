import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { getHealth } from '../features/settings/api/health';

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
