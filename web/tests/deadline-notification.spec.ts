import { expect } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { goalTestSession } from './goal-detail-fixture';
import { test } from './isolated-server';

test.use({ initialClock: '2026-11-18T04:00:00Z' });

async function captureNotifications(home: string) {
  const helper = join(home, 'local/Planloom Notifications.app/Contents/MacOS');
  await mkdir(helper, { recursive: true });
  const log = join(home, 'notifications.log');
  await writeFile(join(helper, 'planloom-notification'),
    '#!/bin/sh\nprintf "%s %s %s\\n" "$1" "$3" "$4" >> ' + JSON.stringify(log) + '\n', { mode: 0o700 });
  return () => readFile(log, 'utf8').catch(error => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });
}

test('原定结束时刻发出通知，做满和服务错过时均不再发出', async ({ page, service }) => {
  const read = await captureNotifications(service.home);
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

test('作息卡暂停、提前停止和从未开始时保持静默，活动无原定时段也保持静默', async ({ page, service }) => {
  const read = await captureNotifications(service.home);
  const { data } = await goalTestSession(page, service);
  const date = '2026-11-19';
  const day = '/days/' + date;
  const tags = (await data('GET', '/activity-tags')).items as { builtinCode: string; activityTagId: string }[];
  const activityTagId = (code: string) => tags.find(tag => tag.builtinCode === code)!.activityTagId;
  const codes = ['MEAL', 'EXERCISE', 'REST', 'FREE'];
  await data('PUT', '/schedule/template', {
    baseSlots: codes.map((code, index) => ({
      activityTagId: activityTagId(code), startTime: (10 + index) + ':00', endTime: (10 + index) + ':30', fixedOccupied: true,
    })),
    weekdayOverrides: [],
  });
  const temporary = '无原定时段';
  const time = async (utc: string) => {
    await service.setClock(date + 'T' + utc + 'Z');
    await delay(750);
  };
  const crossDeadline = async (hour: string) => {
    await time(hour + ':29:59');
    await time(hour + ':30:00');
    return await read();
  };
  await time('02:10:00');
  await page.goto(service.url + '/day/' + date);
  const card = (hour: number) => page.locator('article.day-schedule-card').filter({ hasText: hour + ':00–' + hour + ':30' });
  const timer = (hour: number, label: string) => card(hour).getByRole('button', { name: new RegExp('^' + label + '($|（)') });
  await timer(10, '开始计时').click();
  await timer(10, '暂停计时').waitFor();
  await time('02:20:00');
  await timer(10, '暂停计时').click();
  await timer(10, '继续计时').waitFor();
  const paused = await crossDeadline('02');

  await time('03:10:00');
  await timer(11, '开始计时').click();
  await timer(11, '暂停计时').waitFor();
  await time('03:20:00');
  await timer(11, '结束本次').click();
  const result = page.getByRole('dialog', { name: '记录本次结果', exact: true });
  await result.getByRole('radio', { name: '本次已完成', exact: true }).check();
  await result.getByRole('button', { name: '确认', exact: true }).click();
  await card(11).getByRole('img', { name: '本次已完成', exact: true }).waitFor();
  const ended = await crossDeadline('03');

  await time('04:10:00');
  await data('POST', day + '/unplanned-activities', { name: temporary, activityTagId: activityTagId('WORK') });
  await page.reload();
  const temporaryCard = page.locator('article.day-item').filter({ hasText: temporary });
  await temporaryCard.getByRole('button', { name: '开始计时', exact: true }).click();
  await temporaryCard.getByRole('button', { name: '暂停计时', exact: true }).waitFor();
  const neverStarted = await crossDeadline('04');
  const activeWithoutDeadline = (await data('GET', day)).runningTimer?.ownerName;
  await temporaryCard.getByRole('button', { name: '暂停计时', exact: true }).click();
  await temporaryCard.getByRole('button', { name: '继续计时', exact: true }).waitFor();

  await time('05:10:00');
  await timer(13, '开始计时').click();
  await timer(13, '暂停计时').waitFor();
  const scheduled = await crossDeadline('05');
  expect(JSON.stringify({ paused, ended, neverStarted, activeWithoutDeadline, scheduled }, null, 2) + '\n')
    .toMatchSnapshot('deadline-notification-schedule.json');
});
