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

test('时间输入用键盘修改当前段，与滚轮同步并保存格子分布', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service, '2026-11-19', '04:00');
  await data('PUT', '/schedule/template', { baseSlots: [], weekdayOverrides: [] });
  await page.goto(service.url + '/schedule');
  const base = page.getByRole('group', { name: '基础模板', exact: true });
  await base.getByRole('button', { name: '基础模板 11:00 – 12:00 未安排' }).click();
  const editor = page.getByRole('dialog', { name: '编辑作息格子' });
  await editor.getByRole('button', { name: '工作', exact: true }).click();
  const start = editor.getByRole('textbox', { name: '开始时间' });
  await start.fill('29:00');
  await editor.getByRole('button', { name: '完成' }).click();
  const validation = await editor.getByRole('alert').textContent();
  const wheel = page.getByRole('dialog', { name: '开始时间滚轮' });
  await start.click({ position: { x: 13, y: 15 } });
  await start.pressSequentially('10');
  await start.press('ArrowRight');
  await start.pressSequentially('45');
  await start.press('ArrowUp');
  const selected = async (name: string) => wheel.getByRole('listbox', { name, exact: true })
    .getByRole('option', { selected: true }).textContent();
  const afterArrow = [await start.inputValue(), await selected('小时'), await selected('分钟')];
  await start.press('ArrowLeft');
  await start.press('ArrowUp');
  const afterChangingSegment = await start.inputValue();
  await start.press('ArrowDown');
  await start.press('Enter');
  const afterEnter = { wheelVisible: await wheel.isVisible(), editorVisible: await editor.isVisible() };
  await start.click();
  await wheel.waitFor();
  await start.press('Escape');
  const afterEscape = { wheelVisible: await wheel.isVisible(), editorVisible: await editor.isVisible() };
  const end = await editor.getByRole('textbox', { name: '结束时间' }).inputValue();
  await editor.getByRole('button', { name: '完成' }).click();
  const cells = await base.getByRole('button', { name: /基础模板 (10:00|10:46|12:00) –/ })
    .evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label')));
  await page.getByRole('button', { name: '保存作息', exact: true }).click();
  await page.getByText('已保存', { exact: true }).waitFor();
  const { template } = await data('GET', '/schedule');
  const slots = template.baseSlots.map((slot: { startTime: string; endTime: string }) => [slot.startTime, slot.endTime]);
  expect(JSON.stringify({ afterArrow, afterChangingSegment, afterEnter, afterEscape, validation, end, cells, slots }, null, 2) + '\n')
    .toMatchSnapshot('schedule-time-wheel-keyboard.json');
});

test('拆分时间可滚动、点击和拖动到分钟档，收起滚轮后保存两格', async ({ page, service }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { data } = await goalTestSession(page, service, '2026-11-19', '04:00');
  const work = (await data('GET', '/activity-tags')).items.find((tag: { builtinCode: string }) => tag.builtinCode === 'WORK');
  await data('PUT', '/schedule/template', { baseSlots: [
    { startTime: '11:00', endTime: '12:00', activityTagId: work.activityTagId, fixedOccupied: false },
  ], weekdayOverrides: [] });
  await page.goto(service.url + '/schedule');
  const base = page.getByRole('group', { name: '基础模板', exact: true });
  await base.getByRole('button', { name: '基础模板 11:00 – 12:00 工作' }).click();
  const editor = page.getByRole('dialog', { name: '编辑作息格子' });
  await editor.getByRole('button', { name: '拆分', exact: true }).click();
  const split = editor.getByRole('textbox', { name: '拆分时间' });
  await split.click();
  const wheel = page.getByRole('dialog', { name: '拆分时间滚轮' });
  const minutes = wheel.getByRole('listbox', { name: '分钟', exact: true });
  const waitForInputChange = (previous: string) => page.waitForFunction(value => {
    const input = document.querySelector<HTMLInputElement>('input[aria-label="拆分时间"]');
    return input && input.value !== value;
  }, previous, { timeout: 4000 });
  const initial = await split.inputValue();
  await minutes.hover();
  await page.mouse.wheel(0, 56);
  await waitForInputChange(initial);
  const afterScroll = await split.inputValue();
  await minutes.getByRole('option', { name: '33', exact: true }).click();
  const afterClick = await split.inputValue();
  const box = (await minutes.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 56, { steps: 8 });
  await page.mouse.up();
  await waitForInputChange(afterClick);
  const afterDrag = await split.inputValue();
  const selected = await minutes.getByRole('option', { selected: true }).textContent();
  await editor.getByText('活动标签', { exact: true }).click();
  const afterOutsideClick = { wheelVisible: await wheel.isVisible(), editorVisible: await editor.isVisible() };
  await editor.getByRole('button', { name: '拆分', exact: true }).click();
  const cells = await base.getByRole('button', { name: /^基础模板 11:/ })
    .evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label')));
  await page.getByRole('button', { name: '保存作息', exact: true }).click();
  await page.getByText('已保存', { exact: true }).waitFor();
  const { template } = await data('GET', '/schedule');
  const slots = template.baseSlots.map((slot: { startTime: string; endTime: string }) => [slot.startTime, slot.endTime]);
  expect(JSON.stringify({ initial, afterScroll, afterClick, afterDrag, selected, afterOutsideClick, cells, slots }, null, 2) + '\n')
    .toMatchSnapshot('schedule-time-wheel-split.json');
});
