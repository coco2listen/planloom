import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import { test } from './isolated-server';

test('复习默认间隔通过打包服务读回，并保留冲突来源和幂等结果', async ({ request, service }) => {
  const origin = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin' };
  await request.get(service.url + '/api/setup', { headers: origin });
  const token = (await request.storageState()).cookies.find((cookie) => cookie.name === 'XSRF-TOKEN');
  if (!token) throw new Error('缺少 Web CSRF Cookie');
  const web = { ...origin, 'X-XSRF-TOKEN': decodeURIComponent(token.value) };
  const setup = await request.post(service.url + '/api/setup', {
    headers: web,
    data: { name: '复习间隔验收', location: service.workspace, zoneId: 'Asia/Shanghai', boundaryTime: '04:00' },
  });
  if (!setup.ok()) throw new Error(await setup.text());
  const deadline = Date.now() + 10_000;
  while (!(await service.health()).initialized) {
    if (Date.now() >= deadline) throw new Error('隔离服务初始化超时');
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  const path = service.url + '/api/repetition/settings';
  const key = randomUUID();
  const intervals = { baseVersion: 0, round1Days: 2, round2Days: 4, round3Days: 8, round4Days: 15, round5Days: 31 };
  const patch = (data: object, headers: Record<string, string> = web, requestKey = randomUUID()) =>
    request.patch(path, { data, headers: { ...headers, 'Idempotency-Key': requestKey } });
  const denied = async (headers: Record<string, string>) => {
    const response = await patch(intervals, headers);
    return {
      status: response.status(), code: (await response.json()).code,
      challenge: response.headers()['www-authenticate']?.startsWith('Bearer') ?? false,
    };
  };

  const saved = await patch(intervals, web, key);
  const read = await request.get(service.url + '/api/schedule', { headers: origin });
  const stale = await patch({ baseVersion: 0, round3Days: 9 });
  const replay = await patch(intervals, web, key);
  const reused = await patch({ ...intervals, round5Days: 32 }, web, key);
  const conflict = (await stale.json()).versionConflict;
  expect(JSON.stringify({
    status: saved.status(),
    saved: (await saved.json()).data,
    read: (await read.json()).data?.repetitionSettings,
    stale: {
      status: stale.status(), code: (await stale.json()).code,
      currentVersion: conflict?.currentVersion,
      fields: conflict?.fields.map(({ field, currentValue, proposedValue, lastChange }) =>
        [field, currentValue.integer, proposedValue.integer, lastChange.channel, lastChange.changedAt]),
    },
    replay: [replay.status(), (await replay.json()).data],
    reused: [reused.status(), (await reused.json()).code],
    channels: {
      invalidBearer: await denied({ ...origin, Authorization: 'Bearer invalid' }),
      mcp: await denied({ ...origin, Authorization: 'Bearer ' + await service.mcpToken() }),
      noCsrf: await denied(origin),
      foreignOrigin: await denied({ Origin: 'https://example.invalid', 'Sec-Fetch-Site': 'cross-site' }),
      wrongHost: await denied({ ...web, Host: 'example.invalid' }),
    },
  }, null, 2) + '\n').toMatchSnapshot('repetition-settings-http.json');
});
