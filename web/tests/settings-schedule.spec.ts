import { expect } from '@playwright/test';
import { goalTestSession } from './goal-detail-fixture';
import { test } from './isolated-server';
import type { ScheduleTemplateSlotVO } from '../src/features/schedule/types/schedule';

test('周矩阵保存按分界拆分的基础模板，并支持星期覆盖的移除与撤销', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service, '2026-11-19', '04:00');
  await page.goto(service.url + '/schedule');
  const base = page.getByRole('group', { name: '基础模板', exact: true });
  const cell = (from: string) => base.getByRole('button', { name: new RegExp(`基础模板 ${from} –`) });
  const popover = page.getByRole('dialog', { name: '编辑作息格子' });
  const bar = page.getByRole('region', { name: '保存作息' });
  await cell('14:00').click();
  await popover.getByRole('button', { name: '学习', exact: true }).click();
  const nameFields = await popover.getByRole('textbox', { name: '名称', exact: true }).count();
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
  const fields = (slot: ScheduleTemplateSlotVO) => [slot.startTime, slot.endTime, slot.activityTag.name];
  await page.evaluate(() => window.scrollTo(0, 600));
  const stickyTop = await page.locator('.schedule-matrix-header').evaluate(header => header.getBoundingClientRect().top);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(JSON.stringify({
    nameFields, split, removed, override, base: saved.template.baseSlots.map(fields),
    overrides: saved.template.weekdayOverrides.map(({ weekday, slots }: { weekday: number; slots: Parameters<typeof fields>[0][] }) =>
      [weekday, slots.map(fields)]),
    stickyTop, overflow,
  }, null, 2) + '\n').toMatchSnapshot('schedule-template-save-moment.json');
});

test('拖选与 Shift 选中的格子可批量编辑，恢复整点采用小时开始的活动', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service, '2026-11-19', '04:00');
  await data('PUT', '/schedule/template', { baseSlots: [], weekdayOverrides: [] });
  await page.goto(service.url + '/schedule');
  const base = page.getByRole('group', { name: '基础模板', exact: true });
  const cell = (from: string) => base.getByRole('button', { name: new RegExp(`基础模板 ${from} –`) });
  const popover = page.getByRole('dialog', { name: '编辑作息格子' });
  await cell('12:00').scrollIntoViewIfNeeded();
  const first = (await cell('10:00').boundingBox())!;
  const last = (await cell('12:00').boundingBox())!;
  await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2);
  await page.mouse.down();
  await page.mouse.move(last.x + last.width / 2, last.y + last.height / 2, { steps: 8 });
  await page.mouse.up();
  const dragSelection = await popover.getByText('已选 3 格', { exact: true }).textContent();
  await popover.getByRole('button', { name: '工作', exact: true }).click();
  await popover.getByRole('button', { name: '应用到 3 格' }).click();
  await cell('11:00').click();
  await cell('12:00').click({ modifiers: ['Shift'] });
  const shiftSelection = await popover.getByText('已选 2 格', { exact: true }).textContent();
  await popover.getByRole('button', { name: '学习', exact: true }).click();
  await popover.getByRole('button', { name: '应用到 2 格' }).click();
  await cell('11:00').click();
  await popover.getByLabel('开始时间').fill('10:45');
  await popover.getByLabel('结束时间').fill('12:15');
  await popover.getByRole('button', { name: '完成' }).click();
  const selectedHours = await base.getByRole('button', { name: /基础模板 (10:00|10:45|12:15) –/ }).evaluateAll(buttons =>
    buttons.map(button => button.getAttribute('aria-label')));
  await page.getByRole('button', { name: '恢复整点网格' }).click();
  await page.getByRole('dialog', { name: '恢复整点网格？' }).getByRole('button', { name: '恢复', exact: true }).click();
  const restored = await base.getByRole('button', { name: /基础模板 (10:00|11:00|12:00) –/ }).evaluateAll(buttons =>
    buttons.map(button => button.getAttribute('aria-label')));
  expect(JSON.stringify({ dragSelection, shiftSelection, selectedHours, restored }, null, 2) + '\n')
    .toMatchSnapshot('schedule-grid-multiselect.json');
});
