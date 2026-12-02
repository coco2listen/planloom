import { expect } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { goalTestSession } from './goal-detail-fixture';
import { test } from './isolated-server';

test.use({ initialClock: '2026-11-18T04:00:00Z' });

test('原定结束时刻发出通知，做满和服务错过时均不再发出', async ({ page, service }) => {
  const helper = join(service.home, 'local/Planloom Notifications.app/Contents/MacOS');
  await mkdir(helper, { recursive: true });
  const log = join(service.home, 'notifications.log');
  await writeFile(join(helper, 'planloom-notification'),
    '#!/bin/sh\nprintf "%s %s %s\\n" "$1" "$3" "$4" >> ' + JSON.stringify(log) + '\n', { mode: 0o700 });
  const { data, mcp, createTask } = await goalTestSession(page, service);
  const date = '2026-11-19';
  const day = '/days/' + date;
  const target = '原定结束提醒';
  const missed = '服务错过提醒';
  const study = (await data('GET', '/activity-tags')).items.find((tag: { builtinCode: string }) => tag.builtinCode === 'STUDY').activityTagId;
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '09:00', endTime: '11:00', activityTagId: study, fixedOccupied: false }],
    weekdayOverrides: [],
  });
  const draft = await data('PUT', day + '/draft', {
    draftId: null, baseDraftVersion: null, aiSummary: null, unscheduledTasks: [],
    items: await Promise.all([target, missed].map(async (name, index) => {
      const hour = index === 0 ? '09' : '10';
      return {
        kind: 'TASK', taskId: await createTask({ name, activityTagId: study }), activityTagId: study, aiReason: null,
        timeRange: { start: { local: date + 'T' + hour + ':00' }, end: { local: date + 'T' + hour + ':30' } },
      };
    })),
  }, mcp);
  await data('POST', '/drafts/' + draft.draftId + '/publish', { baseDraftVersion: draft.draftVersion });
  const read = () => readFile(log, 'utf8').catch(error => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });
  const time = async (utc: string) => {
    await service.setClock(date + 'T' + utc + 'Z');
    await delay(750);
  };
  await time('01:10:00');
  await page.goto(service.url + '/day/' + date);
  const timer = (name: string, label: string) => page.locator('article.day-item').filter({ hasText: name })
    .getByRole('button', { name: label, exact: true });
  await timer(target, '开始计时').click();
  await timer(target, '暂停计时').waitFor();
  await time('01:29:59');
  const before = await read();
  await time('01:30:00');
  const due = await read();
  await time('01:40:00');
  const running = (await data('GET', day)).runningTimer?.ownerName;
  const fullDuration = await read();

  await timer(target, '暂停计时').click();
  await timer(target, '继续计时').waitFor();
  await time('02:20:00');
  await timer(missed, '开始计时').click();
  await timer(missed, '暂停计时').waitFor();
  await time('02:29:59');
  await service.stopProcess();
  await time('02:30:00');
  await service.restartInitialized();
  await delay(750);
  expect(JSON.stringify({ before, due, running, fullDuration, afterRestart: await read() }, null, 2) + '\n')
    .toMatchSnapshot('deadline-notification.json');
});
