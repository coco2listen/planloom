import { expect } from '@playwright/test';
import { goalTestSession } from './goal-detail-fixture';
import { test } from './isolated-server';
import type { ActivityTagVO, ScheduleTemplateSlotVO, ScheduleTemplateVO } from '../src/features/schedule/types/schedule';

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
  const singleCellActions = await popover.getByRole('button', { name: /^(拆分|向上合并|向下合并)$/ }).allTextContents();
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
  expect(JSON.stringify({ dragSelection, singleCellActions, shiftSelection, selectedHours, restored }, null, 2) + '\n')
    .toMatchSnapshot('schedule-grid-multiselect.json');
});

test('拆分后向上合并，再向下合并活动与未安排时段，保存并刷新后保留一格', async ({ page, service }) => {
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
  const editor = page.getByRole('dialog', { name: '编辑作息格子' });
  const action = (name: string) => editor.getByRole('button', { name, exact: true });
  const saved = page.getByText('已保存', { exact: true });
  const saveBar = page.getByRole('region', { name: '保存作息' });
  const dirty = saveBar.getByText(/^\d+ 处未保存$/);

  await cell('10:00').click();
  await action('拆分').click();
  await action('拆分').click();
  await cell('10:30').click();
  await action('向上合并').click();
  const mergedUp = await cell('10:00').getAttribute('aria-label');
  const afterUndoingSplit = await saved.textContent();

  await cell('10:00').click();
  await action('向下合并').click();
  const mergedDown = await cell('10:00').getAttribute('aria-label');
  const afterMergingActivity = await dirty.textContent();
  await saveBar.getByRole('button', { name: '放弃', exact: true }).click();
  const afterDiscard = [await cell('10:00').getAttribute('aria-label'), await cell('11:00').getAttribute('aria-label')];

  await cell('10:00').click();
  await action('向下合并').click();
  const unscheduled = await cell('12:00').getAttribute('aria-label');
  await cell('10:00').click();
  await action('向下合并').click();
  const afterFillingGap = await dirty.textContent();

  await page.getByRole('button', { name: '保存作息', exact: true }).click();
  await saved.waitFor();
  const persisted: ScheduleTemplateVO = (await data('GET', '/schedule')).template;
  const summarize = (slot: ScheduleTemplateSlotVO) => [slot.startTime, slot.endTime, slot.activityTag.name, slot.fixedOccupied];
  await page.reload();
  await saved.waitFor();
  const reloaded = await wednesday.getByRole('button', { name: /^星期三 (10:00|10:30|11:00|12:00) –/ })
    .evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label')));
  expect(JSON.stringify({ mergedUp, afterUndoingSplit, mergedDown, afterMergingActivity, afterDiscard, unscheduled, afterFillingGap,
    base: persisted.baseSlots.map(summarize),
    overrides: persisted.weekdayOverrides.map(({ weekday, slots }) => [weekday, slots.map(summarize)]),
    reloaded,
  }, null, 2) + '\n').toMatchSnapshot('schedule-grid-merge.json');
});

test('业务日两端禁用朝外合并，跨整点的整日格可以恢复整点网格', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service, '2026-11-19', '04:00');
  const tags: ActivityTagVO[] = (await data('GET', '/activity-tags')).items;
  await data('PUT', '/schedule/template', { baseSlots: [
    { startTime: '04:00', endTime: '17:00', activityTagId: tags.find(tag => tag.builtinCode === 'WORK')!.activityTagId, fixedOccupied: false },
    { startTime: '17:00', endTime: '04:00', activityTagId: tags.find(tag => tag.builtinCode === 'STUDY')!.activityTagId, fixedOccupied: false },
  ], weekdayOverrides: [] });
  await page.goto(service.url + '/schedule');
  const base = page.getByRole('group', { name: '基础模板', exact: true });
  const editor = page.getByRole('dialog', { name: '编辑作息格子' });
  const up = editor.getByRole('button', { name: '向上合并', exact: true });
  const down = editor.getByRole('button', { name: '向下合并', exact: true });
  const availability = async () => ({ upDisabled: await up.isDisabled(), downDisabled: await down.isDisabled() });
  await base.getByRole('button', { name: '基础模板 04:00 – 17:00 工作', exact: true }).click();
  const first = await availability();
  await editor.getByRole('button', { name: '关闭格子编辑' }).click();
  await base.getByRole('button', { name: '基础模板 17:00 – 次日 04:00 学习', exact: true }).click();
  const last = await availability();
  await up.click();
  const merged = await base.getByRole('button').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label')));

  const restore = page.getByRole('button', { name: '恢复整点网格', exact: true });
  await restore.click();
  await page.getByRole('dialog', { name: '恢复整点网格？' }).getByRole('button', { name: '恢复', exact: true }).click();
  const restored = await base.getByRole('button').evaluateAll(buttons => ({
    count: buttons.length,
    first: buttons.at(0)?.getAttribute('aria-label'),
    last: buttons.at(-1)?.getAttribute('aria-label'),
  }));
  expect(JSON.stringify({ first, last, merged, restored, restoreActions: await restore.count() }, null, 2) + '\n')
    .toMatchSnapshot('schedule-grid-merge-bounds.json');
});
