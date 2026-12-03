import { expect } from '@playwright/test';
import { seedReviewBoards } from './day-review-fixture';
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
