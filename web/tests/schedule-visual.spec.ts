import { expect } from '@playwright/test';
import { goalTestSession } from './goal-detail-fixture';
import { test } from './isolated-server';
import type { ActivityTagVO, SaveScheduleTemplateDTO, ScheduleTemplateVO } from '../src/features/schedule/types/schedule';

test('作息首次加载显示骨架，断连保留矩阵并限制编辑，恢复后重新读取', async ({ page, service }) => {
  await goalTestSession(page, service);
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route('**/api/schedule', async route => {
    await promise;
    await route.continue();
  });
  await page.goto(service.url + '/schedule');
  const skeleton = page.locator('[data-slot="skeleton"]').first();
  await skeleton.waitFor();
  const loading = await skeleton.isVisible();
  resolve();
  const matrix = page.getByRole('region', { name: '作息周矩阵' });
  await matrix.waitFor();
  await service.stopProcess();
  const retention = page.locator('.ui-connection-banner').filter({ hasText: '连接已断开，页面暂为只读。' });
  await retention.waitFor();
  const states = await Promise.all(['活动标签', '时长与偏好', '启用空白作息'].map(async name =>
    [name, await page.getByRole('button', { name, exact: true }).isDisabled()]));
  const offlineText = (await retention.textContent())?.split('上次读取')[0];
  const navBackground = await page.getByRole('banner').first().evaluate(header => {
    for (let layer: Element | null = header; layer; layer = layer.parentElement) {
      const color = getComputedStyle(layer).backgroundColor;
      if (color !== 'rgba(0, 0, 0, 0)') return color;
    }
    return 'transparent';
  });
  await service.restartInitialized();
  const restored = page.getByText('连接已恢复', { exact: false });
  await restored.waitFor();
  const recoveryText = await restored.textContent();
  await restored.waitFor({ state: 'hidden' });
  expect(JSON.stringify({ loading, retention: offlineText, states, navBackground,
    restored: recoveryText, recoveryDismissed: !await restored.isVisible(), matrixRetained: await matrix.isVisible(),
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) }, null, 2) + '\n')
    .toMatchSnapshot('schedule-connection-trim.json');
});

test('恢复已停用的内置标签时拒绝同名冲突并保留两条记录', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service);
  const tags = await data('GET', '/activity-tags');
  const free = tags.items.find(({ builtinCode }: ActivityTagVO) => builtinCode === 'FREE');
  await data('POST', '/activity-tags/' + free.activityTagId + '/disable', { baseVersion: free.version });
  await data('POST', '/activity-tags', { name: '自由', category: 'LIFE', colorKey: 'free' });
  await page.goto(service.url + '/schedule');
  await page.getByRole('button', { name: '活动标签', exact: true }).click();
  const manager = page.getByRole('dialog', { name: '活动标签' });
  await manager.getByRole('button', { name: '恢复启用自由' }).click();
  const confirmation = await manager.getByRole('region', { name: '确认标签操作' }).ariaSnapshot();
  const response = page.waitForResponse(candidate => candidate.request().method() === 'POST'
    && candidate.url().endsWith('/' + free.activityTagId + '/enable'));
  await manager.getByRole('button', { name: '确认恢复启用' }).click();
  const result = await response;
  const problem = await result.json();
  const feedback = manager.getByText(problem.detail, { exact: true });
  await feedback.waitFor();
  const latest = await data('GET', '/activity-tags?includeDisabled=true');
  expect(JSON.stringify({ confirmation, result: [result.status(), problem.code, await feedback.textContent()],
    tags: latest.items.filter(({ name }: ActivityTagVO) => name === '自由')
      .map(({ builtinCode, disabledAt }: ActivityTagVO) => [builtinCode, Boolean(disabledAt)]),
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) }, null, 2) + '\n')
    .toMatchSnapshot('schedule-tag-restore-trim.json');
});

test('活动标签编辑保留并发改名，提交打开表单时的版本和修改过的颜色', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service);
  const tag: ActivityTagVO = await data('POST', '/activity-tags', { name: '研究材料', category: 'TASK', colorKey: 'work' });
  await page.clock.install();
  await page.goto(service.url + '/schedule');
  await page.getByRole('button', { name: '活动标签', exact: true }).click();
  const manager = page.getByRole('dialog', { name: '活动标签' });
  await manager.getByRole('button', { name: '编辑研究材料', exact: true }).click();
  await manager.getByRole('combobox', { name: '颜色', exact: true }).selectOption('study');
  await data('PATCH', `/activity-tags/${tag.activityTagId}`, { baseVersion: tag.version, name: '研究档案' });
  await page.clock.fastForward(15001);
  await manager.getByRole('button', { name: '编辑研究档案', exact: true }).waitFor();
  const response = page.waitForResponse(candidate => candidate.request().method() === 'PATCH'
    && candidate.url().endsWith('/activity-tags/' + tag.activityTagId));
  await manager.getByRole('button', { name: '保存标签', exact: true }).click();
  const result = await response;
  const patch = result.request().postDataJSON();
  const latest: ActivityTagVO = (await data('GET', '/activity-tags')).items.find((item: ActivityTagVO) =>
    item.activityTagId === tag.activityTagId);
  await manager.getByRole('button', { name: '保存标签', exact: true }).waitFor({ state: 'hidden' });
  const semanticFocus = await page.evaluate(async () => {
    await new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done())));
    return document.activeElement?.getAttribute('aria-label') ?? null;
  });
  expect(JSON.stringify({ status: result.status(), code: (await result.json()).code,
    usedOriginalVersion: patch.baseVersion === tag.version, submitted: [patch.colorKey, patch.name ?? null],
    latest: [latest.colorKey, latest.name], semanticFocus,
  }, null, 2) + '\n').toMatchSnapshot('schedule-tag-concurrent-edit.json');
});

for (const concurrentSave of ['before-readback', 'after-readback'] as const) {
  test(`原请求未送达时检测并保留并发保存（${concurrentSave === 'before-readback' ? '读回前' : '读回后'}）`, async ({ page, service }) => {
    const { data } = await goalTestSession(page, service, '2026-11-19', '04:00');
    const tags: ActivityTagVO[] = (await data('GET', '/activity-tags')).items;
    const meal = tags.find(tag => tag.builtinCode === 'MEAL')!;
    await data('PUT', '/schedule/template', { baseSlots: [], weekdayOverrides: [] });
    await page.goto(service.url + '/schedule');
    await page.getByRole('button', { name: '基础模板 16:00 – 17:00 未安排' }).click();
    const editor = page.getByRole('dialog', { name: '编辑作息格子' });
    await editor.getByRole('button', { name: '工作', exact: true }).click();

    const writes: Array<{ legacyKey: string | null; version: string }> = [];
    await page.route('**/api/schedule/template', async route => {
      const headers = route.request().headers();
      writes.push({ legacyKey: headers['idempotency-key'] ?? null, version: headers['x-planloom-template-version'] });
      if (writes.length === 1) await route.abort('failed');
      else await route.continue();
    });
    const saveEdit = page.getByRole('button', { name: '按当前版本保存', exact: true });
    const readBack = page.getByRole('button', { name: '读回作息', exact: true });
    await editor.getByRole('button', { name: '完成编辑', exact: true }).click();
    await readBack.waitFor();
    if (concurrentSave === 'after-readback') {
      await readBack.click();
      await saveEdit.waitFor();
    }
    const concurrent = await data('PUT', '/schedule/template', { baseSlots: [
      { startTime: '12:00', endTime: '14:00', activityTagId: meal.activityTagId, fixedOccupied: false },
    ], weekdayOverrides: [] });
    let recheck = false;
    if (concurrentSave === 'after-readback') {
      await saveEdit.click();
      await page.getByText('作息已在其他位置更新', { exact: true }).waitFor({ timeout: 5000 });
      recheck = true;
    }
    await readBack.click();
    const attemptsBeforeSave = writes.length;
    const draftBeforeSave = await page.getByRole('button', { name: '基础模板 16:00 – 17:00 工作' })
      .getAttribute('aria-label');

    await saveEdit.click();
    await page.getByText('已保存', { exact: true }).waitFor();
    const latest: ScheduleTemplateVO = (await data('GET', '/schedule')).template;
    const slots = latest.baseSlots.map(slot => [slot.startTime, slot.endTime, slot.activityTag.builtinCode]);
    expect(JSON.stringify({ recheck, attemptsBeforeSave, draftBeforeSave, keys: writes.map(write => write.legacyKey),
      usesLatestVersion: writes[1]?.version === concurrent.versionId, slots }, null, 2) + '\n')
      .toMatchSnapshot(`schedule-uncertain-conflict-${concurrentSave}.json`);
  });
}

test('作息格子编辑器在四个窗口尺寸保持活动标签、时间和底栏对齐', async ({ page, service }, info) => {
  await goalTestSession(page, service);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(service.url + '/schedule');
  const suggest = page.getByRole('button', { name: '采用建议', exact: true });
  await suggest.waitFor();
  await expect.soft(page.locator('main > header')).toHaveScreenshot('schedule-unconfigured-heading.png', {
    animations: 'disabled', maxDiffPixels: 24,
  });
  await suggest.click();
  await page.getByRole('button', { name: '基础模板 12:00 – 13:00 用餐' }).click();
  const editor = page.getByRole('dialog', { name: '编辑作息格子' });
  await editor.waitFor();
  await expect.soft(editor).toHaveScreenshot('schedule-cell-editor-pills.png', { animations: 'disabled', maxDiffPixels: 24 });
  const appearance = (name: string) => editor.getByRole('button', { name, exact: true }).evaluate(button => ({
    pressed: button.getAttribute('aria-pressed'), background: getComputedStyle(button).backgroundColor,
  }));
  const selected = await appearance('用餐');
  const unselected = await appearance('工作');
  const fixed = editor.getByRole('switch', { name: '固定占用' });
  const fixedForLifeTag = await fixed.isVisible();
  const lifeLayout = await timeRowLayout();
  await editor.getByRole('button', { name: '工作', exact: true }).click();
  const fixedLabels = await fixed.innerText();
  const offFill = await fixed.locator('.schedule-editor-fixed-thumb').evaluate(thumb => getComputedStyle(thumb).backgroundColor);
  await fixed.click();
  const afterClick = await fixed.getAttribute('aria-checked');
  await fixed.press('Space');
  const afterSpace = await fixed.getAttribute('aria-checked');
  await fixed.press('Enter');
  const afterEnter = await fixed.getAttribute('aria-checked');
  const actions = await editor.getByRole('group', { name: '时段操作' }).getByRole('button').allTextContents();
  expect.soft(JSON.stringify({
    editorLabel: await editor.getByRole('group', { name: '活动标签' }).count(),
    baseTemplateHeading: await editor.getByRole('heading', { name: '基础模板' }).count(),
    selected, unselected, fixedForLifeTag, fixedLabels, offFill, afterClick, afterSpace, afterEnter, actions,
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  }, null, 2) + '\n').toMatchSnapshot('schedule-cell-editor-pills.json');

  async function timeRowLayout() {
    return editor.evaluate(element => {
      const box = (selector: string) => element.querySelector(selector)!.getBoundingClientRect();
      const { left, right, bottom } = element.getBoundingClientRect();
      const chips = [...element.querySelectorAll('.schedule-chips button')].map(chip => chip.getBoundingClientRect());
      const chipRight = Math.max(...chips.map(chip => chip.right));
      const chipBottom = Math.max(...chips.map(chip => chip.bottom));
      const times = box('.schedule-editor-time-inputs');
      const start = box('[data-editor-focus="start"]');
      const end = box('[data-editor-focus="end"]');
      const actions = box('.schedule-editor-time-actions');
      const close = box('.schedule-editor-close');
      const cross = box('.schedule-editor-close svg');
      const footer = [...element.querySelectorAll('.schedule-editor-actions > button')].map(button => button.getBoundingClientRect());
      const operationWidths = [...element.querySelectorAll('.schedule-editor-time-actions button')]
        .map(button => button.getBoundingClientRect().width);
      const round = (value: number) => Math.round(value * 2) / 2;
      return {
        panelPadding: [chips[0].left - left, right - chipRight].map(round),
        rightEdgeOffsets: [close.right, times.right, actions.right, footer.at(-1)!.right].map(edge => round(edge - chipRight)),
        closeIconOffset: [cross.x + cross.width / 2 - close.x - close.width / 2,
          cross.y + cross.height / 2 - close.y - close.height / 2].map(round),
        sectionGaps: [times.top - chipBottom, actions.top - times.bottom, footer[0].top - actions.bottom].map(round),
        timesOnSameRow: start.y === end.y && start.x < end.x,
        operationsWidthDifference: round(Math.max(...operationWidths) - Math.min(...operationWidths)),
        footerRowOffsets: footer.map(button => round(button.top - footer[0].top)),
        footerFitsViewport: footer.every(button => button.left >= 0 && button.right <= window.innerWidth
          && button.top >= 0 && button.bottom <= window.innerHeight),
        fitsViewport: left >= 0 && right <= document.documentElement.clientWidth,
        reachesBottom: Math.abs(bottom - window.innerHeight) < 1,
        editorOverflow: element.scrollWidth - element.clientWidth,
        pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
  }
  const layouts = new Map();
  for (const [width, height] of [[1280, 720], [768, 620], [390, 620], [320, 430]]) {
    await page.setViewportSize({ width, height });
    await editor.waitFor();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    layouts.set(`${width}×${height}`, await timeRowLayout());
    if (width !== 1280) await page.screenshot({ path: info.outputPath(`schedule-cell-editor-${width}.png`), animations: 'disabled' });
  }
  const end = editor.getByRole('textbox', { name: '结束时间' });
  await end.click();
  const endWheel = page.getByRole('dialog', { name: '结束时间滚轮' });
  await endWheel.waitFor();
  const endWheelVisible = await endWheel.isVisible();
  await end.press('Escape');
  await editor.getByRole('button', { name: '关闭格子编辑' }).click();
  await editor.waitFor({ state: 'hidden' });
  const focusedCell = await page.getByRole('button', { name: '基础模板 12:00 – 13:00 用餐' }).and(page.locator(':focus'))
    .getAttribute('aria-label');
  expect(JSON.stringify({ lifeLayout, taskLayouts: Object.fromEntries(layouts), endWheelVisible, focusedCell }, null, 2) + '\n')
    .toMatchSnapshot('schedule-cell-editor-time-row.json');
});

test('已配置作息的周矩阵视觉基线', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service, '2026-11-19', '04:00');
  const tags: ActivityTagVO[] = (await data('GET', '/activity-tags')).items;
  function slot(startTime: string, endTime: string, code: string, fixedOccupied = false) {
    return { startTime, endTime, activityTagId: tags.find(tag => tag.builtinCode === code)!.activityTagId, fixedOccupied };
  }
  const payload: SaveScheduleTemplateDTO = {
    baseSlots: [slot('04:00', '07:00', 'SLEEP'), slot('07:00', '08:00', 'MEAL'),
      slot('09:00', '11:00', 'STUDY'), slot('11:00', '12:00', 'REVIEW'), slot('12:00', '12:30', 'MEAL'),
      slot('12:30', '13:00', 'REST'), slot('13:00', '14:00', 'WORK', true), slot('14:00', '15:00', 'WORK'),
      slot('15:00', '16:00', 'PRACTICE'), slot('17:00', '18:00', 'EXERCISE'), slot('18:00', '19:00', 'MEAL'),
      slot('23:00', '04:00', 'SLEEP')],
    weekdayOverrides: [{ weekday: 6, slots: [slot('04:00', '08:00', 'SLEEP'), slot('08:00', '09:00', 'MEAL'),
      slot('09:00', '11:00', 'EXERCISE'), slot('11:00', '12:00', 'FREE'), slot('12:00', '13:00', 'MEAL'),
      slot('13:00', '17:00', 'FREE'), slot('17:00', '18:00', 'STUDY')] }],
  };
  await data('PUT', '/schedule/template', payload);
  await page.goto(service.url + '/schedule');
  await page.getByRole('region', { name: '作息周矩阵' }).waitFor();
  await expect(page).toHaveScreenshot('schedule-week-matrix-1440.png', { animations: 'disabled', maxDiffPixels: 24 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(String(overflow) + '\n').toMatchSnapshot('schedule-week-matrix-1440-overflow.txt');
});

test('模板读回检测其他更新，并保留不同时间格的改动', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service, '2026-11-19', '04:00');
  const tags: ActivityTagVO[] = (await data('GET', '/activity-tags')).items;
  await data('PUT', '/schedule/template', { baseSlots: [], weekdayOverrides: [] });
  await page.goto(service.url + '/schedule');
  const editor = page.getByRole('dialog', { name: '编辑作息格子' });
  const wednesday = page.getByRole('group', { name: '星期三' });
  await wednesday.getByRole('button', { name: '星期三 10:00 – 11:00 未安排' }).click();
  await editor.getByRole('button', { name: '学习', exact: true }).click();
  await editor.getByRole('button', { name: '完成编辑' }).click();
  await page.getByRole('button', { name: '基础模板 16:00 – 17:00 未安排' }).click();
  await editor.getByRole('button', { name: '工作', exact: true }).click();

  await data('PUT', '/schedule/template', { baseSlots: [
    { startTime: '12:00', endTime: '13:00', activityTagId: tags.find(tag => tag.builtinCode === 'MEAL')!.activityTagId,
      fixedOccupied: false },
  ], weekdayOverrides: [{ weekday: 3, slots: [
    { startTime: '10:00', endTime: '11:00', activityTagId: tags.find(tag => tag.builtinCode === 'STUDY')!.activityTagId,
      fixedOccupied: false },
    { startTime: '14:00', endTime: '15:00', activityTagId: tags.find(tag => tag.builtinCode === 'EXERCISE')!.activityTagId,
      fixedOccupied: false },
  ] }] });
  const retryEdit = page.getByRole('button', { name: '重试此编辑', exact: true });
  await editor.getByRole('button', { name: '完成编辑', exact: true }).click();
  const conflict = page.getByText('作息已在其他位置更新', { exact: true });
  await conflict.waitFor();
  const conflictBar = await page.getByRole('region', { name: '保存作息' }).ariaSnapshot();
  await page.getByRole('button', { name: '读回作息' }).click();
  await retryEdit.click();
  await page.getByText('已保存', { exact: true }).waitFor();
  const latest: ScheduleTemplateVO = (await data('GET', '/schedule')).template;
  const summarize = (slot: ScheduleTemplateVO['baseSlots'][number]) => [slot.startTime, slot.endTime, slot.activityTag.builtinCode];
  const slots = latest.baseSlots.map(summarize);
  const override = latest.weekdayOverrides.find(({ weekday }) => weekday === 3)?.slots.map(summarize);
  expect(JSON.stringify({ conflictBar, slots, override }, null, 2) + '\n').toMatchSnapshot('schedule-template-conflict.json');
});

test('标签停用受阻时定位模板格，并可打开引用该标签的日计划', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service, '2026-11-19', '04:00');
  const tag = await data('POST', '/activity-tags', { name: '白天研究', category: 'TASK', colorKey: 'work' });
  const activity = { activityTagId: tag.activityTagId, fixedOccupied: false };
  await data('PUT', '/schedule/template', { baseSlots: [], weekdayOverrides: [
    { weekday: 6, slots: [{ startTime: '20:00', endTime: '21:00', ...activity }] },
  ] });
  await data('POST', '/schedule/exceptions', { businessDate: '2026-11-20', slots: [{ start: null, end: null, ...activity }] });
  await page.goto(service.url + '/schedule');
  const manager = page.getByRole('dialog', { name: '活动标签' });
  async function showReferences() {
    await page.getByRole('button', { name: '活动标签', exact: true }).click();
    await manager.getByRole('button', { name: '停用白天研究' }).click();
    await manager.getByRole('button', { name: '确认停用' }).click();
    await manager.getByRole('button', { name: '定位' }).waitFor();
  }
  await showReferences();
  const reference = await manager.getByText('星期六 · 20:00–21:00', { exact: true }).textContent();
  await manager.getByRole('button', { name: '定位' }).click();
  await manager.waitFor({ state: 'hidden' });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const location = page.getByRole('button', { name: '星期六 20:00 – 21:00 白天研究' });
  const focused = await location.evaluate(button => document.activeElement === button);
  const highlighted = await location.getAttribute('data-highlighted');
  const scrolled = await page.evaluate(() => scrollY > 0);
  await showReferences();
  await manager.getByRole('link', { name: '打开日计划' }).click();
  await page.waitForURL('**/day/2026-11-20');
  const dayAction = await page.getByRole('button', { name: '调整当日作息' }).textContent();
  expect(JSON.stringify({ reference, focused, highlighted, scrolled, dayAction }, null, 2) + '\n')
    .toMatchSnapshot('schedule-tag-references.json');
});

test('作息时间滚轮与分钟段光标的视觉基线', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service);
  const tags: ActivityTagVO[] = (await data('GET', '/activity-tags')).items;
  const study = tags.find(tag => tag.builtinCode === 'STUDY')!;
  await data('PUT', '/schedule/template', { baseSlots: [
    { startTime: '09:00', endTime: '10:00', activityTagId: study.activityTagId, fixedOccupied: false },
  ], weekdayOverrides: [] });
  await page.goto(service.url + '/schedule');
  await page.getByRole('button', { name: '基础模板 09:00 – 10:00 学习' }).click();
  const editor = page.getByRole('dialog', { name: '编辑作息格子' });
  const start = editor.getByRole('textbox', { name: '开始时间' });
  // 截图固定光标在可见的阶段。
  await page.addStyleTag({ content: 'input { caret-animation: manual; }' });
  await start.fill('09:30');
  await start.click({ position: { x: 34, y: 15 } });
  const wheel = page.getByRole('dialog', { name: '开始时间滚轮' });
  await wheel.waitFor();
  const editorBox = (await editor.boundingBox())!;
  const wheelBox = (await wheel.boundingBox())!;
  const clip = {
    x: editorBox.x - 8,
    y: Math.min(editorBox.y, wheelBox.y) - 8,
    width: editorBox.width + 16,
    height: Math.max(editorBox.y + editorBox.height, wheelBox.y + wheelBox.height)
      - Math.min(editorBox.y, wheelBox.y) + 16,
  };
  const capture = { animations: 'disabled', caret: 'initial' } as const;
  await expect.soft(page).toHaveScreenshot('schedule-time-wheel-open.png', { ...capture, clip, maxDiffPixels: 24 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect.soft(String(overflow) + '\n').toMatchSnapshot('schedule-time-wheel-open-overflow.txt');
  await start.press('ArrowRight');
  await start.press('Enter');
  await expect(start).toHaveScreenshot('schedule-time-input-caret.png', capture);
});
