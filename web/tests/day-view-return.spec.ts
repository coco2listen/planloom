import { expect } from '@playwright/test';
import type { DraftVO, ReplaceDraftDTO } from '../src/features/dayplan/types/dayplan';
import { seedReviewBoards } from './day-review-fixture';
import { goalTestSession } from './goal-detail-fixture';
import { prepareWorkspace, test } from './isolated-server';

test.use({ initialClock: '2026-11-16T14:25:00Z' });

test('从任务返回日计划时恢复该项、滚动位置及触发链接的键盘焦点', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  seedReviewBoards((await service.readWorkspace()).database.path);
  const path = '/day/2026-11-16';
  const task = '算法练习：二叉树遍历';
  const samples = [];
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
    await page.goto(service.url + path);
    const planItem = page.getByRole('button', { name: task, exact: true });
    await planItem.evaluate(element => element.scrollIntoView({ block: 'start' }));
    await planItem.click();
    const trigger = page.getByRole('link', { name: task, exact: true });
    await trigger.focus();
    await page.waitForFunction(() => scrollY > 0);
    const initialScroll = await page.evaluate(() => scrollY);
    await trigger.press('Enter');
    await page.waitForURL('**/tasks/*');
    const toDay = page.getByRole('navigation', { name: '当前位置' }).getByRole('link', { name: '日计划 · 11月16日', exact: true });
    await toDay.waitFor();
    if (width === 1440) await toDay.press('Enter');
    else await page.evaluate(() => history.back());
    await page.waitForURL(service.url + path);
    await trigger.waitFor();
    const state = await trigger.evaluate(async (node, scroll) => {
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      const selected = document.querySelector('.day-item[data-selected="true"] .day-item-title');
      return {
        focus: node === document.activeElement,
        selected: selected?.textContent,
        scrolled: scroll > 0,
        restoredScroll: Math.abs(scroll - scrollY) <= 1,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    }, initialScroll);
    samples.push({ width, ...state });
  }
  expect(JSON.stringify(samples) + '\n').toMatchSnapshot('day-view-task-return.json');
});

test('窄屏草稿同时展开长理由、差异和修订历史时没有根水平溢出', async ({ page, service }) => {
  const { data, mcp, createTask } = await goalTestSession(page, service);
  const study = (await data('GET', '/activity-tags')).items.find((tag: { builtinCode: string }) => tag.builtinCode === 'STUDY');
  const task = 'PlanloomDraftTask'.repeat(9);
  const taskId = await createTask({ name: task, activityTagId: study.activityTagId });
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '08:00', endTime: '18:00', activityTagId: study.activityTagId, fixedOccupied: false }],
    weekdayOverrides: [],
  });
  const date = '2026-11-17';
  const path = '/days/' + date + '/draft';
  const reason = 'ChangedAllocationReason'.repeat(14);
  const summary = 'LongDraftSummaryWithoutWordBreaks'.repeat(13);
  const input: ReplaceDraftDTO = {
    draftId: null, baseDraftVersion: null, aiSummary: '初始安排', unscheduledTasks: [],
    items: [{ kind: 'TASK', taskId, activityTagId: study.activityTagId, aiReason: '初始逐项理由', timeRange: {
      start: { local: date + 'T09:00' }, end: { local: date + 'T09:30' },
    } }],
  };
  const initial: DraftVO = await data('PUT', path, input, mcp);
  await data('PUT', path, { ...input, draftId: initial.draftId, baseDraftVersion: initial.draftVersion,
    aiSummary: summary, items: [{ ...input.items[0], planItemId: initial.items[0].planItemId, aiReason: reason }],
  }, mcp);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(service.url + '/day/' + date + '/draft');
  const reasons = page.getByRole('button', { name: '逐项安排理由', exact: true });
  await reasons.press('Enter');
  await page.getByRole('checkbox', { name: '显示差异', exact: true }).check();
  await page.getByText('草稿修订历史', { exact: true }).press('Enter');
  const second = page.getByText(/^第 2 版 ·/);
  await second.waitFor();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(JSON.stringify({ overflow, title: await page.getByRole('button', { name: task, exact: true }).isVisible(),
    reason: await page.getByText(reason, { exact: true }).isVisible(), summary: await page.getByText(summary, { exact: true }).isVisible(),
    diff: await page.getByText(/与 AI 更新前相比/).isVisible(), history: await second.isVisible(),
  }) + '\n').toMatchSnapshot('day-draft-long-narrow.json');
});
