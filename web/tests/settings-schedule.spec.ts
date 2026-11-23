import { expect } from '@playwright/test';
import { goalTestSession } from './goal-detail-fixture';
import { test } from './isolated-server';
import type { ActivityTagVO, ScheduleTemplateSlotVO, ScheduleTemplateVO } from '../src/features/schedule/types/schedule';

test('继承列直接编辑并保存整天的星期覆盖，支持表头移除与撤销', async ({ page, service }) => {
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
  const earlier = wednesday.getByRole('button', { name: /星期三 14:00 – 14:30/ });
  await earlier.click();
  const opened = await popover.getByText('14:00 – 14:30', { exact: true }).textContent();
  await popover.getByRole('button', { name: '工作', exact: true }).click();
  await popover.getByRole('checkbox', { name: '固定占用' }).check();
  await popover.getByRole('button', { name: '完成' }).click();
  const menuTrigger = page.getByRole('button', { name: '周三已单独设置' });
  await menuTrigger.click();
  await page.getByRole('button', { name: '移除单独设置，改回沿用基础' }).click();
  const undo = page.getByRole('button', { name: '周三撤销' });
  await undo.waitFor();
  const removed = { action: await undo.textContent(), cell: await earlier.getAttribute('aria-label') };
  await undo.click();
  await menuTrigger.waitFor();
  const restored = await earlier.getAttribute('aria-label');
  const save = bar.getByRole('button', { name: '保存作息', exact: true });
  const savedStatus = page.getByText('已保存', { exact: true });
  await save.click();
  await savedStatus.waitFor();
  await cell('14:30').click();
  await popover.getByRole('button', { name: '复习', exact: true }).click();
  await popover.getByRole('button', { name: '完成' }).click();
  await save.click();
  await savedStatus.waitFor();
  await page.reload();
  const fields = (slot: ScheduleTemplateSlotVO) => [slot.startTime, slot.endTime, slot.activityTag.name, slot.fixedOccupied];
  await savedStatus.waitFor();
  const saved: ScheduleTemplateVO = (await data('GET', '/schedule')).template;
  const readBackCells = await page.getByRole('button', { name: /星期[三四] 14:30 – 15:00/ }).evaluateAll(buttons =>
    buttons.map(button => button.getAttribute('aria-label')));
  await page.evaluate(() => window.scrollTo(0, 600));
  const stickyTop = await page.locator('.schedule-matrix-header').evaluate(header => header.getBoundingClientRect().top);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(JSON.stringify({
    nameFields, split, opened, removed, restored, readBackCells, base: saved.baseSlots.map(fields),
    overrides: saved.weekdayOverrides.map(({ weekday, slots }) => [weekday, slots.map(fields)]),
    stickyTop, overflow,
  }, null, 2) + '\n').toMatchSnapshot('schedule-template-save-moment.json');
});

test('放弃自动创建的星期覆盖，重新编辑已移除的列时用基础模板创建覆盖', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service, '2026-11-19', '04:00');
  const tags: ActivityTagVO[] = (await data('GET', '/activity-tags')).items;
  const slot = (builtinCode: string) => ({ startTime: '14:00', endTime: '15:00',
    activityTagId: tags.find(tag => tag.builtinCode === builtinCode)!.activityTagId, fixedOccupied: false });
  await data('PUT', '/schedule/template', {
    baseSlots: [slot('STUDY')], weekdayOverrides: [{ weekday: 3, slots: [slot('WORK')] }],
  });
  await page.goto(service.url + '/schedule');
  const bar = page.getByRole('region', { name: '保存作息' });
  const editor = page.getByRole('dialog', { name: '编辑作息格子' });
  const thursday = page.getByRole('button', { name: '周四已单独设置' });
  await page.getByRole('button', { name: '星期四 14:00 – 15:00 学习' }).click();
  await editor.getByRole('button', { name: '关闭格子编辑' }).click();
  const draft = { header: await thursday.textContent(), status: await bar.getByText('1 处未保存').textContent() };
  await bar.getByRole('button', { name: '放弃', exact: true }).click();
  const discarded = { header: await thursday.isVisible(), saveBar: await bar.isVisible() };

  const wednesday = page.getByRole('button', { name: '周三已单独设置' });
  await wednesday.click();
  await page.getByRole('button', { name: '移除单独设置，改回沿用基础' }).click();
  const undo = page.getByRole('button', { name: '周三撤销' });
  await undo.waitFor();
  await page.getByRole('button', { name: '星期三 14:00 – 15:00 学习' }).click();
  const reentry = {
    activeLabel: await editor.getByRole('button', { pressed: true }).allTextContents(),
    header: await wednesday.isVisible(),
    undo: await undo.isVisible(),
  };
  await editor.getByRole('button', { name: '复习', exact: true }).click();
  await editor.getByRole('button', { name: '完成' }).click();
  await bar.getByRole('button', { name: '保存作息', exact: true }).click();
  await page.getByText('已保存', { exact: true }).waitFor();
  const latest: ScheduleTemplateVO = (await data('GET', '/schedule')).template;
  const overrides = latest.weekdayOverrides.map(({ weekday, slots }) => [weekday, slots.map(slot => slot.activityTag.name)]);
  expect(JSON.stringify({ draft, discarded, reentry, overrides }, null, 2) + '\n')
    .toMatchSnapshot('schedule-inherited-draft.json');
});

test('继承列支持直接拖选和 Shift 多选，恢复整点采用小时开始的活动', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service, '2026-11-19', '04:00');
  await data('PUT', '/schedule/template', { baseSlots: [], weekdayOverrides: [] });
  await page.goto(service.url + '/schedule');
  const monday = page.getByRole('group', { name: '星期一', exact: true });
  const cell = (from: string) => monday.getByRole('button', { name: new RegExp(`星期一 ${from} –`) });
  const popover = page.getByRole('dialog', { name: '编辑作息格子' });
  await cell('12:00').scrollIntoViewIfNeeded();
  const first = (await cell('10:00').boundingBox())!;
  const last = (await cell('12:00').boundingBox())!;
  await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2);
  await page.mouse.down();
  await page.mouse.move(last.x + last.width / 2, last.y + last.height / 2, { steps: 8 });
  await page.mouse.up();
  const dragSelection = await popover.getByText('已选 3 格', { exact: true }).textContent();
  const dragOverride = await page.getByRole('button', { name: '周一已单独设置' }).textContent();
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
  const selectedHours = await monday.getByRole('button', { name: /星期一 (10:00|10:45|12:15) –/ }).evaluateAll(buttons =>
    buttons.map(button => button.getAttribute('aria-label')));
  await page.getByRole('button', { name: '恢复整点网格' }).click();
  await page.getByRole('dialog', { name: '恢复整点网格？' }).getByRole('button', { name: '恢复', exact: true }).click();
  const restored = await monday.getByRole('button', { name: /星期一 (10:00|11:00|12:00) –/ }).evaluateAll(buttons =>
    buttons.map(button => button.getAttribute('aria-label')));
  const tuesday = page.getByRole('group', { name: '星期二', exact: true });
  await tuesday.getByRole('button', { name: /^星期二 11:00 –/ }).click({ modifiers: ['Shift'] });
  const shiftEntry = await popover.getByText('11:00 – 12:00', { exact: true }).textContent();
  const shiftOverride = await page.getByRole('button', { name: '周二已单独设置' }).textContent();
  expect(JSON.stringify({
    dragSelection, dragOverride, shiftSelection, shiftEntry, shiftOverride, selectedHours, restored,
  }, null, 2) + '\n').toMatchSnapshot('schedule-grid-multiselect.json');
});
