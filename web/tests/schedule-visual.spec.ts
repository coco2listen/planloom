import { readFile, writeFile } from 'node:fs/promises';
import { expect, type Page, type TestInfo } from '@playwright/test';
import type { ActivityTagVO, CreateScheduleExceptionDTO, EffectiveScheduleDayVO, SchedulePageVO, WeekTemplateDraftDTO, WeekTemplatePreviewVO } from '../src/features/schedule/types/schedule';
import { test } from './isolated-server';
import { designEvidence, pixelCalibration, variantEvidence } from './visual-evidence';

const viewports = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }];
const exampleDate = '2026-11-16';
const boardSlots = [
  ['07:30', '08:00', 'MEAL', '早餐'],
  ['08:00', '09:30', 'REVIEW', '晨间复习'],
  ['09:30', '12:00', 'STUDY', 'Spring 事务'],
  ['12:00', '13:00', 'MEAL', '午餐'],
  ['13:00', '14:00', 'REST', '午休'],
  ['14:00', '16:00', 'PRACTICE', '订单接口'],
  ['16:00', '17:00', 'WORK', '上班'],
  ['17:00', '19:30', 'STUDY', '算法练习'],
  ['19:30', '20:30', 'MEAL', '晚餐'],
  ['20:30', '23:00', 'STUDY', 'MySQL 面试题'],
  ['23:00', '07:30', 'SLEEP', '睡觉'],
] as const;

test.use({ initialClock: '2026-11-01T04:00:00Z' });

async function read<T>(page: Page, path: string): Promise<T> {
  return page.evaluate(async (target) => {
    const response = await fetch(target);
    const body = await response.json();
    if (!response.ok) throw new Error(JSON.stringify(body));
    return body.data;
  }, path);
}

async function write<T>(page: Page, path: string, method: string, payload: object): Promise<T> {
  return page.evaluate(async ({ path, method, payload }) => {
    const token = document.cookie.split('; ').find((cookie) => cookie.startsWith('XSRF-TOKEN='))?.slice(11);
    if (!token) throw new Error('HTTP 写入需要 CSRF');
    const response = await fetch(path, {
      method,
      headers: { 'content-type': 'application/json', 'X-XSRF-TOKEN': decodeURIComponent(token), 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify(payload),
    });
    const body = await response.json();
    if (!response.ok) throw new Error(JSON.stringify(body));
    return body.data;
  }, { path, method, payload });
}

async function openWorkspace(page: Page, service: { url: string; workspace: string }) {
  await page.goto(service.url + '/setup');
  await page.getByLabel('位置', { exact: true }).fill(service.workspace);
  await page.getByRole('button', { name: '确认创建', exact: true }).click();
  await page.waitForURL(/\/day\/2026-11-01$/);
  await page.goto(service.url + '/schedule');
  await page.getByRole('button', { name: '编辑周模板', exact: true }).waitFor();
}

async function arrangeBoard(page: Page, service: { url: string; setClock: (instant: string) => Promise<void> },
  { fixedTaskSlots = false, restoreTag = false, practiceEvening = false } = {}) {
  const schedule = await read<SchedulePageVO>(page, '/api/schedule');
  const tags = Object.fromEntries(schedule.activityTags.map((tag) => [tag.builtinCode, tag.activityTagId]));
  const template: WeekTemplateDraftDTO = {
    baseCurrentVersionId: null, basePendingVersionId: null, basePendingVersion: null,
    effectiveFromDate: '2026-11-02',
    slots: Array.from({ length: 7 }, (_, index) => boardSlots.map(([start, end, code, activityName]) => ({
      weekday: index + 1, start, end, activityName, activityTagId: tags[practiceEvening && start === '17:00' ? 'PRACTICE' : code],
      fixedOccupied: code === 'WORK' || (fixedTaskSlots && ['REVIEW', 'STUDY', 'PRACTICE'].includes(code)),
    }))).flat(),
  };
  const preview = await write<WeekTemplatePreviewVO>(page, '/api/schedule/week-template/preview', 'POST', template);
  await write(page, '/api/schedule/week-template', 'PUT', { ...template, previewBasis: preview.previewBasis });
  await service.setClock('2026-11-03T13:10:00Z');
  if (restoreTag) {
    const builtin = schedule.activityTags.find((tag) => tag.builtinCode === 'FREE');
    if (!builtin) throw new Error('没有内置自由标签');
    await write(page, '/api/activity-tags/' + builtin.activityTagId + '/disable', 'POST', { baseVersion: builtin.version });
    const duplicate = await write<ActivityTagVO>(page, '/api/activity-tags', 'POST', {
      name: '自由', category: 'LIFE', colorKey: 'free', includeInPlan: true,
    });
    tags.FREE = duplicate.activityTagId;
  }
  for (const [businessDate, changes] of [
    ['2026-11-14', ['16:00']], ['2026-11-18', ['19:30']], ['2026-11-21', ['08:00', '09:30']],
  ] as const) {
    const day = (await read<SchedulePageVO>(page, '/api/schedule?date=' + businessDate)).selectedDay;
    const payload: CreateScheduleExceptionDTO = {
      businessDate,
      slots: day.slots.map((slot, index) => {
        const replace = changes.some((start) => slot.startLocal.slice(11, 16) === start);
        return {
          start: index === 0 ? null : { local: slot.startLocal },
          end: index === day.slots.length - 1 ? null : { local: slot.endLocal },
          activityTagId: replace ? tags.FREE : slot.activityTag.activityTagId,
          activityName: replace ? null : slot.activityName,
          fixedOccupied: !replace && slot.fixedOccupied,
        };
      }),
    };
    await write(page, '/api/schedule/exceptions', 'POST', payload);
  }
  await service.setClock('2026-11-16T04:00:00Z');
  await page.goto(service.url + '/schedule');
  await page.getByText('当前作息自 2026-11-02 起生效', { exact: true }).waitFor();
}

async function screens(page: Page, info: TestInfo, label: string, measure: (actual: Buffer, width: number) => Promise<object>) {
  const result = [];
  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const path = info.outputPath(label + '-' + viewport.width + '.png');
    const actual = await page.screenshot({ animations: 'disabled', path });
    await info.attach(label + '-' + viewport.width + '-实际', { path, contentType: 'image/png' });
    result.push({
      viewport,
      horizontalOverflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      ...await measure(actual, viewport.width),
    });
  }
  await writeFile(info.outputPath(label + '.json'), JSON.stringify(result, null, 2) + '\n');
  return result;
}

async function compareVariant(page: Page, info: TestInfo, name: string, changedRegion?: { top: number; bottom: number }) {
  return screens(page, info, name, async (actual, width) => {
    const directory = width === 1440 ? 'candidate' : 'narrow-candidate';
    const reference = await readFile(new URL(
      '../../.scratch/planloom-figma-ia/assets/review/' + directory + '/schedule_变体_' + name + '.png', import.meta.url));
    const label = 'schedule-' + name + '-' + width;
    const content = await variantEvidence(info, label, actual, reference, { top: 56 });
    const changed = changedRegion && await variantEvidence(info, label + '-保存结果区', actual, reference, changedRegion);
    return { ...content, changedRegionPixels: changed?.differingPixels };
  });
}

test('作息正式双视口使用同一天、有效模板、预算和例外', async ({ page, service }, info) => {
  await openWorkspace(page, service);
  await arrangeBoard(page, service);
  const schedule = await read<SchedulePageVO>(page, '/api/schedule');
  const measure = ({ budget, slots }: EffectiveScheduleDayVO) => [
    budget.allocatableMinutes, budget.fixedOccupiedMinutes, slots.length,
  ];
  const formal = [];
  const board = await screens(page, info, '作息默认', async (actual, width) => {
    const comparison = await designEvidence(info, 'schedule', width, actual, 56);
    const reference = await readFile(new URL('../../docs/design/frontend/exports/schedule-' + width + '.png', import.meta.url));
    const overall = await variantEvidence(info, '作息默认整图-' + width, actual, reference);
    if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
      const toleratedPixels = 7_000;
      const repeated = await page.screenshot({ animations: 'disabled' });
      formal.push({
        width,
        ...await pixelCalibration(info, actual, repeated, { board: 'schedule', width, toleratedPixels, shiftPixels: 1, top: 56 }),
        withinBoardTolerance: comparison.differingPixels <= toleratedPixels,
      });
    }
    const geometry = await page.locator('.schedule-header, .schedule-banner, .schedule-week, .schedule-exceptions, .schedule-budget, .schedule-preferences').evaluateAll(
      (nodes) => nodes.map((node) => {
        const { x, y, width, height } = node.getBoundingClientRect();
        return [x, y, width, height].map(Math.round);
      }));
    return { differingPixels: comparison.differingPixels, overall: overall.differingPixels, geometry };
  });
  if (formal.length) {
    expect.soft(JSON.stringify(formal, null, 2) + '\n').toMatchSnapshot('schedule-default-formal.json');
  }
  const sidebar = [];
  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    const details = page.locator('.schedule-coverage');
    await details.click();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.mouse.move(100, 400);
    const samples = [];
    for (let step = 0; step < 4; step++) {
      if (step > 0) {
        const before = await page.evaluate(() => window.scrollY);
        await page.mouse.wheel(0, 100);
        await page.waitForFunction((start) => window.scrollY > start, before);
      }
      samples.push(await page.evaluate(() => {
        const grid = document.querySelector('.schedule-grid')?.getBoundingClientRect();
        const aside = document.querySelector('.schedule-grid > aside');
        const rect = aside?.getBoundingClientRect();
        if (!grid || !aside || !rect) throw new Error('作息侧栏未显示');
        return {
          x: Math.round(rect.x),
          top: Math.round(rect.y),
          aligned: Math.abs(rect.y - Math.min(Math.max(16, grid.y), grid.bottom - rect.height)) <= 1,
          noInternalScroll: aside.scrollHeight <= aside.clientHeight,
        };
      }));
    }
    await details.click();
    await page.evaluate(() => window.scrollTo(0, 0));
    sidebar.push(samples);
  }
  await page.setViewportSize({ width: 1366, height: 803 });
  const expanded = await readFile(new URL(
    '../../.scratch/planloom-figma-ia/assets/review/candidate/schedule_1366_全高.png', import.meta.url));
  await variantEvidence(info, '作息全高-1366', await page.screenshot({ animations: 'disabled' }), expanded, { top: 56 });
  expect(JSON.stringify({
    selectedDate: schedule.selectedDay.businessDate,
    version: schedule.currentVersion?.effectiveFromDate,
    effective: measure(schedule.selectedDay),
    upcoming: schedule.exceptions.upcoming.map((entry) => [entry.businessDate, entry.changedSlotSummary.length]),
    expired: schedule.exceptions.expired.map((entry) => [entry.businessDate, entry.changedSlotSummary.length]),
    viewports: board.map(({ viewport, horizontalOverflow, geometry }) => ({ viewport, horizontalOverflow, geometry })),
    sidebar,
  }, null, 2) + '\n').toMatchSnapshot('schedule-visual-data.json');
});

test('未配置作息的正式双视口记录空预算', async ({ page, service }, info) => {
  await openWorkspace(page, service);
  await service.setClock('2026-11-16T04:00:00Z');
  await page.reload();
  await page.getByText('未配置', { exact: true }).waitFor();
  const states = await compareVariant(page, info, '未配置');
  const { selectedDay } = await read<SchedulePageVO>(page, '/api/schedule');
  expect(JSON.stringify({
    date: selectedDay.businessDate,
    budget: selectedDay.budget.allocatableMinutes,
    overflow: states.map(({ horizontalOverflow }) => horizontalOverflow),
  }, null, 2) + '\n').toMatchSnapshot('schedule-unconfigured-data.json');
});

test('作息变体使用实际编辑状态输出正式双视口差异', async ({ page, service }, info) => {
  await openWorkspace(page, service);
  const states: Record<string, Awaited<ReturnType<typeof compareVariant>>> = {};
  async function record(name: string) {
    states[name] = await compareVariant(page, info, name);
  }
  await arrangeBoard(page, service);
  const history = page.getByRole('button', { name: '配置历史', exact: true });
  await history.focus();
  await history.press('Enter');
  const historyDialog = page.getByRole('dialog', { name: '配置历史' });
  await historyDialog.getByRole('button', { name: /2026-11-02 起生效/ }).waitFor();
  const focusInside = await historyDialog.evaluate((node) => node.contains(document.activeElement));
  await record('配置历史');
  await page.keyboard.press('Escape');
  await historyDialog.waitFor({ state: 'hidden' });
  const focusReturned = await history.evaluate(async (node) => {
    // Radix 在关闭后的任务中归还焦点，弹窗已隐藏时该任务可能尚未运行。
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    return node === document.activeElement;
  });

  await page.getByRole('button', { name: '编辑周模板' }).click();
  const week = page.getByRole('dialog', { name: '编辑周模板' });
  await record('编辑周模板');
  await week.getByText('复制到其他星期', { exact: true }).click();
  for (const weekday of ['星期二', '星期三', '星期四', '星期五']) {
    await week.getByRole('checkbox', { name: weekday, exact: true }).check();
  }
  await record('复制到其他星期');
  await week.getByText('复制到其他星期', { exact: true }).click();
  await week.getByLabel('时段 3 具体名称').fill('Spring 事务边界');
  await record('未保存修改');
  await week.getByRole('button', { name: '预览生效', exact: true }).click();
  await week.getByText(/星期一初次生效 2026-11-23/).waitFor();
  await record('保存生效预览');
  await week.getByRole('button', { name: '删除时段 4', exact: true }).click();
  await week.getByRole('button', { name: '预览生效', exact: true }).click();
  await week.getByText('星期一 12:00–13:00 未覆盖', { exact: true }).waitFor();
  const gapSaveDisabled = await week.getByRole('button', { name: '确认保存', exact: true }).isDisabled();
  await record('周模板缺口');
  await week.getByRole('button', { name: '取消', exact: true }).click();
  await week.waitFor({ state: 'hidden' });

  await page.getByRole('button', { name: '编辑规划偏好', exact: true }).click();
  const preferences = page.getByRole('dialog', { name: '编辑规划偏好' });
  await preferences.getByLabel('默认专注时长（分钟）').waitFor();
  await record('编辑规划偏好');
  await preferences.getByRole('button', { name: '取消', exact: true }).click();

  await page.getByRole('button', { name: '新建作息例外', exact: true }).click();
  const chooseDate = page.getByRole('dialog', { name: '新建作息例外', exact: true });
  const dateField = chooseDate.getByLabel('业务日期', { exact: true });
  const continueButton = chooseDate.getByRole('button', { name: '继续', exact: true });
  await dateField.fill('2026-11-99');
  await dateField.blur();
  const invalidDateDisabled = await continueButton.isDisabled();
  await dateField.fill('2026-11-18');
  await dateField.blur();
  await record('新建作息例外');
  await chooseDate.getByRole('button', { name: '继续', exact: true }).click();
  const editException = page.getByRole('dialog', { name: '编辑作息例外', exact: true });
  await editException.getByLabel('例外时段 1 活动标签').waitFor();
  await record('编辑作息例外');
  await editException.getByRole('button', { name: '删除作息例外', exact: true }).click();
  const deleteException = page.getByRole('dialog', { name: /删除 .* 作息例外/ });
  await deleteException.getByRole('button', { name: '确认删除', exact: true }).waitFor();
  await record('删除作息例外');
  await page.goto(service.url + '/schedule');
  await page.getByRole('button', { name: '管理标签', exact: true }).click();
  const labels = page.getByRole('dialog', { name: '管理标签' });
  await labels.getByRole('button', { name: '停用学习', exact: true }).waitFor();
  await record('管理活动标签');
  await labels.getByRole('button', { name: '新建活动标签', exact: true }).click();
  await labels.getByLabel('名称', { exact: true }).fill('通勤');
  await labels.getByRole('checkbox', { name: '纳入计划与记录', exact: true }).check();
  await record('新建活动标签');
  await labels.getByRole('button', { name: '取消', exact: true }).click();
  await labels.getByRole('button', { name: '停用学习', exact: true }).click();
  await labels.getByRole('button', { name: '确认停用', exact: true }).click();
  await labels.getByText('当前周模板有 21 个引用。').waitFor();
  await record('停用活动标签');

  expect(JSON.stringify({
    focusInside, focusReturned, gapSaveDisabled, invalidDateDisabled,
    viewports: Object.fromEntries(Object.entries(states).map(([name, result]) =>
      [name, result.map(({ horizontalOverflow }) => horizontalOverflow)])),
  }, null, 2) + '\n').toMatchSnapshot('schedule-variant-interaction.json');
});

test('已配置的零预算保留实际固定占用，双视口生成差异', async ({ page, service }, info) => {
  await openWorkspace(page, service);
  await arrangeBoard(page, service, { fixedTaskSlots: true });
  await page.getByText('已排除固定占用 12 小时。', { exact: true }).waitFor();
  const measurements = await compareVariant(page, info, '已配置零预算');
  const { selectedDay } = await read<SchedulePageVO>(page, '/api/schedule');
  expect(JSON.stringify({
    configured: selectedDay.configured,
    budget: selectedDay.budget.allocatableMinutes,
    fixed: selectedDay.budget.fixedOccupiedMinutes,
    overflow: measurements.map(({ horizontalOverflow }) => horizontalOverflow),
  }, null, 2) + '\n').toMatchSnapshot('schedule-zero-budget-data.json');
});

test('只延迟真实作息读取并停止本次隔离进程，记录加载和断连状态', async ({ page, service }, info) => {
  await openWorkspace(page, service);
  await arrangeBoard(page, service);
  const { promise: pendingRead, resolve: releaseRead } = Promise.withResolvers<void>();
  await page.route(service.url + '/api/schedule', async (route) => {
    await pendingRead;
    await route.continue();
  });
  let loading;
  try {
    await page.reload();
    await page.getByText('正在读取作息…', { exact: true }).waitFor({ state: 'attached' });
    loading = await compareVariant(page, info, '加载中');
  } finally {
    releaseRead();
  }
  await page.getByText('当前作息自 2026-11-02 起生效', { exact: true }).waitFor();
  await page.unroute(service.url + '/api/schedule');
  await service.stopProcess();
  await page.getByText('保留上次读取的作息。编辑与保存暂停，连接恢复后会重新读取。', { exact: true }).waitFor();
  const unavailable = await compareVariant(page, info, '服务不可用');
  const writes = await Promise.all(['编辑周模板', '新建作息例外', '管理标签', '编辑规划偏好'].map((name) =>
    page.getByRole('button', { name, exact: true }).isDisabled()));

  expect(JSON.stringify({
    loading: loading.map(({ horizontalOverflow }) => horizontalOverflow),
    unavailable: unavailable.map(({ horizontalOverflow }) => horizontalOverflow),
    writes,
    cachedBudget: await page.getByText('11 小时', { exact: true }).count(),
  }, null, 2) + '\n').toMatchSnapshot('schedule-connection-visual-data.json');
});

test('恢复内置活动标签使用画板日期，真实同名恢复失败保持两条记录', async ({ page, service }, info) => {
  await openWorkspace(page, service);
  await arrangeBoard(page, service, { restoreTag: true });
  await page.getByRole('button', { name: '管理标签', exact: true }).click();
  const manager = page.getByRole('dialog', { name: '管理标签' });
  await manager.getByRole('button', { name: '恢复启用自由', exact: true }).click();
  await manager.getByText('恢复启用「自由」？', { exact: true }).waitFor();
  const confirmation = await compareVariant(page, info, '恢复启用活动标签');
  const onResponse = page.waitForResponse((response) => response.request().method() === 'POST' &&
    /\/api\/activity-tags\/\d+\/enable$/.test(response.url()));
  await manager.getByRole('button', { name: '确认恢复启用', exact: true }).click();
  const response = await onResponse;
  const problem = await response.json();
  await manager.getByText(problem.detail ?? problem.title, { exact: true }).waitFor();
  const conflict = await compareVariant(page, info, '恢复启用活动标签_同名冲突');
  const { items } = await read<{ items: ActivityTagVO[] }>(page, '/api/activity-tags?includeDisabled=true');
  expect(JSON.stringify({
    confirmation: confirmation.map(({ horizontalOverflow }) => horizontalOverflow),
    conflict: conflict.map(({ horizontalOverflow }) => horizontalOverflow),
    response: [response.status(), problem.code],
    matching: items.filter(({ name }) => name === '自由').map(({ builtinCode, disabledAt }) =>
      [builtinCode, disabledAt && new Date(disabledAt).toISOString()]),
  }, null, 2) + '\n').toMatchSnapshot('schedule-restore-visual-data.json');
});

test('三项作息设置部分保存后，只重试失败的复习默认间隔', async ({ page, service }, info) => {
  await openWorkspace(page, service);
  await arrangeBoard(page, service, { practiceEvening: true });
  await page.getByRole('button', { name: '编辑周模板' }).click();
  const editor = page.getByRole('dialog', { name: '编辑周模板' });
  await editor.getByRole('button', { name: '星期二', exact: true }).click();
  await editor.getByLabel('时段 1 具体名称').fill('新周模板');
  await editor.getByText('同时编辑规划偏好', { exact: true }).click();
  await editor.getByLabel('默认专注时长（分钟）').fill('45');
  await editor.getByLabel('默认休息时长（分钟）').fill('10');
  await editor.getByLabel('第 2 轮（天）').fill('4');
  await editor.getByRole('button', { name: '预览生效' }).click();
  await editor.getByRole('region', { name: '保存生效预览' }).waitFor();

  const paths = ['/api/schedule/week-template', '/api/schedule/settings', '/api/repetition/settings'];
  const writes: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (paths.includes(path) && ['PATCH', 'PUT'].includes(request.method())) writes.push(path);
  });
  await page.route('**/api/repetition/settings', async (route) => {
    await route.continue({ postData: JSON.stringify({ ...route.request().postDataJSON(), round2Days: 0 }) });
  }, { times: 1 });
  await editor.getByRole('button', { name: '确认保存' }).click();
  const results = page.getByRole('region', { name: '设置保存结果' });
  await results.getByText('保存失败，修改保留为未保存', { exact: true }).waitFor();
  const firstWrites = writes.splice(0).sort();
  const retained = page.getByLabel('第 2 轮（天）');
  const partial = {
    rows: await results.locator('li').allTextContents(),
    retained: await retained.inputValue(),
    invalid: await retained.getAttribute('aria-invalid'),
    template: await page.getByRole('table', { name: '已保存的周模板时段' }).getByRole('row').allTextContents(),
  };
  await page.getByText('开头 04:00–07:30 的睡眠承接星期日 23:00–07:30；跨日时段按业务日 04:00 切分归属。', { exact: true }).waitFor();
  const compared = await compareVariant(page, info, '保存部分成功', { top: 176, bottom: 342 });
  const overflow = compared.map(({ viewport, horizontalOverflow }) => [viewport.width, horizontalOverflow]);
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    const withinTolerance = compared.map(({ viewport, differingPixels, changedRegionPixels }) => ({
      width: viewport.width,
      content: differingPixels <= 7_000,
      resultPanel: (changedRegionPixels ?? Infinity) <= 7_000,
    }));
    expect.soft(JSON.stringify(withinTolerance, null, 2) + '\n').toMatchSnapshot('schedule-partial-repetition-visual.json');
  }
  const [retried] = await Promise.all([
    page.waitForResponse(response => response.request().method() === 'PATCH' && response.url().endsWith('/api/repetition/settings')),
    results.getByRole('button', { name: '重试未保存的修改' }).click(),
  ]);
  await results.waitFor({ state: 'hidden' });
  expect(JSON.stringify({ firstWrites, partial, overflow, retryWrites: writes, retryStatus: retried.status() }, null, 2) + '\n')
    .toMatchSnapshot('schedule-partial-repetition-save.json');
});
