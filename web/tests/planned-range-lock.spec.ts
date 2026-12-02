import { expect, type Page } from '@playwright/test';
import type { DayPlanVO } from '../src/features/dayplan/types/dayplan';
import { goalTestSession } from './goal-detail-fixture';
import { openDayExecution } from './day-plan-interactions';
import { test } from './isolated-server';

test.use({ initialClock: '2026-11-18T04:00:00Z' });


async function publishPlan(page: Page, service: Parameters<typeof goalTestSession>[1]) {
  const date = '2026-11-19';
  const path = '/days/' + date;
  const url = service.url + '/day/' + date;
  const { data, request, mcp, createTask } = await goalTestSession(page, service);
  const work = (await data('GET', '/activity-tags')).items.find((item: { builtinCode: string }) => item.builtinCode === 'WORK');
  const title = '核对计划与实际投入';
  const taskId = await createTask({ name: title, activityTagId: work.activityTagId });
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '09:00', endTime: '14:00', activityTagId: work.activityTagId, fixedOccupied: false }],
    weekdayOverrides: [],
  });
  const range = (start: string, end: string) => ({ start: { local: date + 'T' + start }, end: { local: date + 'T' + end } });
  const draft = await data('PUT', path + '/draft', {
    draftId: null, baseDraftVersion: null, aiSummary: null, unscheduledTasks: [],
    items: [{ kind: 'TASK', taskId, activityTagId: work.activityTagId, aiReason: null, timeRange: range('09:00', '10:00') }],
  }, mcp);
  await data('POST', '/drafts/' + draft.draftId + '/publish', { baseDraftVersion: draft.draftVersion });
  const read = async () => ((await data('GET', path)) as DayPlanVO).items[0];
  const item = await read();
  const resource = '/plan-items/' + item.planItemId;
  await service.setClock(date + 'T04:00:00Z');

  return { date, url, resource, title, item, range, read, data, request };
}

test('首次开始锁定计划时段，过期表单不能改排，实际执行时段仍可修正', async ({ page, service }) => {
  const { date, url, resource, title, item, read, data } = await publishPlan(page, service);
  await data('PATCH', resource + '/execution', { baseVersion: item.execution.version, note: '开始前的备注' });
  await page.goto(url);
  const card = page.locator('article[data-plan-item]').filter({ hasText: title });
  const edit = page.getByRole('button', { name: '修改计划时段', exact: true });
  const form = page.getByRole('dialog', { name: '修改计划时段', exact: true });
  const fillRange = async (start: string, end: string) => {
    await form.getByLabel('开始时刻', { exact: true }).fill(date + 'T' + start);
    await form.getByLabel('结束时刻', { exact: true }).fill(date + 'T' + end);
  };
  const save = form.getByRole('button', { name: '保存', exact: true });
  await card.getByRole('button', { name: title, exact: true }).click();
  await edit.click();
  await fillRange('09:15', '10:15');
  await save.click();
  await form.waitFor({ state: 'hidden' });
  const before = await read();
  await edit.click();
  await fillRange('09:30', '10:30');

  const other = await page.context().newPage();
  await other.goto(url);
  const otherCard = other.locator('article[data-plan-item]').filter({ hasText: title });
  await otherCard.getByRole('button', { name: '开始计时', exact: true }).click();
  await otherCard.getByRole('button', { name: '暂停计时', exact: true }).waitFor();
  const pending = page.waitForResponse(response => response.url().endsWith('/api' + resource)
    && response.request().method() === 'PATCH');
  await save.click();
  const rejected = await pending;
  const rejection = { status: rejected.status(), code: (await rejected.json()).code };
  await page.reload();
  await card.getByRole('button', { name: title, exact: true }).click();
  const canEditRunning = await edit.isVisible();
  await service.setClock(date + 'T04:12:00Z');
  await card.getByRole('button', { name: '暂停计时', exact: true }).click();
  await card.getByRole('button', { name: /^(开始|继续)计时$/ }).waitFor();
  const canEditStopped = await edit.isVisible();
  await openDayExecution(page);
  await page.getByLabel('执行时段操作', { exact: true }).click();
  await page.getByRole('button', { name: '修改时段', exact: true }).click();
  const correction = page.getByRole('dialog', { name: '修改执行时段', exact: true });
  await correction.getByLabel('开始时刻', { exact: true }).fill(date + 'T12:02');
  await correction.getByLabel('结束时刻', { exact: true }).fill(date + 'T12:10');
  await correction.getByRole('button', { name: '保存', exact: true }).click();
  await correction.waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: '执行状态', exact: true }).click();
  const ending = page.waitForResponse(response => response.url().endsWith(resource + '/execution/status'));
  await page.getByRole('menuitemradio', { name: '未完成', exact: true }).click();
  await ending;
  await page.reload();
  await card.getByRole('button', { name: title, exact: true }).click();
  const latest = await read();
  const times = ({ startAt, endAt }: DayPlanVO['items'][number]['timeRange']) => [startAt, endAt];
  const segment = latest.execution.segments[0];
  expect(JSON.stringify({
    before: { timeRange: times(before.timeRange), note: before.execution.note?.text },
    rejection, canEditRunning, canEditStopped, canEditEnded: await edit.isVisible(),
    latest: { timeRange: times(latest.timeRange), status: latest.execution.status,
      segment: [segment.startedAt, segment.endedAt], actualSeconds: latest.execution.actualSeconds },
  }, null, 2) + '\n').toMatchSnapshot('planned-range-lock.json');
});


test.describe('已有执行记录', () => {
  test.use({ initialJar: process.env.PLANLOOM_TEST_PRE_RANGE_LOCK_JAR });

  test('原计划时段保持锁定，永久删除最后一段实际记录后仍不可改排', async ({ page, service }) => {
    const { date, url, resource, title, item, range, read, data, request } = await publishPlan(page, service);
    await service.setClock(date + 'T04:12:00Z');
    const segment = await data('POST', resource + '/execution-segments', {
      baseVersion: item.execution.version, timeRange: range('12:02', '12:10'),
    });
    const segmentPath = '/execution-segments/' + segment.segmentId;
    const voided = await data('POST', segmentPath + '/void', { baseVersion: segment.version });

    await service.restartInitialized();
    await page.goto(url);
    await page.getByRole('button', { name: title, exact: true }).click();
    const edit = page.getByRole('button', { name: '修改计划时段', exact: true });
    const canEditAfterRestart = await edit.isVisible();
    const denied = await request('PATCH', resource, {
      basePlanVersion: item.planVersion, timeRange: range('09:30', '10:30'),
    });

    await data('DELETE', segmentPath + '?baseVersion=' + voided.version);
    await page.reload();
    await page.getByRole('button', { name: title, exact: true }).click();
    const latest = await read();
    const deniedAfterDelete = await request('PATCH', resource, {
      basePlanVersion: latest.planVersion, timeRange: range('09:30', '10:30'),
    });
    expect(JSON.stringify({
      canEditAfterRestart,
      denied: [denied.status, denied.body.code],
      remainingSegments: latest.execution.segments.length,
      canEditAfterDelete: await edit.isVisible(),
      deniedAfterDelete: [deniedAfterDelete.status, deniedAfterDelete.body.code],
      originalRange: [latest.timeRange.startAt, latest.timeRange.endAt],
    }, null, 2) + '\n').toMatchSnapshot('existing-planned-range-lock.json');
  });
});
