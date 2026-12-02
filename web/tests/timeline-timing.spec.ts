import { expect } from '@playwright/test';
import { goalTestSession } from './goal-detail-fixture';
import { test } from './isolated-server';

test.use({ initialClock: '2026-11-18T04:00:00Z' });

test('时间轴暂停后刷新可继续，并在同一时刻交接计时', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service);
  const date = '2026-11-19';
  const day = '/days/' + date;
  const setTime = (time: string) => service.setClock(date + 'T' + time + ':00Z');
  await setTime('04:00');
  const work = (await data('GET', '/activity-tags')).items.find((item: { builtinCode: string }) => item.builtinCode === 'WORK');
  for (const name of ['整理笔记', '核对资料', '补录活动']) {
    await data('POST', day + '/unplanned-activities', {
      name, activityTagId: work.activityTagId,
      ...(name === '补录活动' ? { timeRange: { start: { local: date + 'T11:00' }, end: { local: date + 'T11:30' } } } : {}),
    });
  }
  await page.goto(service.url + '/day/' + date);
  const row = (name: string) => page.getByRole('button', { name, exact: true }).locator('xpath=ancestor::article[1]');
  const timer = (name: string, action: string) => row(name).getByRole('button', { name: action, exact: true });
  const states = async () => {
    const response = await data('GET', day);
    return {
      running: response.runningTimer?.ownerName ?? null,
      rows: response.unplannedActivities.map((entry: {
        name: string; actualSeconds: number; segments: { startedAt: string; endedAt: string | null }[];
      }) => ({
        name: entry.name, seconds: entry.actualSeconds,
        segments: entry.segments.map(segment => [segment.startedAt, segment.endedAt]),
      })).sort((a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'zh')),
    };
  };
  await timer('整理笔记', '开始计时').click();
  const pause = timer('整理笔记', '暂停计时');
  await pause.waitFor();
  await pause.focus();
  const tip = page.getByRole('tooltip', { name: '暂停计时' });
  await tip.waitFor();
  const pausedControl = await pause.evaluate(node => [node === document.activeElement, node.textContent, node.querySelector('svg')?.classList.contains('lucide-pause')]);
  await page.reload();
  await pause.waitFor();
  await page.getByRole('button', { name: '整理笔记', exact: true }).hover();
  await pause.hover();
  const hoverTip = await tip.textContent();
  await setTime('04:10');
  await pause.click();
  await timer('整理笔记', '继续计时').waitFor();
  await setTime('04:20');
  await page.reload();
  await timer('整理笔记', '继续计时').waitFor();
  await timer('补录活动', '开始计时').waitFor();
  const paused = await states();
  await timer('整理笔记', '继续计时').click();
  await pause.waitFor();
  await setTime('04:25');
  const switchDialog = page.getByRole('dialog', { name: '暂停并开始' });
  await timer('核对资料', '开始计时').click();
  await switchDialog.getByRole('button', { name: '取消', exact: true }).click();
  const cancelled = await states();
  await timer('核对资料', '开始计时').click();
  await switchDialog.getByRole('button', { name: '暂停并开始', exact: true }).click();
  await timer('核对资料', '暂停计时').waitFor();
  await page.reload();
  await timer('核对资料', '暂停计时').waitFor();
  await timer('整理笔记', '继续计时').waitFor();
  expect(JSON.stringify({ pausedControl, hoverTip, paused, cancelled, switched: await states() }, null, 2) + '\n')
    .toMatchSnapshot('timeline-timing.json');
});

test('普通任务、复习、生活计划项和作息卡共用时间轴暂停入口', async ({ page, service }, info) => {
  await service.setClock('2026-11-18T04:00:00Z');
  const { data, mcp, createTask, preview } = await goalTestSession(page, service);
  const date = '2026-11-19';
  const day = '/days/' + date;
  const tags = (await data('GET', '/activity-tags')).items as { builtinCode: string; activityTagId: string; version: number }[];
  const study = tags.find(tag => tag.builtinCode === 'STUDY')!.activityTagId;
  const mealTag = tags.find(tag => tag.builtinCode === 'MEAL')!;
  const meal = mealTag.activityTagId;
  await data('PATCH', '/activity-tags/' + meal, { baseVersion: mealTag.version, includeInPlan: true });
  const taskId = await createTask({ name: '整理错题', activityTagId: study });
  const reviewTaskId = await createTask({ name: '巩固集合运算', activityTagId: study, needsReview: true, completionCriteria: '正确写出交集' });
  const completePath = '/tasks/' + reviewTaskId;
  const { previewBasis } = await preview(completePath, 0);
  const { reviewSequenceId } = await data('POST', completePath + '/complete', { baseVersion: 0, previewBasis });
  const range = (start: string, end: string) => ({ start: { local: date + 'T' + start }, end: { local: date + 'T' + end } });
  await data('PUT', '/schedule/template', {
    baseSlots: [
      { startTime: '09:00', endTime: '11:00', activityTagId: study, fixedOccupied: false },
      { startTime: '11:00', endTime: '11:30', activityTagId: meal, fixedOccupied: false },
      { startTime: '12:00', endTime: '12:30', activityTagId: meal, fixedOccupied: true },
    ],
    weekdayOverrides: [],
  });
  const draft = await data('PUT', day + '/draft', {
    draftId: null, baseDraftVersion: null, aiSummary: null, unscheduledTasks: [],
    items: [
      { kind: 'TASK', taskId, activityTagId: study, aiReason: null, timeRange: range('09:00', '09:30') },
      { kind: 'REVIEW', taskId: reviewTaskId, review: { reviewSequenceId, round: 1 }, activityTagId: study, aiReason: null, timeRange: range('10:00', '10:30') },
      { kind: 'LIFE', activityTagId: meal, aiReason: null, timeRange: range('11:00', '11:30') },
    ],
  }, mcp);
  await data('POST', '/drafts/' + draft.draftId + '/publish', { baseDraftVersion: draft.draftVersion });
  await service.setClock(date + 'T04:00:00Z');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date(date + 'T04:00:10Z'));
  await page.goto(service.url + '/day/' + date);

  const cards = [
    { kind: '普通任务', selector: 'article[data-kind="TASK"]' },
    { kind: '复习', selector: 'article[data-kind="REVIEW"]' },
    { kind: '生活计划项', selector: 'article[data-kind="LIFE"]' },
    { kind: '作息卡', selector: 'article.day-schedule-card', range: '12:00–12:30' },
  ];
  const controls = [];
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  for (const [index, card] of cards.entries()) {
    const candidates = page.locator(card.selector);
    const row = card.range ? candidates.filter({ hasText: card.range }) : candidates;
    const start = row.getByRole('button', { name: /^开始计时/ });
    await start.waitFor();
    const startLabel = await start.getAttribute('aria-label');
    const startIcon = await start.locator('svg.lucide-play').count();
    await start.click();
    const pause = row.getByRole('button', { name: /^暂停计时/ });
    await pause.waitFor();
    const pauseLabel = await pause.getAttribute('aria-label');
    const pauseIcon = await pause.locator('svg.lucide-pause').count();
    const runningOverflow = await overflow();
    if (index === 0) {
      await page.keyboard.press('Escape');
      await page.mouse.move(0, 0);
      await expect(row).toHaveScreenshot('timeline-timing-running-390.png', { animations: 'disabled' });
      await row.screenshot({ path: info.outputPath('timeline-timing-running-390.png'), animations: 'disabled' });
    }
    await service.setClock(date + 'T04:0' + (index + 1) + ':00Z');
    await pause.click();
    const resume = row.getByRole('button', { name: /^继续计时/ });
    await resume.waitFor();
    await page.reload();
    await resume.waitFor();
    controls.push({
      kind: card.kind, startLabel, startIcon, pauseLabel, pauseIcon, runningOverflow,
      resumeLabel: await resume.getAttribute('aria-label'),
      resumeIcon: await resume.locator('svg.lucide-play').count(),
    });
  }
  const plan = await data('GET', day);
  const pausedOverflow = await overflow();
  const tasks = (await data('GET', '/tasks')).items as { taskId: string; status: string; started: boolean }[];
  const task = tasks.find(entry => entry.taskId === taskId);
  expect(JSON.stringify({ controls, overflow: pausedOverflow, task: { status: task?.status, started: task?.started }, plan: plan.items.map((item: {
    kind: string; execution: { timerPaused: boolean; actualSeconds: number; status: string };
  }) => [item.kind, item.execution.timerPaused, item.execution.actualSeconds, item.execution.status]) }, null, 2) + '\n')
    .toMatchSnapshot('timeline-timing-owner-kinds.json');
});
