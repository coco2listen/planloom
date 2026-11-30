import { expect } from '@playwright/test';
import { goalTestSession } from './goal-detail-fixture';
import { test } from './isolated-server';
import type { ActivityTagVO, ScheduleTemplateSlotVO, ScheduleTemplateVO } from '../src/features/schedule/types/schedule';

test('继承列直接编辑并保存整天的星期覆盖，支持表头移除与撤销', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service, '2026-11-19', '04:00');
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(service.url + '/schedule');
  const base = page.getByRole('group', { name: '基础模板', exact: true });
  const cell = (from: string) => base.getByRole('button', { name: new RegExp(`基础模板 ${from} –`) });
  const popover = page.getByRole('dialog', { name: '编辑作息格子' });
  const bar = page.getByRole('region', { name: '保存作息' });
  await cell('14:00').click();
  await popover.getByRole('button', { name: '学习', exact: true }).click();
  const nameFields = await popover.getByRole('textbox', { name: '名称', exact: true }).count();
  await popover.getByRole('button', { name: '应用到草稿' }).click();
  await cell('14:00').click();
  await popover.getByRole('button', { name: '拆分', exact: true }).click();
  await popover.getByRole('button', { name: '确认拆分', exact: true }).click();
  const split = await base.getByRole('button', { name: /基础模板 14:[03]0 –/ }).evaluateAll(nodes =>
    nodes.map(node => node.getAttribute('aria-label')));
  const wednesday = page.getByRole('group', { name: '星期三' });
  const earlier = wednesday.getByRole('button', { name: /星期三 14:00 – 14:30/ });
  await earlier.click();
  const opened = {
    day: await popover.getByRole('heading', { name: '周三', exact: true }).textContent(),
    from: await popover.getByRole('textbox', { name: '开始时间' }).inputValue(),
    to: await popover.getByRole('textbox', { name: '结束时间' }).inputValue(),
  };
  await popover.getByRole('button', { name: '工作', exact: true }).click();
  await popover.getByRole('switch', { name: '固定占用' }).click();
  await popover.getByRole('button', { name: '应用到草稿' }).click();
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
  await popover.getByRole('button', { name: '应用到草稿' }).click();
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

test('查看继承格不产生草稿，单独设置可保留与基础模板相同的内容', async ({ page, service }) => {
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
  const inheritedThursday = page.getByRole('button', { name: '周四沿用基础' });
  const thursday = page.getByRole('button', { name: '周四已单独设置' });
  const inheritedCell = page.getByRole('button', { name: '星期四 14:00 – 15:00 学习' });
  const apply = editor.getByRole('button', { name: '应用到草稿', exact: true });
  const dirty = bar.getByText(/^\d+ 处未保存$/);
  const selectedTag = () => editor.getByRole('button', { pressed: true }).allTextContents();
  await inheritedCell.click();
  const opened = { activeLabel: await selectedTag(), inherited: await inheritedThursday.isVisible(),
    dirty: await dirty.allTextContents() };
  await editor.getByRole('button', { name: '关闭格子编辑' }).click();
  await editor.waitFor({ state: 'hidden' });
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));
  const afterClose = { inherited: await inheritedThursday.isVisible(), dirty: await dirty.allTextContents(),
    focusedOnCell: await inheritedCell.evaluate(button => document.activeElement === button) };
  await inheritedCell.click();
  await editor.getByRole('button', { name: '工作', exact: true }).click();
  await editor.getByRole('button', { name: '关闭格子编辑' }).click();
  await editor.waitFor({ state: 'hidden' });
  const discardedEdit = { inherited: await inheritedThursday.isVisible(), dirty: await dirty.allTextContents() };
  await inheritedCell.click();
  await apply.click();
  await editor.waitFor({ state: 'hidden' });
  const unchangedApply = { inherited: await inheritedThursday.isVisible(), dirty: await dirty.allTextContents() };

  await inheritedThursday.click();
  await page.getByRole('button', { name: '单独设置', exact: true }).click();
  const explicit = { detached: await thursday.isVisible(), dirty: await dirty.allTextContents(),
    sameCell: await inheritedCell.getAttribute('aria-label') };
  await thursday.click();
  await page.getByRole('button', { name: '移除单独设置，改回沿用基础' }).click();
  const undoThursday = page.getByRole('button', { name: '周四撤销' });
  await undoThursday.waitFor();
  const removed = { undo: await undoThursday.isVisible(), dirty: await dirty.allTextContents(),
    sameCell: await inheritedCell.getAttribute('aria-label') };
  await undoThursday.click();
  await thursday.waitFor();
  const restored = { detached: await thursday.isVisible(), dirty: await dirty.allTextContents() };

  const wednesday = page.getByRole('button', { name: '周三已单独设置' });
  await wednesday.click();
  await page.getByRole('button', { name: '移除单独设置，改回沿用基础' }).click();
  const undo = page.getByRole('button', { name: '周三撤销' });
  await undo.waitFor();
  await page.getByRole('button', { name: '星期三 14:00 – 15:00 学习' }).click();
  const reentry = {
    activeLabel: await selectedTag(),
    header: await wednesday.isVisible(),
    undo: await undo.isVisible(),
  };
  await editor.getByRole('button', { name: '复习', exact: true }).click();
  await editor.getByRole('button', { name: '应用到草稿' }).click();
  await bar.getByRole('button', { name: '保存作息', exact: true }).click();
  await page.getByText('已保存', { exact: true }).waitFor();
  const latest: ScheduleTemplateVO = (await data('GET', '/schedule')).template;
  const overrides = latest.weekdayOverrides.map(({ weekday, slots }) => [weekday, slots.map(slot => slot.activityTag.name)]);
  expect(JSON.stringify({ opened, afterClose, discardedEdit, unchangedApply, explicit, removed, restored, reentry, overrides }, null, 2) + '\n')
    .toMatchSnapshot('schedule-inherited-draft.json');
});

test('继承列支持直接拖选和 Shift 多选，恢复整点采用小时开始的活动', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service, '2026-11-19', '04:00');
  const tags: ActivityTagVO[] = (await data('GET', '/activity-tags')).items;
  const work = tags.find(tag => tag.builtinCode === 'WORK')!;
  const baseSlots = [['11:00', '12:00'], ['12:00', '13:00']].map(([startTime, endTime]) => ({
    startTime, endTime, activityTagId: work.activityTagId, fixedOccupied: false,
  }));
  await data('PUT', '/schedule/template', { baseSlots, weekdayOverrides: [] });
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
  const dragInherited = await page.getByRole('button', { name: '周一沿用基础' }).isVisible();
  const rangeControls = {
    footer: await popover.locator('.schedule-editor-actions').getByRole('button').allTextContents(),
    time: await popover.getByRole('group', { name: '时间', exact: true }).isVisible(),
    slotOperations: await popover.getByRole('group', { name: '时段操作', exact: true }).isVisible(),
    fixed: await popover.getByRole('switch', { name: '固定占用' }).isVisible(),
  };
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
  await popover.getByRole('button', { name: '应用到草稿' }).click();
  const selectedHours = await monday.getByRole('button', { name: /星期一 (10:00|10:45|12:15) –/ }).evaluateAll(buttons =>
    buttons.map(button => button.getAttribute('aria-label')));
  await page.getByRole('button', { name: '恢复整点网格' }).click();
  const restoreDialog = page.getByRole('dialog', { name: '恢复整点网格？' });
  await restoreDialog.getByRole('button', { name: '恢复', exact: true }).click();
  await restoreDialog.waitFor({ state: 'hidden' });
  const restored = await monday.getByRole('button', { name: /星期一 (10:00|11:00|12:00) –/ }).evaluateAll(buttons =>
    buttons.map(button => button.getAttribute('aria-label')));
  const tuesday = page.getByRole('group', { name: '星期二', exact: true });
  await tuesday.getByRole('button', { name: /^星期二 11:00 –/ }).click({ modifiers: ['Shift'] });
  const shiftEntry = {
    from: await popover.getByRole('textbox', { name: '开始时间' }).inputValue(),
    to: await popover.getByRole('textbox', { name: '结束时间' }).inputValue(),
  };
  const shiftInherited = await page.getByRole('button', { name: '周二沿用基础' }).isVisible();
  await tuesday.getByRole('button', { name: /^星期二 12:00 –/ }).click({ modifiers: ['Shift'] });
  await popover.getByRole('button', { name: '清空未安排', exact: true }).click();
  const cleared = await tuesday.getByRole('button', { name: /^星期二 (11:00|12:00) –/ }).evaluateAll(buttons =>
    buttons.map(button => button.getAttribute('aria-label')));
  await page.getByRole('button', { name: '保存作息', exact: true }).click();
  await page.getByText('已保存', { exact: true }).waitFor();
  const saved: ScheduleTemplateVO = (await data('GET', '/schedule')).template;
  const baseUnchanged = saved.baseSlots.map(({ startTime, endTime }) => [startTime, endTime]);
  const clearedOverride = saved.weekdayOverrides.find(({ weekday }) => weekday === 2)?.slots.length;
  expect(JSON.stringify({
    dragSelection, dragInherited, rangeControls, shiftSelection, shiftEntry, shiftInherited, selectedHours, restored,
    cleared, baseUnchanged, clearedOverride,
  }, null, 2) + '\n').toMatchSnapshot('schedule-grid-multiselect.json');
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
  await editor.getByRole('button', { name: '应用到草稿' }).click();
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
  await editor.getByRole('button', { name: '应用到草稿' }).click();
  const cells = await base.getByRole('button', { name: /基础模板 (10:00|10:46|12:00) –/ })
    .evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label')));
  await page.getByRole('button', { name: '保存作息', exact: true }).click();
  await page.getByText('已保存', { exact: true }).waitFor();
  const { template } = await data('GET', '/schedule');
  const slots = template.baseSlots.map((slot: { startTime: string; endTime: string }) => [slot.startTime, slot.endTime]);
  expect(JSON.stringify({ afterArrow, afterChangingSegment, afterEnter, afterEscape, validation, end, cells, slots }, null, 2) + '\n')
    .toMatchSnapshot('schedule-time-wheel-keyboard.json');
});

test('继承格拆分时间可滚动、点击和拖动到分钟档，保存后仅该星期保留两格', async ({ page, service }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { data } = await goalTestSession(page, service, '2026-11-19', '04:00');
  const work = (await data('GET', '/activity-tags')).items.find((tag: { builtinCode: string }) => tag.builtinCode === 'WORK');
  await data('PUT', '/schedule/template', { baseSlots: [
    { startTime: '11:00', endTime: '12:00', activityTagId: work.activityTagId, fixedOccupied: false },
  ], weekdayOverrides: [] });
  await page.goto(service.url + '/schedule');
  const friday = page.getByRole('group', { name: '星期五', exact: true });
  await friday.getByRole('button', { name: '星期五 11:00 – 12:00 工作' }).click();
  const editor = page.getByRole('dialog', { name: '编辑作息格子' });
  const splitButton = editor.getByRole('button', { name: '拆分', exact: true });
  await splitButton.click();
  const split = editor.getByRole('textbox', { name: '拆分时间' });
  const wheel = page.getByRole('dialog', { name: '拆分时间滚轮' });
  await wheel.waitFor();
  const focusBeforeCancel = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
  await editor.getByRole('button', { name: '取消', exact: true }).press('Enter');
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));
  const cancelled = { focus: await page.evaluate(() => document.activeElement?.textContent),
    splitVisible: await split.isVisible(), inherited: await page.getByRole('button', { name: '周五沿用基础' }).isVisible() };
  await splitButton.click();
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
  await editor.getByRole('button', { name: '确认拆分', exact: true }).click();
  const cells = await friday.getByRole('button', { name: /^星期五 11:/ })
    .evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label')));
  await page.getByRole('button', { name: '保存作息', exact: true }).click();
  await page.getByText('已保存', { exact: true }).waitFor();
  const { template } = await data('GET', '/schedule');
  const times = (slot: ScheduleTemplateSlotVO) => [slot.startTime, slot.endTime];
  const base = template.baseSlots.map(times);
  const override = template.weekdayOverrides.find(({ weekday }: { weekday: number }) => weekday === 5)?.slots.map(times);
  expect(JSON.stringify({ focusBeforeCancel, cancelled, initial, afterScroll, afterClick, afterDrag, selected, afterOutsideClick,
    cells, base, override }, null, 2) + '\n')
    .toMatchSnapshot('schedule-time-wheel-split.json');
});

test('拆分后向上合并，向下合并继承格，保存并刷新后保留一格', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service, '2026-11-19', '04:00');
  const tags: ActivityTagVO[] = (await data('GET', '/activity-tags')).items;
  const baseSlots = [
    { startTime: '10:00', endTime: '11:00', activityTagId: tags.find(tag => tag.builtinCode === 'WORK')!.activityTagId, fixedOccupied: true },
    { startTime: '11:00', endTime: '12:00', activityTagId: tags.find(tag => tag.builtinCode === 'STUDY')!.activityTagId, fixedOccupied: false },
  ];
  await data('PUT', '/schedule/template', { baseSlots, weekdayOverrides: [{ weekday: 3, slots: baseSlots }] });
  await page.goto(service.url + '/schedule');
  const wednesday = page.getByRole('group', { name: '星期三', exact: true });
  const cell = (from: string) => wednesday.getByRole('button', { name: new RegExp(`^星期三 ${from} –`) });
  const thursday = page.getByRole('group', { name: '星期四', exact: true });
  const inheritedCell = (from: string) => thursday.getByRole('button', { name: new RegExp(`^星期四 ${from} –`) });
  const editor = page.getByRole('dialog', { name: '编辑作息格子' });
  const mergeUp = editor.getByRole('button', { name: '向上合并', exact: true });
  const mergeDown = editor.getByRole('button', { name: '向下合并', exact: true });
  const saved = page.getByText('已保存', { exact: true });
  const saveBar = page.getByRole('region', { name: '保存作息' });
  const dirty = saveBar.getByText(/^\d+ 处未保存$/);

  await cell('10:00').click();
  await editor.getByRole('button', { name: '拆分', exact: true }).click();
  await editor.getByRole('button', { name: '确认拆分', exact: true }).click();
  await cell('10:30').click();
  await mergeUp.click();
  const mergedUp = await cell('10:00').getAttribute('aria-label');
  const afterUndoingSplit = await saved.textContent();

  await cell('10:00').click();
  await mergeDown.click();
  const mergedDown = await cell('10:00').getAttribute('aria-label');
  const afterMergingActivity = await dirty.textContent();
  await saveBar.getByRole('button', { name: '放弃', exact: true }).click();
  const afterDiscard = [await cell('10:00').getAttribute('aria-label'), await cell('11:00').getAttribute('aria-label')];

  await inheritedCell('10:00').click();
  await mergeDown.click();
  const unscheduled = await inheritedCell('12:00').getAttribute('aria-label');
  await inheritedCell('10:00').click();
  await mergeDown.click();
  const afterFillingGap = await dirty.textContent();

  await page.getByRole('button', { name: '保存作息', exact: true }).click();
  await saved.waitFor();
  const persisted: ScheduleTemplateVO = (await data('GET', '/schedule')).template;
  const summarize = (slot: ScheduleTemplateSlotVO) => [slot.startTime, slot.endTime, slot.activityTag.name, slot.fixedOccupied];
  await page.reload();
  await saved.waitFor();
  const reloaded = await thursday.getByRole('button', { name: /^星期四 (10:00|10:30|11:00|12:00) –/ })
    .evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label')));
  expect(JSON.stringify({ mergedUp, afterUndoingSplit, mergedDown, afterMergingActivity, afterDiscard, unscheduled, afterFillingGap,
    base: persisted.baseSlots.map(summarize),
    overrides: persisted.weekdayOverrides.map(({ weekday, slots }) => [weekday, slots.map(summarize)]),
    reloaded,
  }, null, 2) + '\n').toMatchSnapshot('schedule-grid-merge.json');
});

test('未安排格及业务日边界禁用对应的合并，整日格可以恢复整点网格', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service, '2026-11-19', '04:00');
  const tags: ActivityTagVO[] = (await data('GET', '/activity-tags')).items;
  const work = tags.find(tag => tag.builtinCode === 'WORK')!.activityTagId;
  await data('PUT', '/schedule/template', { baseSlots: [
    { startTime: '04:00', endTime: '17:00', activityTagId: work, fixedOccupied: false },
    { startTime: '17:00', endTime: '04:00', activityTagId: tags.find(tag => tag.builtinCode === 'STUDY')!.activityTagId, fixedOccupied: false },
  ], weekdayOverrides: [{ weekday: 3, slots: [
    { startTime: '10:00', endTime: '11:00', activityTagId: work, fixedOccupied: false },
  ] }] });
  await page.goto(service.url + '/schedule');
  const base = page.getByRole('group', { name: '基础模板', exact: true });
  const editor = page.getByRole('dialog', { name: '编辑作息格子' });
  const up = editor.getByRole('button', { name: '向上合并', exact: true });
  const down = editor.getByRole('button', { name: '向下合并', exact: true });
  const availability = async () => ({ upDisabled: await up.isDisabled(), downDisabled: await down.isDisabled() });
  await page.getByRole('button', { name: '星期三 11:00 – 12:00 未安排', exact: true }).click();
  const unscheduled = await availability();
  await editor.getByRole('button', { name: '关闭格子编辑' }).click();
  await base.getByRole('button', { name: '基础模板 04:00 – 17:00 工作', exact: true }).click();
  const first = await availability();
  await editor.getByRole('button', { name: '关闭格子编辑' }).click();
  await base.getByRole('button', { name: '基础模板 17:00 – 次日 04:00 学习', exact: true }).click();
  const last = await availability();
  await up.click();
  const merged = await base.getByRole('button').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label')));

  const restore = page.getByRole('button', { name: '恢复整点网格', exact: true });
  await restore.click();
  const restoreDialog = page.getByRole('dialog', { name: '恢复整点网格？' });
  await restoreDialog.getByRole('button', { name: '恢复', exact: true }).click();
  await restoreDialog.waitFor({ state: 'hidden' });
  const restored = await base.getByRole('button').evaluateAll(buttons => ({
    count: buttons.length,
    first: buttons.at(0)?.getAttribute('aria-label'),
    last: buttons.at(-1)?.getAttribute('aria-label'),
  }));
  expect(JSON.stringify({ unscheduled, first, last, merged, restored, restoreActions: await restore.count() }, null, 2) + '\n')
    .toMatchSnapshot('schedule-grid-merge-bounds.json');
});
