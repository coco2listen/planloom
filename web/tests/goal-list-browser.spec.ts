import { DatabaseSync } from 'node:sqlite';
import { errors, expect, type Locator } from '@playwright/test';
import type { GoalDetail, GoalList } from '../src/features/goal/types/goal';
import type { ActivityTagListVO } from '../src/features/schedule/types/schedule';
import { prepareWorkspace, test } from './isolated-server';

async function waitForFocus(control: Locator) {
  const element = await control.elementHandle();
  try {
    await control.page().waitForFunction(node => node === document.activeElement, element, { timeout: 1_200 });
  } catch (error) {
    if (!(error instanceof errors.TimeoutError)) throw error;
  } finally {
    await element.dispose();
  }
}

test('同时应用状态、归档、优先级与截止草稿，独立移除条件并保留排序', async ({ page, request, service }) => {
  await prepareWorkspace(page, service.url);
  const bearer = { Authorization: 'Bearer ' + await service.mcpToken() };
  const goals = [
    { name: '进行中项目', priority: 'HIGH', deadlineDate: '2026-12-10' },
    { name: '归档 · 符合区间', priority: 'HIGH', deadlineDate: '2026-12-15' },
    { name: '归档 · 其他优先级', priority: 'LOW', deadlineDate: '2026-12-12' },
    { name: '归档 · 区间外', priority: 'HIGH', deadlineDate: '2026-12-20' },
    { name: '取消 · 未归档', priority: 'HIGH', deadlineDate: '2026-12-18' },
  ];
  for (const [index, goal] of goals.entries()) {
    const response = await request.post(service.url + '/api/goals', {
      headers: { ...bearer, 'Idempotency-Key': 'goal-filter-' + index }, data: goal,
    });
    if (!response.ok()) throw new Error(await response.text());
  }
  const database = new DatabaseSync((await service.readWorkspace()).database.path);
  try {
    // 预置与查询有关的历史目标状态。
    database.exec("UPDATE goal SET status = 'CANCELLED', archived_at = updated_at WHERE name LIKE '归档%' "
      + "AND archived_at IS NULL; UPDATE goal SET status = 'CANCELLED' WHERE name LIKE '取消%'");
  } finally {
    database.close();
  }

  await page.goto(service.url + '/goals');
  const trigger = page.getByRole('button', { name: '筛选目标', exact: true });
  const filters = page.getByRole('dialog', { name: '筛选目标' });
  const list = page.getByRole('region', { name: '目标列表' });
  const names = () => list.getByRole('heading', { level: 2 }).allTextContents();
  const query = () => Object.fromEntries(new URL(page.url()).searchParams);
  const read = async (count: number) => {
    await list.getByText(`共 ${count} 个`, { exact: true }).waitFor();
    return { query: query(), names: await names() };
  };

  await list.getByRole('link', { name: '进行中项目', exact: true }).waitFor();
  await trigger.click();
  await filters.getByRole('checkbox', { name: '已取消', exact: true }).check();
  await page.keyboard.press('Escape');
  await filters.waitFor({ state: 'hidden' });
  const afterEscape = await read(1);
  await trigger.click();
  const reopened = await filters.getByRole('checkbox', { name: '已取消', exact: true }).isChecked();

  await filters.getByRole('checkbox', { name: '已取消', exact: true }).check();
  await filters.getByRole('checkbox', { name: '进行中', exact: true }).uncheck();
  await filters.getByRole('checkbox', { name: '已暂停', exact: true }).uncheck();
  await filters.getByRole('checkbox', { name: '包含已归档', exact: true }).check();
  await filters.getByRole('button', { name: '高', exact: true }).click();
  await filters.getByRole('radio', { name: '自定义区间', exact: true }).check();
  const from = filters.getByLabel('开始日期');
  const to = filters.getByLabel('结束日期');
  await from.fill('2026-12-12');
  await to.fill('2026-12-10');
  const invalid = {
    applyDisabled: await filters.getByRole('button', { name: '应用筛选' }).isDisabled(),
    alert: await filters.getByRole('alert').textContent(),
  };
  await to.fill('2026-12-18');
  const beforeApply = query();
  await filters.getByRole('button', { name: '应用筛选' }).click();
  await list.getByRole('link', { name: '取消 · 未归档', exact: true }).waitFor();
  const afterApply = await read(2);
  await waitForFocus(trigger);
  const focus = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));

  const sort = page.getByRole('button', { name: /^排序字段/ });
  await sort.click();
  await page.getByRole('menuitemradio', { name: '优先级', exact: true }).click();
  await sort.click();
  await page.getByRole('menuitemradio', { name: '截止日期', exact: true }).click();
  await page.getByRole('button', { name: '移除优先级筛选' }).click();
  const withoutPriority = await read(3);
  await page.getByRole('button', { name: '移除归档筛选' }).click();
  const withoutArchived = await read(1);
  await page.getByRole('button', { name: '清除筛选' }).click();
  const cleared = await read(2);

  expect(JSON.stringify({ afterEscape, reopened, invalid, beforeApply, afterApply, focus,
    withoutPriority, withoutArchived, cleared }, null, 2) + '\n').toMatchSnapshot('goal-list-filters.json');
});

test.describe('目标卡片的新版排版', () => {
  test.use({ initialClock: '2026-11-10T04:00:00Z' });

  test('以真实进展核对目标卡片断点，并经独立入口打开待确认变更', async ({ page, service }, info) => {
    await prepareWorkspace(page, service.url);
    const bearer = { Authorization: 'Bearer ' + await service.mcpToken() };
    const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN');
    if (!csrf) throw new Error('缺少执行记录所需的 CSRF Cookie');
    const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) };
    let sequence = 0;
    async function write(method: 'POST' | 'PATCH', path: string, data: object, headers: Record<string, string> = bearer): Promise<{ data: unknown }> {
      const response = await page.request.fetch(service.url + '/api/' + path, {
        method, headers: { ...headers, 'Idempotency-Key': 'goal-board-' + sequence++ }, data,
      });
      if (!response.ok()) throw new Error(await response.text());
      return response.json();
    }

    const tags = await page.request.get(service.url + '/api/activity-tags', { headers: web });
    const { data } = await tags.json() as { data: ActivityTagListVO };
    const tag = data.items.find(item => item.builtinCode === 'STUDY');
    if (!tag) throw new Error('隔离服务缺少读书学习活动标签');
    const tasks = (prefix: string, count: number) => Array.from({ length: count }, (_, index) => ({
      clientRef: 'task-' + index, name: prefix + index, activityTagId: tag.activityTagId, attribution: {},
    }));
    const milestoneNames = ['完成 JVM 学习', '交付订单服务', '系统设计面试'];
    const java = (await write('POST', 'goals', {
      name: 'Java 后端', priority: 'HIGH', deadlineDate: '2027-03-31',
      milestones: milestoneNames.map((name, index) => ({ clientRef: 'milestone-' + index, name,
        ...(index === 1 ? { expectedDate: '2027-02-10' } : {}) })),
      tasks: tasks('Java 任务 ', 17),
    })).data as { goal: GoalDetail; idMappings: { id: string; clientRef: string }[] };
    await write('POST', 'goals', { name: '前端性能优化', priority: 'MEDIUM', deadlineDate: '2026-11-25' });
    await write('POST', 'goals', { name: '数据库专项', priority: 'LOW', tasks: tasks('数据库任务 ', 2) });
    await write('POST', 'goals', { name: '英语口语', priority: 'LOW', deadlineDate: '2026-11-09' });
    await write('POST', 'goals', { name: '临时练习目标', priority: 'LOW' });
    const taskId = java.idMappings.find(row => row.clientRef === 'task-0')?.id;
    const postponed = java.idMappings.find(row => row.clientRef === 'milestone-1')?.id;
    if (!taskId || !postponed) throw new Error('目标创建缺少预置标识');
    await write('PATCH', 'milestones/' + postponed, { baseVersion: 0, expectedDate: '2027-02-20', aiNote: '需要补齐接口测试' });
    await service.setClock('2026-11-19T04:00:00Z');
    for (const [date, end] of [['2026-11-17', '2026-11-18'], ['2026-11-18', '2026-11-19']]) {
      await write('POST', 'days/' + date + '/unplanned-activities', {
        name: '学习与实践', activityTagId: tag.activityTagId, taskId,
        timeRange: { start: { local: date + 'T04:00' }, end: { local: end + 'T03:15' } },
      }, web);
    }
    const database = new DatabaseSync((await service.readWorkspace()).database.path);
    try {
      // 模拟已经发生的暂停、达成与完成，避免把其它操作票的业务流程纳入横卡验收。
      database.prepare("UPDATE goal SET status = 'PAUSED' WHERE name = ?").run('英语口语');
      database.prepare("UPDATE milestone SET status = 'ACHIEVED', achieved_at = updated_at WHERE name = ?")
        .run(milestoneNames[0]);
      database.prepare("UPDATE task SET status = 'COMPLETED', completed_at = updated_at, completed_business_date = '2026-11-18' WHERE id IN (SELECT id FROM task WHERE name LIKE 'Java 任务 %' ORDER BY id LIMIT 8)").run();
    } finally {
      database.close();
    }

    await page.goto(service.url + '/goals');
    const list = page.getByRole('region', { name: '目标列表' });
    const target = list.getByRole('link', { name: 'Java 后端', exact: true });
    await target.waitFor();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const row = target.locator('xpath=ancestor::li');
    const progress = row.getByRole('button', { name: '完成计数：任务完成 8 / 17', exact: true });
    const deadline = row.getByRole('button', { name: /截止日期：2027 年 3 月 31 日/ });
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const sizes = [1440, 1366, 1047, 901, 899, 521, 520, 390, 320];
    const layout = [];

    for (const width of sizes) {
      await page.setViewportSize({ width, height: 844 });
      const card = (await row.boundingBox())!;
      const title = (await target.boundingBox())!;
      const p1 = (await progress.boundingBox())!;
      const d2 = (await deadline.boundingBox())!;
      const minHeight = await row.evaluate(node => parseFloat(getComputedStyle(node).minHeight));
      layout.push({
        width,
        overflow: await overflow(),
        minHeight,
        heightRespectsMinimum: card.height >= minHeight,
        rowGap: await row.evaluate(node => getComputedStyle(node.parentElement!).rowGap),
        metricTargetsAtLeast44: p1.height >= 44 && d2.height >= 44,
        metricsOnSameRowInOrder: p1.y === d2.y && p1.x < d2.x,
        titleFitsLayout: width <= 520
          ? title.y + title.height <= p1.y
          : Math.abs(title.y + title.height / 2 - p1.y - p1.height / 2) <= 1,
      });
      if (width === 1440 || width === 1366 || width === 390) {
        await info.attach(width + ' × 844 目标列表', {
          body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png',
        });
      }
    }
    const visibleCardText = await row.innerText();
    await progress.press('Enter');
    const progressPanel = page.getByRole('dialog', { name: '完成计数' });
    const visibleProgress = await progressPanel.getByText('任务完成 8 / 17', { exact: true }).textContent();
    await page.keyboard.press('Escape');
    await progressPanel.waitFor({ state: 'hidden' });
    await waitForFocus(progress);
    const progressRefocused = await progress.evaluate(node => node === document.activeElement);

    const goalsResponse = await page.request.get(service.url + '/api/goals', { headers: web });
    if (!goalsResponse.ok()) throw new Error(await goalsResponse.text());
    const { data: goalsList } = await goalsResponse.json() as { data: GoalList };
    const goal = goalsList.items.find(item => item.name === 'Java 后端');
    if (!goal) throw new Error('目标列表未返回 Java 后端');
    const { milestones: milestoneProgress, tasks: taskProgress, deadlineDate, totalInvestmentSeconds, priority } = goal;

    const mobileFilters = [];
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      const trigger = page.getByRole('button', { name: '筛选目标' });
      const filter = page.getByRole('dialog', { name: '筛选目标' });
      await trigger.click();
      await filter.waitFor();
      const bounds = (await filter.boundingBox())!;
      const pageOverflow = await overflow();
      const filterOverflow = await filter.evaluate(node => node.scrollWidth - node.clientWidth);
      const screenshot = await page.screenshot({ animations: 'disabled' });
      await info.attach(width + ' × 844 列表筛选', { body: screenshot, contentType: 'image/png' });
      await page.keyboard.press('Escape');
      await filter.waitFor({ state: 'hidden' });
      await waitForFocus(trigger);
      mobileFilters.push({
        width, pageOverflow, filterOverflow,
        insetAtLeast8: bounds.x >= 8 && bounds.x + bounds.width <= width - 8,
        triggerRefocused: await trigger.evaluate(node => node === document.activeElement),
      });
    }

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(service.url + '/goals?priority=high&deadline=RANGE&deadlineFrom=2026-11-20&deadlineTo=2027-03-31&includeArchived=true');
    await target.waitFor();
    await page.getByRole('button', { name: '筛选目标' }).click();
    const filters = page.getByRole('dialog', { name: '筛选目标' });
    await filters.getByLabel('名称', { exact: true }).fill('Java 后端');
    await filters.getByRole('button', { name: '高', exact: true }).click();
    await filters.getByRole('button', { name: '低', exact: true }).click();
    const lowSelected = await filters.getByRole('button', { name: '低', exact: true }).getAttribute('aria-pressed');
    await filters.getByRole('button', { name: '应用筛选' }).click();
    const noMatch = await list.getByRole('heading', { name: '没有匹配的目标' }).textContent();
    await list.getByRole('button', { name: '清除筛选' }).click();
    await target.waitFor();
    await row.getByRole('link', { name: 'Java 后端：待确认变更' }).press('Enter');
    await page.getByRole('heading', { name: 'Java 后端', exact: true }).waitFor();
    expect(JSON.stringify({
      layout, visibleCardText, visibleProgress, progressRefocused,
      listValues: { milestones: milestoneProgress, tasks: taskProgress, deadlineDate, totalInvestmentSeconds, priority },
      mobileFilters, lowSelected, noMatch, pending: new URL(page.url()).search,
    }, null, 2) + '\n').toMatchSnapshot('goal-list-boards.json');
  });
});

test('目标与任务入口可恢复损坏的列表快照，并一致处理日期范围', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  await page.addInitScript(() => {
    sessionStorage.setItem('planloom:goals:view', '{}');
    sessionStorage.setItem('planloom:tasks:view:comparison', '{"selected":"1","scroll":5,"search":[],"neighbors":42}');
  });

  const results = [];
  for (const section of ['goals', 'tasks']) {
    for (const date of ['2026-02-30', '2028-02-29']) {
      const received = page.waitForRequest(request => new URL(request.url()).pathname === '/api/' + section);
      const query = new URLSearchParams({ deadline: 'RANGE', deadlineFrom: date, deadlineTo: date });
      await page.goto(service.url + '/' + section + '?' + query);
      await page.getByRole('heading', { name: section === 'goals' ? '目标' : '任务', exact: true }).waitFor();
      const params = new URL((await received).url()).searchParams;
      results.push({ section, date, filter: Object.fromEntries([...params].filter(([key]) => key.startsWith('deadline'))) });
    }
  }
  expect(JSON.stringify(results, null, 2) + '\n').toMatchSnapshot('list-view-restoration-date-range.json');
});
