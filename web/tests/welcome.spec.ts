import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import type { ActivityTagListVO } from '../src/features/schedule/types/schedule';
import { test } from './isolated-server';
import { observePage } from './trim-observation';

test('首次引导读取任务状态，有基础模板后才能开始规划', async ({ page, service }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto(service.url + '/tasks');
  await page.waitForURL('**/welcome');
  const focus = page.getByRole('region', { name: '作息', exact: true });
  await focus.getByRole('link', { name: '去设置', exact: true }).waitFor();
  const initial = await observePage(page);
  const entry = new URL(page.url()).pathname;
  const navDuringWelcome = await page.getByRole('navigation', { name: '主导航' }).count();
  const taskDescriptions = await page.getByRole('list', { name: '引导任务' }).getByRole('group')
    .evaluateAll(groups => groups.map(group => group.getAttribute('aria-description')));

  const headers = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin' };
  const tags = await page.request.get(service.url + '/api/activity-tags', { headers });
  if (!tags.ok()) throw new Error(await tags.text());
  const { items } = (await tags.json()).data as ActivityTagListVO;
  const study = items.find(tag => tag.builtinCode === 'STUDY');
  const xsrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN');
  if (!study || !xsrf) throw new Error('缺少学习活动标签或隔离浏览器 CSRF Cookie');
  const saved = await page.request.put(service.url + '/api/schedule/template', {
    headers: { ...headers, 'Idempotency-Key': randomUUID(), 'X-XSRF-TOKEN': decodeURIComponent(xsrf.value) },
    data: {
      baseSlots: [{ startTime: '14:00', endTime: '15:00', activityTagId: study.activityTagId, fixedOccupied: false }],
      weekdayOverrides: [],
      todayRemaining: 'USE_NEW',
    },
  });
  if (!saved.ok()) throw new Error(await saved.text());

  await page.reload();
  const start = page.getByRole('button', { name: '开始规划', exact: true });
  await start.waitFor();
  const ready = await observePage(page);
  await start.click();
  await page.waitForURL('**/goals');
  const destination = new URL(page.url()).pathname;
  const progress = await page.request.get(service.url + '/api/welcome', { headers });
  if (!progress.ok()) throw new Error(await progress.text());
  const completed = (await progress.json()).data;
  await page.goto(service.url + '/welcome');
  await page.waitForURL('**/goals');
  const reopened = new URL(page.url()).pathname;

  expect(JSON.stringify({ entry, navDuringWelcome, initial, taskDescriptions, ready, destination, completed, reopened }, null, 2) + '\n')
    .toMatchSnapshot('welcome-progression.json');
});
