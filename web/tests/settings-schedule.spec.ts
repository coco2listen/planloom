import { expect } from '@playwright/test';
import { goalTestSession } from './goal-detail-fixture';
import { test } from './isolated-server';

test('周矩阵保存按分界拆分的基础模板，并支持星期覆盖的移除与撤销', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service, '2026-11-19', '04:00');
  await page.goto(service.url + '/schedule');
  const base = page.getByRole('group', { name: '基础模板', exact: true });
  const cell = (from: string) => base.getByRole('button', { name: new RegExp(`基础模板 ${from} –`) });
  const popover = page.getByRole('dialog', { name: '编辑作息格子' });
  const bar = page.getByRole('region', { name: '保存作息' });
  await cell('14:00').click();
  await popover.getByRole('button', { name: '学习', exact: true }).click();
  await popover.getByRole('textbox', { name: '名称' }).fill('系统设计');
  await popover.getByRole('button', { name: '完成' }).click();
  await cell('14:00').click();
  await popover.getByRole('button', { name: '拆分', exact: true }).click();
  await popover.getByRole('button', { name: '拆分', exact: true }).click();
  const split = await base.getByRole('button', { name: /基础模板 14:[03]0 –/ }).evaluateAll(nodes =>
    nodes.map(node => node.getAttribute('aria-label')));
  const wednesday = page.getByRole('group', { name: '星期三' });
  await wednesday.hover();
  await wednesday.getByRole('button', { name: '周三单独设置' }).click();
  const menuTrigger = page.getByRole('button', { name: '周三已单独设置' });
  await menuTrigger.click();
  await page.getByRole('button', { name: '移除单独设置，改回沿用基础' }).click();
  const undo = page.getByRole('button', { name: '周三撤销' });
  await undo.waitFor();
  const removed = await undo.textContent();
  await undo.click();
  await menuTrigger.waitFor();
  const override = await wednesday.getByRole('button', { name: '星期三 14:00 – 14:30 学习' }).getAttribute('aria-label');
  await bar.getByRole('button', { name: '保存作息', exact: true }).click();
  await page.getByText('已保存', { exact: true }).waitFor();
  const saved = await data('GET', '/schedule');
  const fields = (slot: { startTime: string; endTime: string; activityName: string }) =>
    [slot.startTime, slot.endTime, slot.activityName];
  await page.evaluate(() => window.scrollTo(0, 600));
  const stickyTop = await page.locator('.schedule-matrix-header').evaluate(header => header.getBoundingClientRect().top);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(JSON.stringify({
    split, removed, override, base: saved.template.baseSlots.map(fields),
    overrides: saved.template.weekdayOverrides.map(({ weekday, slots }: { weekday: number; slots: Parameters<typeof fields>[0][] }) =>
      [weekday, slots.map(fields)]),
    stickyTop, overflow,
  }, null, 2) + '\n').toMatchSnapshot('schedule-template-save-moment.json');
});
