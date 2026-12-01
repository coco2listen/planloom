import { goalTestSession } from './goal-detail-fixture';
import { expect, type Page, type Request } from '@playwright/test';
import { openDayExecution } from './day-plan-interactions';
import type { DayPlanVO } from '../src/features/dayplan/types/dayplan';
import type { UnplannedActivityVO } from '../src/features/execution/types/execution';
import type { Problem } from '../src/types/api';
import { prepareWorkspace, test } from './isolated-server'

const date = '2026-11-19';

function write(page: Page, method: string, pattern: RegExp) {
  return page.waitForResponse((response) => response.request().method() === method
    && pattern.test(new URL(response.url()).pathname));
}

function dialog(page: Page, name: string) {
  return page.getByRole('dialog', { name, exact: true });
}

async function readActivity(page: Page, name: string) {
  const response = await page.request.get(new URL('/api/days/' + date, page.url()).toString(), {
    headers: { 'Sec-Fetch-Site': 'same-origin' },
  });
  if (!response.ok()) throw new Error('日计划读取失败，HTTP ' + response.status());
  const data: DayPlanVO = (await response.json()).data;
  const activity = data.unplannedActivities.find((entry) => entry.name === name);
  if (!activity) throw new Error('日计划缺少活动 ' + name);
  return activity;
}

function project(activity: UnplannedActivityVO) {
  return {
    name: activity.name,
    actualSeconds: activity.actualSeconds,
    voided: activity.voided,
    note: activity.note ?? null,
    segments: activity.segments.map((segment) => ({
      start: new Date(segment.startedAt).toISOString(),
      end: segment.endedAt ? new Date(segment.endedAt).toISOString() : null,
      voidSource: segment.voidSource,
    })),
  };
}

async function growPlanList(page: Page, activityTagId: string) {
  await page.evaluate(async ({ businessDate, tag }) => {
    const cookie = document.cookie.split('; ').find((entry) => entry.startsWith('XSRF-TOKEN='));
    if (!cookie) throw new Error('当前会话缺少请求防护凭据');
    for (let index = 1; index <= 18; index++) {
      const response = await fetch('/api/days/' + businessDate + '/unplanned-activities', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': crypto.randomUUID(),
          'X-XSRF-TOKEN': decodeURIComponent(cookie.slice(11)),
        },
        body: JSON.stringify({ name: '附加活动 ' + index, activityTagId: tag }),
      });
      if (!response.ok) throw new Error('创建布局用活动失败，HTTP ' + response.status);
    }
  }, { businessDate: date, tag: activityTagId });
  await page.reload();
  await page.getByRole('button', { name: '附加活动 18', exact: true }).waitFor();
  await page.getByRole('button', { name: '临时会议', exact: true }).click();
}

async function sampleLayouts(page: Page, activityTagId: string) {
  await growPlanList(page, activityTagId);
  const sizes = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }];
  const body = page.locator('.day-plan-detail-body');
  async function detailLayout(size: typeof sizes[number]) {
    await page.setViewportSize(size);
    await page.evaluate(() => window.scrollTo(0, 360));
    return body.evaluate(async element => {
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      const frame = element.getBoundingClientRect();
      const scrollable = [...element.querySelectorAll('.day-compact-body, textarea')];
      return { width: innerWidth, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        insideViewport: frame.top >= 0 && frame.bottom <= innerHeight,
        internalScroll: scrollable.some(region => region.scrollHeight > region.clientHeight) };
    });
  }

  const short = [];
  for (const size of sizes) short.push(await detailLayout(size));
  const note = page.getByRole('textbox', { name: '备注', exact: true });
  await note.fill(Array.from({ length: 54 }, (_, index) => '会议事项 ' + (index + 1)).join('\n'));
  const save = page.getByRole('button', { name: '保存备注', exact: true });
  await save.click();
  await save.waitFor({ state: 'hidden' });

  const long = [];
  for (const size of sizes) long.push(await detailLayout(size));
  return { short, long };
}

test('自动建库后记录计划外活动，处理运行中冲突并恢复作废事实', async ({ page, service }) => {
  const before = await service.health();
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')

  const create = () => page.getByRole('button', { name: '记录计划外活动', exact: true }).click();
  const submitActivity = () => dialog(page, '记录计划外活动').getByRole('button', { name: '保存', exact: true }).click();
  const fillActivity = async (name: string) => {
    const form = dialog(page, '记录计划外活动');
    await form.getByLabel('活动名称', { exact: true }).fill(name);
    await form.getByRole('combobox', { name: /^活动标签/ }).selectOption({ label: '用餐' });
    return form;
  };
  const createdPath = /\/unplanned-activities$/;
  await create();
  const initialForm = await fillActivity('   ');
  let createRequests = 0;
  const countCreate = (request: Request) => {
    if (request.method() === 'POST' && createdPath.test(new URL(request.url()).pathname)) createRequests++;
  };
  page.on('request', countCreate);
  await submitActivity();
  await initialForm.getByRole('alert').getByText('请检查输入格式与长度。', { exact: true }).waitFor();
  const invalidInput = {
    sentRequests: createRequests,
    markedInvalid: await initialForm.getByLabel('活动名称', { exact: true }).getAttribute('aria-invalid'),
  };
  await initialForm.getByLabel('活动名称', { exact: true }).fill('临时工作');
  const first = write(page, 'POST', createdPath);
  await initialForm.locator('form').evaluate((form: HTMLFormElement) => {
    form.requestSubmit();
    form.requestSubmit();
  });
  const firstResponse = await first;
  await initialForm.waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: '临时工作', exact: true }).waitFor();
  page.off('request', countCreate);
  const focusReturned = await page.getByRole('button', { name: '记录计划外活动', exact: true })
    .evaluate((button) => button === document.activeElement);
  const initialActivity = await readActivity(page, '临时工作');

  await service.setClock('2026-11-19T04:00:45Z');
  const start = write(page, 'POST', /\/unplanned-activities\/\d+\/timer$/);
  await page.getByRole('button', { name: '开始计时', exact: true }).click();
  const startResponse = await start;
  await page.getByRole('button', { name: '现在停止', exact: true }).waitFor();
  await service.setClock('2026-11-19T04:30:00Z');

  await create();
  const original = await fillActivity('临时会议');
  await original.getByLabel('开始时刻', { exact: true }).fill(date + 'T12:02');
  await original.getByLabel('结束时刻', { exact: true }).fill(date + 'T12:12');
  await original.getByLabel('备注（选填）', { exact: true }).fill('核对会议事项');
  const running = write(page, 'POST', createdPath);
  await submitActivity();
  const runningResponse = await running;
  const runningProblem: Problem = await runningResponse.json();
  await original.getByRole('button', { name: '修正结束时刻', exact: true }).click();

  const stop = write(page, 'POST', /\/execution-segments\/\d+\/stop$/);
  const correction = dialog(page, '修正结束时刻');
  await correction.getByLabel('结束时刻', { exact: true }).fill(date + 'T12:05');
  await correction.getByRole('button', { name: '保存', exact: true }).click();
  const stopResponse = await stop;
  const stoppedActivity = await readActivity(page, '临时工作');
  await correction.waitFor({ state: 'hidden' });
  const preserved = {
    name: await original.getByLabel('活动名称', { exact: true }).inputValue(),
    start: await original.getByLabel('开始时刻', { exact: true }).inputValue(),
    end: await original.getByLabel('结束时刻', { exact: true }).inputValue(),
  };
  const ended = write(page, 'POST', createdPath);
  await submitActivity();
  const endedResponse = await ended;
  const endedProblem: Problem = await endedResponse.json();
  await original.getByRole('alert').getByText('未保存：执行时段重叠。', { exact: true }).waitFor();

  await original.getByLabel('开始时刻', { exact: true }).fill(date + 'T12:05');
  const adjacent = write(page, 'POST', createdPath);
  await submitActivity();
  const adjacentResponse = await adjacent;
  await original.waitFor({ state: 'hidden' });

  await page.getByRole('button', { name: '临时工作', exact: true }).click();
  await openDayExecution(page);
  await page.getByLabel('执行时段操作', { exact: true }).click();
  await page.getByRole('button', { name: '修改时段', exact: true }).click();
  const edit = dialog(page, '修改执行时段');
  await edit.getByLabel('结束时刻', { exact: true }).fill(date + 'T12:04');
  const updatedSegment = write(page, 'PATCH', /\/execution-segments\/\d+$/);
  await edit.getByRole('button', { name: '保存', exact: true }).click();
  const updatedResponse = await updatedSegment;
  await edit.waitFor({ state: 'hidden' });
  const editedActivity = await readActivity(page, '临时工作');

  await page.getByRole('button', { name: '临时会议', exact: true }).click();
  const adjacentActivity = await readActivity(page, '临时会议');

  await openDayExecution(page);
  await page.getByRole('button', { name: '作废活动', exact: true }).click();
  const voidActivity = write(page, 'POST', /\/unplanned-activities\/\d+\/void$/);
  await dialog(page, '作废计划外活动').getByRole('button', { name: '确认作废', exact: true }).click();
  const voidResponse = await voidActivity;
  await page.getByText('随活动作废', { exact: true }).waitFor();
  const voidedActivity = await readActivity(page, '临时会议');

  await page.getByRole('button', { name: '撤销活动作废', exact: true }).click();
  const restoreActivity = write(page, 'POST', /\/unplanned-activities\/\d+\/restore$/);
  await dialog(page, '撤销活动作废').getByRole('button', { name: '确认撤销作废', exact: true }).click();
  const restoreResponse = await restoreActivity;
  await dialog(page, '撤销活动作废').waitFor({ state: 'hidden' });
  const restoredActivity = await readActivity(page, '临时会议');

  await page.getByLabel('备注操作', { exact: true }).click();
  const voidNote = write(page, 'POST', /\/unplanned-activities\/\d+\/note\/void$/);
  await page.getByRole('button', { name: '作废备注', exact: true }).click();
  const voidNoteResponse = await voidNote;
  await page.getByRole('region', { name: '备注', exact: true }).getByText('已作废', { exact: true }).waitFor();
  const voidedNote = (await readActivity(page, '临时会议')).note;
  const restoreNote = write(page, 'POST', /\/unplanned-activities\/\d+\/note\/restore$/);
  await page.getByRole('button', { name: '撤销备注作废', exact: true }).click();
  const restoreNoteResponse = await restoreNote;
  await page.getByRole('button', { name: '作废备注', exact: true }).waitFor();
  const after = await service.health();

  const projection = {
    process: { initialized: after.initialized, samePid: before.pid === after.pid && after.pid === service.pid },
    initial: { status: firstResponse.status(), invalidInput, createRequests, focusReturned, activity: project(initialActivity) },
    timer: { start: startResponse.status(), stop: stopResponse.status(), activity: project(stoppedActivity) },
    secondsPreserved: {
      status: updatedResponse.status(),
      startInput: updatedResponse.request().postDataJSON().timeRange.start,
      activity: project(editedActivity),
    },
    conflicts: {
      running: { status: runningResponse.status(), code: runningProblem.code, states: runningProblem.segmentConflicts?.map((entry) => entry.state) },
      preserved,
      ended: { status: endedResponse.status(), code: endedProblem.code, states: endedProblem.segmentConflicts?.map((entry) => entry.state) },
    },
    adjacent: { status: adjacentResponse.status(), activity: project(adjacentActivity) },
    voided: { status: voidResponse.status(), activity: project(voidedActivity) },
    restored: {
      status: restoreResponse.status(),
      sameIdentity: restoredActivity.unplannedActivityId === adjacentActivity.unplannedActivityId,
      activity: project(restoredActivity),
    },
    notes: {
      voidStatus: voidNoteResponse.status(),
      voided: voidedNote,
      restoreStatus: restoreNoteResponse.status(),
      restored: (await readActivity(page, '临时会议')).note,
    },
    layout: await sampleLayouts(page, adjacentActivity.activityTag.activityTagId),
  };
  expect(JSON.stringify(projection, null, 2) + '\n').toMatchSnapshot('unplanned-activity.json');
});

test.describe('触屏备注菜单', () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });

  test('计划外活动备注操作默认可见并可以触摸打开', async ({ browser, page, service }) => {
    const { data } = await goalTestSession(page, service);
    const { items } = await data('GET', '/activity-tags');
    await data('POST', '/days/' + date + '/unplanned-activities', {
      name: '触屏备注活动', activityTagId: items.find((item: { name: string }) => item.name === '用餐').activityTagId,
      note: '触屏操作',
    });
    async function open(target: Page, input: 'tap' | 'click') {
      await target.goto(service.url + '/day/' + date);
      await target.getByRole('button', { name: '触屏备注活动', exact: true })[input]();
      await target.getByRole('button', { name: '更多操作', exact: true })[input]();
      await target.getByRole('menuitem', { name: '查看执行记录', exact: true })[input]();
      await target.getByRole('region', { name: '执行记录', exact: true }).waitFor();
      return target.getByLabel('备注操作', { exact: true });
    }
    for (const width of [390, 768]) {
      await page.setViewportSize({ width, height: 844 });
      const action = await open(page, 'tap');
      const initial = await action.evaluate(node => ({
        hoverFine: matchMedia('(hover: hover) and (pointer: fine)').matches,
        opacity: getComputedStyle(node.parentElement!).opacity,
      }));
      await action.tap();
      const menu = await page.getByRole('button', { name: '作废备注', exact: true }).isVisible();
      expect(JSON.stringify({ initial, menu }, null, 2) + '\n').toMatchSnapshot('unplanned-note-touch-actions.json');
    }

    const cursor = await browser.newPage({ hasTouch: false, isMobile: false });
    try {
      const observations = [];
      for (const width of [1366, 1440]) {
        await cursor.setViewportSize({ width, height: 900 });
        const action = await open(cursor, 'click');
        const opacity = () => action.evaluate(node => getComputedStyle(node.parentElement!).opacity);
        await cursor.mouse.move(0, 0);
        const idle = await opacity();
        await cursor.locator('.day-note').filter({ has: action }).hover({ position: { x: 4, y: 4 } });
        const hovered = await opacity();
        await cursor.mouse.move(0, 0);
        await action.focus();
        const focused = await opacity();
        await cursor.keyboard.press('Enter');
        const menu = await cursor.getByRole('button', { name: '作废备注', exact: true }).isVisible();
        observations.push({ width, hoverFine: await cursor.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches),
          idle, hovered, focused, menu });
      }
      expect(JSON.stringify(observations, null, 2) + '\n').toMatchSnapshot('unplanned-note-fine-pointer-actions.json');
    } finally {
      await cursor.close();
    }
  });
});
