import { expect, type Page, type Request } from '@playwright/test';
import type { DayPlanVO } from '../src/features/dayplan/types/dayplan';
import type { UnplannedActivityVO } from '../src/features/execution/types/execution';
import type { Problem } from '../src/types/api';
import { test } from './isolated-server';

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

async function layoutAt(page: Page, y: number) {
  const { target, current } = await page.evaluate((scrollTop) => ({
    target: Math.min(scrollTop, document.documentElement.scrollHeight - innerHeight),
    current: window.scrollY,
  }), y);
  if (target !== current) {
    await page.mouse.move(720, 20);
    await page.mouse.wheel(0, target - current);
    await page.waitForFunction((position) => Math.abs(window.scrollY - position) < 1, target);
  }
  return page.evaluate(async () => {
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const region = document.querySelector('.day-grid')!;
    const read = (selector: string) => {
      const element = region.querySelector(selector)!;
      const bounds = element.getBoundingClientRect();
      return {
        x: Math.round(bounds.left),
        width: Math.round(bounds.width),
        top: Math.round(bounds.top),
        bottom: Math.round(bounds.bottom),
        height: Math.round(bounds.height),
        overflow: element.scrollHeight - element.clientHeight,
      };
    };
    const root = document.documentElement;
    return {
      left: read('.day-timeline'),
      right: read('.day-sidebar'),
      gridTop: Math.round(region.getBoundingClientRect().top),
      screenHeight: innerHeight,
      overflow: root.scrollWidth - root.clientWidth,
    };
  });
}

async function growPlanList(page: Page, activityTagId: string) {
  await page.evaluate(async ({ businessDate, tag }) => {
    const cookie = document.cookie.split('; ').find((entry) => entry.startsWith('XSRF-TOKEN='));
    if (!cookie) throw new Error('当前会话缺少请求防护凭据');
    for (let index = 1; index <= 42; index++) {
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
  await page.getByRole('button', { name: '附加活动 42', exact: true }).waitFor();
  await page.getByRole('button', { name: '临时会议', exact: true }).click();
}

async function sampleLayouts(page: Page, activityTagId: string) {
  await growPlanList(page, activityTagId);
  const sizes = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }];
  const short = [];
  for (const size of sizes) {
    await page.setViewportSize(size);
    const initial = await layoutAt(page, 0);
    const down = await layoutAt(page, 360);
    short.push({
      width: size.width,
      overflow: down.overflow,
      initialAlignment: [initial.left.top - initial.gridTop, initial.right.top - initial.gridTop],
      stickyTops: [down.left.top, down.right.top],
      internalScroll: [down.left.overflow, down.right.overflow],
      horizontalMotion: [down.left.x - initial.left.x, down.right.x - initial.right.x],
    });
  }

  await page.getByRole('button', { name: '编辑备注', exact: true }).click();
  const note = dialog(page, '编辑执行备注');
  await note.getByLabel('备注', { exact: true }).fill(Array.from({ length: 54 }, (_, index) => '会议事项 ' + (index + 1)).join('\n'));
  await note.getByRole('button', { name: '保存', exact: true }).click();
  await note.waitFor({ state: 'hidden' });

  const long = [];
  for (const size of sizes) {
    await page.setViewportSize(size);
    const initial = await layoutAt(page, 0);
    const bottomSample = initial.right.bottom - size.height + 160;
    for (let y = 100; y < bottomSample; y += 100) await layoutAt(page, y);
    const down = await layoutAt(page, bottomSample);
    const turn = await layoutAt(page, bottomSample - 40);
    const reversed = await layoutAt(page, bottomSample - 20);
    const up = await layoutAt(page, initial.gridTop + 30);
    long.push({
      width: size.width,
      overflow: down.overflow,
      exceedsViewport: down.right.height > down.screenHeight - 32,
      stickyBottomGap: down.screenHeight - down.right.bottom,
      reverseUpShift: turn.right.top - down.right.top,
      reverseDownShift: reversed.right.top - turn.right.top,
      returnUpTop: up.right.top,
      internalScroll: down.right.overflow,
      horizontalMotion: down.right.x - initial.right.x,
    });
  }
  return { short, long };
}

test('初始化后记录计划外活动，处理运行中冲突并恢复作废事实', async ({ page, service }) => {
  const before = await service.health();
  await page.goto(service.url + '/setup');
  await page.getByLabel('名称', { exact: true }).fill('计划外活动联验');
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai');
  await page.getByRole('combobox', { name: /^日界/ }).selectOption('04:00');
  await page.getByLabel('位置', { exact: true }).fill(service.workspace);
  await page.getByLabel('位置', { exact: true }).blur();
  await page.getByRole('button', { name: '确认创建', exact: true }).click();
  await page.waitForURL(new RegExp('/day/' + date + '$'));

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
  await correction.getByRole('button', { name: '停止计时', exact: true }).click();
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
