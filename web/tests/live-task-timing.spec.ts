import { expect, type Page } from '@playwright/test';
import { goalTestSession } from './goal-detail-fixture';
import { test } from './isolated-server';

test.use({ initialClock: '2026-11-18T04:00:00Z' });

const title = '解答前三道题';

async function preparePlans(page: Page, service: Parameters<typeof goalTestSession>[1], dates: string[], boundary = '04:00') {
  const { data, mcp, createTask } = await goalTestSession(page, service, '2026-11-19', boundary);
  const work = (await data('GET', '/activity-tags')).items.find((item: { builtinCode: string }) => item.builtinCode === 'WORK');
  const taskId = await createTask({ name: title, estimatedMinutes: 15, activityTagId: work.activityTagId });
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '09:00', endTime: '11:00', activityTagId: work.activityTagId, fixedOccupied: false }],
    weekdayOverrides: [],
  });
  for (const date of dates) {
    await service.setClock(new Date(Date.parse(date + 'T04:00:00Z') - 86_400_000).toISOString());
    const draft = await data('PUT', '/days/' + date + '/draft', {
      draftId: null, baseDraftVersion: null, aiSummary: null, unscheduledTasks: [],
      items: [{
        kind: 'TASK', taskId, activityTagId: work.activityTagId, aiReason: null,
        timeRange: { start: { local: date + 'T09:00' }, end: { local: date + 'T09:15' } },
      }],
    }, mcp);
    await data('POST', '/drafts/' + draft.draftId + '/publish', { baseDraftVersion: draft.draftVersion });
  }
  return data;
}

test('计划时段已过与实际耗时达到阈值分别展示，暂停后仍可持续读回', async ({ page, service }, info) => {
  const date = '2026-11-19';
  const day = '/days/' + date;
  const data = await preparePlans(page, service, [date]);
  const time = (clock: string) => service.setClock(date + 'T' + clock + 'Z');
  await time('01:05:00');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(service.url + '/day/' + date);
  const card = page.locator('article[data-plan-item]').filter({ hasText: title });
  const taskPage = await page.context().newPage();
  await taskPage.setViewportSize({ width: 390, height: 844 });
  await taskPage.goto(service.url + '/tasks');
  const row = taskPage.getByRole('row').filter({ hasText: title });
  await row.waitFor();
  const actual = () => card.locator('.day-live-reading').innerText();
  const taskTime = () => row.locator('.comparison-time [data-series="actual"][aria-label]').getAttribute('aria-label');
  const taskBadges = () => row.locator('.comparison-live-badges').innerText();

  await card.getByRole('button', { name: '开始计时', exact: true }).click();
  await card.getByRole('button', { name: '暂停计时', exact: true }).waitFor();
  await time('01:10:00');
  await card.getByText('已用 5 分钟', { exact: true }).waitFor();
  expect(await actual()).toMatchSnapshot('live-timing-first-running.txt');
  await card.getByRole('button', { name: '暂停计时', exact: true }).click();
  await card.getByRole('button', { name: '继续计时', exact: true }).waitFor();
  await time('01:15:00');
  await card.getByText('计划时段已过', { exact: true }).waitFor();
  await row.getByText('计时已暂停', { exact: true }).waitFor();
  expect(JSON.stringify({ plan: await actual(), taskDuration: await taskTime(), taskBadges: await taskBadges() }, null, 2))
    .toMatchSnapshot('live-timing-paused.txt');
  await page.reload();
  await card.getByRole('button', { name: '继续计时', exact: true }).click();
  await card.getByRole('button', { name: '暂停计时', exact: true }).waitFor();
  await time('01:25:00');
  await card.getByText('本项时长已用完', { exact: true }).waitFor();
  await row.getByText('任务预计时长已用完', { exact: true }).waitFor();
  expect(JSON.stringify({ plan: await actual(), taskDuration: await taskTime(), taskBadges: await taskBadges() }, null, 2))
    .toMatchSnapshot('live-timing-exact.txt');
  await page.keyboard.press('Escape');
  await page.mouse.move(0, 0);
  await card.locator('button:focus').evaluateAll(buttons => buttons.forEach(button => (button as HTMLButtonElement).blur()));
  await expect(card).toHaveScreenshot('live-timing-390-day.png', { animations: 'disabled' });
  await expect(row).toHaveScreenshot('live-timing-390-task.png', { animations: 'disabled' });
  await card.screenshot({ path: info.outputPath('live-timing-390-day.png') });
  await row.screenshot({ path: info.outputPath('live-timing-390-task.png') });
  const overflow = (view: typeof page) => view.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const narrowOverflow = [await overflow(page), await overflow(taskPage)];
  await page.setViewportSize({ width: 1440, height: 900 });
  await taskPage.setViewportSize({ width: 1440, height: 900 });
  await expect(card).toHaveScreenshot('live-timing-1440-day.png', { animations: 'disabled' });
  await expect(row).toHaveScreenshot('live-timing-1440-task.png', { animations: 'disabled' });
  await card.screenshot({ path: info.outputPath('live-timing-1440-day.png') });
  await row.screenshot({ path: info.outputPath('live-timing-1440-task.png') });
  expect(JSON.stringify([narrowOverflow, [await overflow(page), await overflow(taskPage)]]))
    .toMatchSnapshot('live-timing-overflow.txt');

  await card.getByRole('button', { name: '结束本次', exact: true }).click();
  const result = page.getByRole('dialog', { name: '记录本次结果' });
  await result.getByRole('radio', { name: '本次未完成' }).check();
  await result.getByRole('button', { name: '确认', exact: true }).click();
  await card.getByText('本次未完成', { exact: true }).waitFor();
  await page.reload();
  await taskPage.reload();
  await card.getByText('本项时长已用完', { exact: true }).waitFor();
  await row.getByText('任务预计时长已用完', { exact: true }).waitFor();
  expect(JSON.stringify({ plan: await actual(), taskDuration: await taskTime(), taskBadges: await taskBadges() }, null, 2))
    .toMatchSnapshot('live-timing-stopped.txt');

  const { items: [{ execution }] } = await data('GET', day);
  for (const segment of execution.segments) {
    await data('POST', '/execution-segments/' + segment.segmentId + '/void', { baseVersion: segment.version });
  }
  await page.reload();
  await taskPage.reload();
  await card.getByText('未记录耗时', { exact: true }).waitFor();
  await row.getByText('未记录', { exact: true }).waitFor();
  expect(JSON.stringify({ plan: await actual(), taskDuration: await taskTime(), marks: await row.locator('.comparison-live-badges').count() }, null, 2))
    .toMatchSnapshot('live-timing-voided.txt');
});

test('跨业务日运行仍归属原计划项，历史暂停不会出现在次日新计划项或任务列表', async ({ page, service }) => {
  const yesterday = '2026-11-19';
  const today = '2026-11-20';
  await preparePlans(page, service, [yesterday, today], '00:00');
  await service.setClock(yesterday + 'T15:55:00Z');
  await page.goto(service.url + '/day/' + yesterday);
  const card = page.locator('article[data-plan-item]').filter({ hasText: title });
  const start = card.getByRole('button', { name: '开始计时', exact: true });
  const pause = card.getByRole('button', { name: '暂停计时', exact: true });
  await start.click();
  await pause.waitFor();

  await service.setClock(yesterday + 'T16:10:00Z');
  await card.getByText('已用 15 分钟', { exact: true }).waitFor();
  const crossing = await card.locator('.day-live-reading').innerText();
  await pause.click();
  await card.getByText('已暂停', { exact: true }).waitFor();
  await page.reload();
  await card.getByText('已暂停', { exact: true }).waitFor();
  const historical = await card.locator('.day-live-reading').innerText();

  await page.goto(service.url + '/day/' + today);
  await card.getByText('未开始', { exact: true }).waitFor();
  const newPlan = await card.locator('.day-live-reading').innerText();
  await page.goto(service.url + '/tasks?status=TODO');
  const row = page.getByRole('row').filter({ hasText: title });
  const taskDuration = () => row.locator('.comparison-time [data-series="actual"][aria-label]').getAttribute('aria-label');
  const taskBadges = () => row.locator('.comparison-live-badges').innerText();
  await row.getByText('任务预计时长已用完', { exact: true }).waitFor();
  const task = {
    duration: await taskDuration(),
    badges: await taskBadges(),
    completion: await row.locator('.comparison-task-name button').getAttribute('aria-label'),
  };

  await page.goto(service.url + '/day/' + today);
  await start.click();
  await pause.waitFor();
  await service.setClock(yesterday + 'T16:15:00Z');
  await card.getByText('已用 5 分钟', { exact: true }).waitFor();
  const newPlanRunning = await card.locator('.day-live-reading').innerText();
  await page.goto(service.url + '/tasks?status=TODO');
  await row.getByRole('img', { name: '已用 20 分钟', exact: true }).waitFor();
  const taskRunning = { duration: await taskDuration(), badges: await taskBadges() };
  expect(JSON.stringify({ crossing, historical, newPlan, task, newPlanRunning, taskRunning }, null, 2))
    .toMatchSnapshot('live-timing-cross-business-day.txt');
});

test('结束已暂停的关联活动后，任务保留投入并清除计时状态', async ({ page, service }) => {
  const { data, createTask } = await goalTestSession(page, service);
  const date = '2026-11-18';
  const name = '补做这道题';
  const work = (await data('GET', '/activity-tags')).items.find((item: { builtinCode: string }) => item.builtinCode === 'WORK');
  const taskId = await createTask({ name: title, estimatedMinutes: 15, activityTagId: work.activityTagId });
  await data('POST', '/days/' + date + '/unplanned-activities', { name, activityTagId: work.activityTagId, taskId });
  await page.goto(service.url + '/day/' + date);
  const activity = page.locator('article.day-activity').filter({ hasText: name });
  await activity.getByRole('button', { name: '开始计时', exact: true }).click();
  const pause = activity.getByRole('button', { name: '暂停计时', exact: true });
  await pause.waitFor();
  await service.setClock(date + 'T04:04:00Z');

  const taskPage = await page.context().newPage();
  await taskPage.goto(service.url + '/tasks');
  const row = taskPage.getByRole('row').filter({ hasText: title });
  const duration = row.getByRole('img', { name: '已用 4 分钟', exact: true });
  const badges = row.locator('.comparison-live-badges');
  await duration.waitFor();
  const running = await badges.innerText();
  await pause.click();
  await row.getByText('计时已暂停', { exact: true }).waitFor();
  const paused = await badges.innerText();

  await service.setClock(date + 'T04:07:00Z');
  await activity.getByRole('button', { name: '结束本次', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '记录本次结果' });
  await dialog.getByRole('radio', { name: '本次未完成' }).check();
  await dialog.getByRole('button', { name: '确认', exact: true }).click();
  await activity.getByText('本次未完成', { exact: true }).waitFor();
  await badges.waitFor({ state: 'detached' });
  expect(JSON.stringify({
    running, paused, endedTimerBadges: await badges.count(),
    endedDuration: await duration.getAttribute('aria-label'),
  }, null, 2)).toMatchSnapshot('live-timing-linked-activity.txt');
});
