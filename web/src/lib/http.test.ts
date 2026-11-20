import { setupServer } from 'msw/node';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { getGetHealthMockHandler } from '../api/generated/endpoints.msw';
import { getHealth } from '../api/generated/endpoints';

const server = setupServer(getGetHealthMockHandler({
  code: 'SUCCESS',
  message: '成功',
  data: { service: 'planloom', pid: 420, status: 'UP', initialized: true },
}));

beforeAll(() => server.listen());
afterAll(() => server.close());

it('经生成的 MSW handler 读取 Orval 声明的健康响应', async () => {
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
