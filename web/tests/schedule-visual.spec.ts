import { expect } from '@playwright/test';
import { goalTestSession } from './goal-detail-fixture';
import { test } from './isolated-server';
import type { ActivityTagVO, SaveScheduleTemplateDTO } from '../src/features/schedule/types/schedule';

test('作息首次加载显示骨架，断连保留矩阵并限制编辑，恢复后重新读取', async ({ page, service }) => {
  await goalTestSession(page, service);
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route('**/api/schedule', async route => {
    await promise;
    await route.continue();
  });
  await page.goto(service.url + '/schedule');
  const skeleton = page.locator('[data-slot="skeleton"]').first();
  await skeleton.waitFor();
  const loading = await skeleton.isVisible();
  resolve();
  const matrix = page.getByRole('region', { name: '作息周矩阵' });
  await matrix.waitFor();
  await service.stopProcess();
  const retention = page.locator('.ui-connection-banner').filter({ hasText: '连接已断开，页面暂为只读。' });
  await retention.waitFor();
  const states = await Promise.all(['活动标签', '时长与偏好', '保存作息'].map(async name =>
    [name, await page.getByRole('button', { name, exact: true }).isDisabled()]));
  const offlineText = (await retention.textContent())?.split('上次读取')[0];
  const navBackground = await page.getByRole('banner').first().evaluate(header => getComputedStyle(header).backgroundColor);
  await service.restartInitialized();
  const restored = page.getByText('连接已恢复', { exact: false });
  await restored.waitFor();
  const recoveryText = await restored.textContent();
  await restored.waitFor({ state: 'hidden' });
  expect(JSON.stringify({ loading, retention: offlineText, states, navBackground,
    restored: recoveryText, recoveryDismissed: !await restored.isVisible(), matrixRetained: await matrix.isVisible(),
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) }, null, 2) + '\n')
    .toMatchSnapshot('schedule-connection-trim.json');
});

test('恢复已停用的内置标签时拒绝同名冲突并保留两条记录', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service);
  const tags = await data('GET', '/activity-tags');
  const free = tags.items.find(({ builtinCode }: ActivityTagVO) => builtinCode === 'FREE');
  await data('POST', '/activity-tags/' + free.activityTagId + '/disable', { baseVersion: free.version });
  await data('POST', '/activity-tags', { name: '自由', category: 'LIFE', colorKey: 'free' });
  await page.goto(service.url + '/schedule');
  await page.getByRole('button', { name: '活动标签', exact: true }).click();
  const manager = page.getByRole('dialog', { name: '活动标签' });
  await manager.getByRole('button', { name: '恢复启用自由' }).click();
  const confirmation = await manager.getByRole('region', { name: '确认标签操作' }).ariaSnapshot();
  const response = page.waitForResponse(candidate => candidate.request().method() === 'POST'
    && candidate.url().endsWith('/' + free.activityTagId + '/enable'));
  await manager.getByRole('button', { name: '确认恢复启用' }).click();
  const result = await response;
  const problem = await result.json();
  const feedback = manager.getByText(problem.detail, { exact: true });
  await feedback.waitFor();
  const latest = await data('GET', '/activity-tags?includeDisabled=true');
  expect(JSON.stringify({ confirmation, result: [result.status(), problem.code, await feedback.textContent()],
    tags: latest.items.filter(({ name }: ActivityTagVO) => name === '自由')
      .map(({ builtinCode, disabledAt }: ActivityTagVO) => [builtinCode, Boolean(disabledAt)]),
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) }, null, 2) + '\n')
    .toMatchSnapshot('schedule-tag-restore-trim.json');
});

test('作息保存响应丢失后读回并按原幂等键重试', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service);
  await page.goto(service.url + '/schedule');
  await page.getByRole('button', { name: /基础模板 16:00 – 17:00/ }).click();
  const editor = page.getByRole('dialog', { name: '编辑作息格子' });
  await editor.getByRole('button', { name: '工作', exact: true }).click();
  await editor.getByRole('button', { name: '完成' }).click();
  const keys: string[] = [];
  const bodies: string[] = [];
  let firstSave: number | undefined;
  let secondSave: number | undefined;
  await page.route('**/api/schedule/template', async route => {
    keys.push((await route.request().allHeaders())['idempotency-key']);
    bodies.push(route.request().postData() ?? '');
    const upstream = await route.fetch();
    if (keys.length > 1) {
      secondSave = upstream.status();
      await route.fulfill({ response: upstream });
      return;
    }
    firstSave = upstream.status();
    await route.abort('failed');
  });
  await page.getByRole('button', { name: '保存作息' }).click();
  const readBack = page.getByRole('button', { name: '读回作息', exact: true });
  await readBack.waitFor();
  const retry = page.getByRole('button', { name: '按原请求重试' });
  const locked = await retry.isDisabled();
  const beforeRetry = await data('GET', '/schedule');
  await readBack.click();
  await retry.click();
  await page.getByText('已保存', { exact: true }).waitFor();
  const afterRetry = await data('GET', '/schedule');
  expect(JSON.stringify({ firstSave, secondSave, locked, attempts: keys.length, sameKey: keys[0] === keys[1],
    samePayload: bodies[0] === bodies[1], sameVersion: beforeRetry.template.version.versionId === afterRetry.template.version.versionId,
    savedSlots: afterRetry.template.baseSlots.map(({ startTime, endTime }: { startTime: string; endTime: string }) => [startTime, endTime]),
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) }, null, 2) + '\n')
    .toMatchSnapshot('schedule-uncertain-save-trim.json');
});

test('已配置作息的周矩阵视觉基线', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service, '2026-11-19', '04:00');
  const tags: ActivityTagVO[] = (await data('GET', '/activity-tags')).items;
  function slot(startTime: string, endTime: string, code: string, fixedOccupied = false) {
    return { startTime, endTime, activityTagId: tags.find(tag => tag.builtinCode === code)!.activityTagId, fixedOccupied };
  }
  const payload: SaveScheduleTemplateDTO = {
    baseSlots: [slot('04:00', '07:00', 'SLEEP'), slot('07:00', '08:00', 'MEAL'),
      slot('09:00', '11:00', 'STUDY'), slot('11:00', '12:00', 'REVIEW'), slot('12:00', '12:30', 'MEAL'),
      slot('12:30', '13:00', 'REST'), slot('13:00', '14:00', 'WORK', true), slot('14:00', '15:00', 'WORK'),
      slot('15:00', '16:00', 'PRACTICE'), slot('17:00', '18:00', 'EXERCISE'), slot('18:00', '19:00', 'MEAL'),
      slot('23:00', '04:00', 'SLEEP')],
    weekdayOverrides: [{ weekday: 6, slots: [slot('04:00', '08:00', 'SLEEP'), slot('08:00', '09:00', 'MEAL'),
      slot('09:00', '11:00', 'EXERCISE'), slot('11:00', '12:00', 'FREE'), slot('12:00', '13:00', 'MEAL'),
      slot('13:00', '17:00', 'FREE'), slot('17:00', '18:00', 'STUDY')] }],
  };
  await data('PUT', '/schedule/template', payload);
  await page.goto(service.url + '/schedule');
  await page.getByRole('region', { name: '作息周矩阵' }).waitFor();
  await expect(page).toHaveScreenshot('schedule-week-matrix-1440.png', { animations: 'disabled', maxDiffPixels: 24 });
});

test('模板读回检测其他更新，并保留不同时间格的改动', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service, '2026-11-19', '04:00');
  const tags: ActivityTagVO[] = (await data('GET', '/activity-tags')).items;
  await data('PUT', '/schedule/template', { baseSlots: [], weekdayOverrides: [] });
  await page.goto(service.url + '/schedule');
  await page.getByRole('button', { name: '基础模板 16:00 – 17:00 未安排' }).click();
  const editor = page.getByRole('dialog', { name: '编辑作息格子' });
  await editor.getByRole('button', { name: '工作', exact: true }).click();
  await editor.getByRole('button', { name: '完成' }).click();

  await data('PUT', '/schedule/template', { baseSlots: [
    { startTime: '12:00', endTime: '13:00', activityTagId: tags.find(tag => tag.builtinCode === 'MEAL')!.activityTagId,
      fixedOccupied: false },
  ], weekdayOverrides: [] });
  const save = page.getByRole('button', { name: '保存作息', exact: true });
  await save.click();
  const conflict = page.getByText('作息已在其他位置更新', { exact: true });
  await conflict.waitFor();
  const conflictMessage = await conflict.textContent();
  await page.getByRole('button', { name: '读回作息' }).click();
  await save.click();
  await page.getByText('已保存', { exact: true }).waitFor();
  const latest = await data('GET', '/schedule');
  const slots = latest.template.baseSlots.map((slot: {
    startTime: string; endTime: string; activityTag: ActivityTagVO;
  }) => [slot.startTime, slot.endTime, slot.activityTag.builtinCode]);
  expect(JSON.stringify({ conflictMessage, slots }, null, 2) + '\n').toMatchSnapshot('schedule-template-conflict.json');
});

test('标签停用受阻时定位模板格，并可打开引用该标签的日计划', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service, '2026-11-19', '04:00');
  const tag = await data('POST', '/activity-tags', { name: '白天研究', category: 'TASK', colorKey: 'work' });
  const activity = { activityTagId: tag.activityTagId, fixedOccupied: false };
  await data('PUT', '/schedule/template', { baseSlots: [], weekdayOverrides: [
    { weekday: 6, slots: [{ startTime: '20:00', endTime: '21:00', ...activity }] },
  ] });
  await data('POST', '/schedule/exceptions', { businessDate: '2026-11-20', slots: [{ start: null, end: null, ...activity }] });
  await page.goto(service.url + '/schedule');
  const manager = page.getByRole('dialog', { name: '活动标签' });
  async function showReferences() {
    await page.getByRole('button', { name: '活动标签', exact: true }).click();
    await manager.getByRole('button', { name: '停用白天研究' }).click();
    await manager.getByRole('button', { name: '确认停用' }).click();
    await manager.getByRole('button', { name: '定位' }).waitFor();
  }
  await showReferences();
  const reference = await manager.getByText('星期六 · 20:00–21:00', { exact: true }).textContent();
  await manager.getByRole('button', { name: '定位' }).click();
  await manager.waitFor({ state: 'hidden' });
  const location = page.getByRole('button', { name: '星期六 20:00 – 21:00 白天研究' });
  const focused = await location.evaluate(button => document.activeElement === button);
  const highlighted = await location.getAttribute('data-highlighted');
  const scrolled = await page.evaluate(() => scrollY > 0);
  await showReferences();
  await manager.getByRole('link', { name: '打开日计划' }).click();
  await page.waitForURL('**/day/2026-11-20');
  const dayAction = await page.getByRole('button', { name: '调整当日作息' }).textContent();
  expect(JSON.stringify({ reference, focused, highlighted, scrolled, dayAction }, null, 2) + '\n')
    .toMatchSnapshot('schedule-tag-references.json');
});
