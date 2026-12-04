import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import type { DayPlanVO, PlanVersionPageVO } from '../src/features/dayplan/types/dayplan';
import { goalTestSession } from './goal-detail-fixture';
import { seedReviewBoards } from './day-review-fixture';
import { prepareWorkspace, test } from './isolated-server';

test.use({ initialClock: '2026-11-16T14:25:00Z' });

test('Web 与 MCP 交错移动正式计划项，保留对其他项的改动和每一版历史', async ({ page, service }) => {
  const { data, mcp, createTask } = await goalTestSession(page, service);
  const date = '2026-11-17';
  const day = '/days/' + date;
  const activityTagId = (await data('GET', '/activity-tags')).items
    .find((tag: { builtinCode: string }) => tag.builtinCode === 'STUDY').activityTagId;
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '04:00', endTime: '04:00', activityTagId, fixedOccupied: false }],
    weekdayOverrides: [],
  });
  const range = (start: string, end: string) => ({
    start: { local: date + 'T' + start }, end: { local: date + 'T' + end },
  });
  const create = async (title: string, start: string, end: string) => ({
    kind: 'TASK', activityTagId, aiReason: null, timeRange: range(start, end),
    taskId: await createTask({ name: title, activityTagId }),
  });
  const entries = [await create('阅读', '09:00', '09:40'), await create('散步', '15:00', '15:40')];
  await data('POST', day + '/plan', { items: entries }, mcp);
  const initial: DayPlanVO = await data('GET', day);
  const reading = initial.items.find(row => row.title === '阅读')!;
  const walking = initial.items.find(row => row.title === '散步')!;
  await page.goto(service.url + '/day/' + date);
  await page.getByRole('button', { name: '散步', exact: true }).click();
  await page.getByRole('button', { name: '修改计划时段', exact: true }).click();
  const form = page.getByRole('dialog', { name: '修改计划时段', exact: true });
  await form.getByLabel('开始时刻', { exact: true }).fill(date + 'T17:00');
  await form.getByLabel('结束时刻', { exact: true }).fill(date + 'T17:40');

  const client = new Client({ name: 'planloom-expect-test', version: '1.0.0' });
  try {
    await client.connect(new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL('../../local/dist/planloom-mcp.js', import.meta.url))],
      env: { PLANLOOM_HOME: service.home },
    }));
    const move = (planItemId: string, start: string, end: string) => ({
      businessDate: date,
      change: { kind: 'MOVE', planItemId, timeRange: range(start, end) },
    });
    const args = move(reading.planItemId, '10:00', '10:40');
    const agent = await client.callTool({ name: 'apply_plan_item_change', arguments: args });
    const sameField = await client.callTool({
      name: 'apply_plan_item_change', arguments: move(walking.planItemId, '16:00', '16:40'),
    });
    const response = page.waitForResponse(res => res.url().endsWith('/plan-items/' + walking.planItemId)
      && res.request().method() === 'PATCH');
    await form.getByRole('button', { name: '保存', exact: true }).click();
    const saved = await response;
    await form.waitFor({ state: 'hidden' });
    const additional = await create('复查阅读笔记', '12:00', '12:40');
    const added = await client.callTool({ name: 'apply_plan_item_change', arguments: {
      businessDate: date, change: { kind: 'ADD', item: additional },
    } });
    const placement = added.structuredContent?.data as { planItemId?: string; versionNo?: number } | undefined;
    const removed = await client.callTool({ name: 'apply_plan_item_change', arguments: {
      businessDate: date, change: {
        kind: 'REMOVE', planItemId: placement?.planItemId, basePlanVersion: 4,
      },
    } });
    const removal = removed.structuredContent?.data as { planItemId?: string; versionNo?: number } | undefined;
    const retainedTask = await data('GET', '/tasks/' + additional.taskId);
    const versions: PlanVersionPageVO = await data('GET', day + '/plan-versions');
    const latest: DayPlanVO = await data('GET', day);
    await page.getByRole('button', { name: '版本历史', exact: true }).click();
    const history = page.getByRole('region', { name: '版本历史' });
    await history.getByText('第 6 版', { exact: true }).waitFor();
    const applied = agent.structuredContent as {
      outcome?: string; operationId?: string; data?: { planId: string; planItemId: string; versionNo: number };
    };
    expect(JSON.stringify({
      agent: [applied.outcome, applied.data?.versionNo, Boolean(applied.operationId)],
      sameField: sameField.structuredContent?.outcome,
      web: [saved.status(), Object.keys(saved.request().postDataJSON()), !!saved.request().headers()['idempotency-key']],
      placement: [added.structuredContent?.outcome, placement?.versionNo],
      removal: [removed.structuredContent?.outcome, removal?.versionNo, retainedTask.task.name],
      items: latest.items.map(row => [row.title, row.timeRange.startAt]),
      history: await history.locator('.plan-versions-entry-title strong').allTextContents(),
      changes: versions.items.map(version => [version.versionNo, version.change.channel,
        version.changes.map(change => [change.kind, change.title])]),
      horizontalOverflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    }, null, 2) + '\n').toMatchSnapshot('day-plan-time-latest.json');
  } finally { await client.close(); }
});

test('确认的整天重排一次写入，Web 的其他计划项修改得以保留', async ({ page, service }) => {
  const { data, mcp, createTask } = await goalTestSession(page, service);
  const date = '2026-11-17';
  const day = '/days/' + date;
  const activityTagId = (await data('GET', '/activity-tags')).items
    .find((tag: { builtinCode: string }) => tag.builtinCode === 'STUDY').activityTagId;
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '04:00', endTime: '04:00', activityTagId, fixedOccupied: false }],
    weekdayOverrides: [],
  });
  const range = (start: string, end: string) => ({
    start: { local: date + 'T' + start }, end: { local: date + 'T' + end },
  });
  const create = async (title: string, start: string, end: string) => ({
    kind: 'TASK', activityTagId, aiReason: null, timeRange: range(start, end),
    taskId: await createTask({ name: title, activityTagId }),
  });
  const entries = [
    await create('阅读', '09:00', '09:40'),
    await create('练习', '11:00', '11:40'),
    await create('散步', '15:00', '15:40'),
  ];
  await data('POST', day + '/plan', { items: entries }, mcp);
  const initial: DayPlanVO = await data('GET', day);
  const [reading, practice, walking] = initial.items;
  const extra = await create('整理笔记', '09:00', '09:40');
  const args = {
    businessDate: date,
    changes: [
      { kind: 'ADD', item: extra },
      { kind: 'MOVE', planItemId: reading.planItemId, timeRange: range('11:00', '11:40') },
      { kind: 'REMOVE', planItemId: practice.planItemId, basePlanVersion: practice.planVersion },
    ],
  };

  const history = page.getByRole('region', { name: '版本历史' });
  const versionLabels = () => history.locator('.plan-versions-entry-title strong').allTextContents();
  await page.goto(service.url + '/day/' + date);
  await page.getByRole('button', { name: '版本历史', exact: true }).click();
  await history.getByText('第 1 版', { exact: true }).waitFor();
  const shownBefore = await versionLabels();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '散步', exact: true }).click();
  await page.getByRole('button', { name: '修改计划时段', exact: true }).click();
  const form = page.getByRole('dialog', { name: '修改计划时段', exact: true });
  await form.getByLabel('开始时刻', { exact: true }).fill(date + 'T17:00');
  await form.getByLabel('结束时刻', { exact: true }).fill(date + 'T17:40');
  await form.getByRole('button', { name: '保存', exact: true }).click();
  await form.waitFor({ state: 'hidden' });

  const client = new Client({ name: 'planloom-expect-test', version: '1.0.0' });
  try {
    await client.connect(new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL('../../local/dist/planloom-mcp.js', import.meta.url))],
      env: { PLANLOOM_HOME: service.home },
    }));
    const apply = (arguments_: typeof args) => client.callTool({ name: 'apply_day_plan_replan', arguments: arguments_ });
    const applied = await apply(args);
    if (applied.isError) throw new Error(JSON.stringify(applied));
    const receipt = applied.structuredContent?.data as {
      planId: string; affectedPlanItemIds: string[]; versionNo: number;
    };
    const snapshot = async () => {
      const current: DayPlanVO = await data('GET', day);
      const versions: PlanVersionPageVO = await data('GET', day + '/plan-versions');
      return { current, versions };
    };
    const committed = await snapshot();
    const titles = new Map([...initial.items, ...committed.current.items].map(item => [item.planItemId, item.title]));
    await page.reload();
    await page.getByRole('button', { name: '整理笔记', exact: true }).waitFor();
    await page.getByRole('button', { name: '版本历史', exact: true }).click();
    await history.getByText('第 3 版', { exact: true }).waitFor();
    expect(JSON.stringify({
      shownBefore,
      receipt: {
        versionNo: receipt.versionNo,
        affected: receipt.affectedPlanItemIds.map(id => titles.get(id)).sort(),
        operationId: Boolean(applied.structuredContent?.operationId),
      },
      items: committed.current.items.map(item => [item.title, item.timeRange.startAt, item.execution.status]),
      webItemKept: committed.current.items.find(item => item.title === '散步')?.planItemId === walking.planItemId,
      history: await versionLabels(),
      versions: committed.versions.items.map(version => [version.versionNo, version.change.channel,
        version.changes.map(change => [change.kind, change.title])]),
      horizontalOverflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    }, null, 2) + '\n').toMatchSnapshot('day-plan-replan.json');

    const rejectedArgs = {
      ...args,
      changes: [
        { kind: 'ADD', item: { ...entries[1], timeRange: range('14:00', '14:40') } },
        { kind: 'MOVE', planItemId: reading.planItemId, timeRange: range('17:00', '17:40') },
      ],
    };
    const rejected = await apply(rejectedArgs);
    const duplicate = await apply({
      ...args,
      changes: [
        { kind: 'MOVE', planItemId: reading.planItemId, timeRange: range('13:00', '13:40') },
        { kind: 'MOVE', planItemId: reading.planItemId, timeRange: range('18:00', '18:40') },
      ],
    });
    const afterRejections = await snapshot();
    const conflicts = rejected.structuredContent?.schedulingConflicts as { type: string; planItemIds: string[] }[];
    expect(JSON.stringify({
      rejected: [rejected.isError, rejected.structuredContent?.status, rejected.structuredContent?.code],
      conflicts: conflicts?.map(conflict => [conflict.type, conflict.planItemIds.map(id => titles.get(id))]),
      duplicate: [duplicate.isError, duplicate.structuredContent?.status, duplicate.structuredContent?.code],
      unchanged: {
        current: JSON.stringify(afterRejections.current) === JSON.stringify(committed.current),
        versions: JSON.stringify(afterRejections.versions) === JSON.stringify(committed.versions),
      },
    }, null, 2) + '\n').toMatchSnapshot('day-plan-replan-rejected.json');

    await data('PATCH', '/plan-items/' + reading.planItemId, { timeRange: range('13:00', '13:40') });
    const afterLaterEdit = await snapshot();
    expect(JSON.stringify({
      originalVersion: afterLaterEdit.versions.items.find(version => version.versionNo === receipt.versionNo)?.change.channel,
      currentVersion: afterLaterEdit.versions.items[0].versionNo,
      readingStart: afterLaterEdit.current.items.find(item => item.planItemId === reading.planItemId)?.timeRange.startAt,
    }, null, 2) + '\n').toMatchSnapshot('day-plan-replan-replay.json');
  } finally { await client.close(); }
});

test('另一个窗口保存相同时段时仅报告当前事实，不新增版本', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  seedReviewBoards((await service.readWorkspace()).database.path);
  const date = '2026-11-16';
  const view = service.url + '/day/' + date;
  const day = service.url + '/api/days/' + date;
  const title = '整理面试笔记';
  await page.goto(view);
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN');
  if (!csrf) throw new Error('没有取得 Web CSRF Cookie');
  const headers = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) };
  const read = async () => {
    const response = await page.request.get(day, { headers });
    if (!response.ok()) throw new Error('读取正式计划失败：' + response.status());
    return (await response.json()).data as DayPlanVO;
  };
  const initial = await read();
  const item = initial.items.find(row => row.title === title)!;
  const resource = service.url + '/api/plan-items/' + item.planItemId;
  const itemRow = page.locator('article.day-item').filter({ has: page.getByRole('button', { name: title, exact: true }) });
  await itemRow.getByRole('button', { name: title, exact: true }).click();
  const edit = page.getByRole('button', { name: '修改计划时段', exact: true });
  await edit.click();
  const form = page.getByRole('dialog', { name: '修改计划时段' });
  await form.getByLabel('开始时刻', { exact: true }).fill(date + 'T16:40');
  await form.getByLabel('结束时刻', { exact: true }).fill(date + 'T17:20');
  const writes: boolean[] = [];
  let competingStatus: number | undefined;
  await page.route(resource, async route => {
    writes.push(!!route.request().headers()['idempotency-key']);
    const parallel = await page.request.patch(resource, {
      headers, data: route.request().postDataJSON(),
    });
    competingStatus = parallel.status();
    await route.abort('connectionreset');
  });
  const legacy: string[] = [];
  await page.route(resource + '/update/result', async route => { legacy.push(route.request().method()); await route.abort(); });
  await form.getByRole('button', { name: '保存', exact: true }).click();
  const observed = await form.getByText(/当前业务状态已达到本次操作的目的/).textContent();
  await form.getByRole('button', { name: '完成核实' }).click();
  await form.waitFor({ state: 'hidden' });
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  const current = await read();
  expect(JSON.stringify({ competingStatus, writes, legacy, observed,
    versions: [initial.formalPlan?.versionNo, current.formalPlan?.versionNo],
    selected: await itemRow.getAttribute('data-selected'), focused: await edit.evaluate(node => node === document.activeElement),
  }, null, 2) + '\n').toMatchSnapshot('day-plan-same-value-retry.json');
});

test('窄屏新建对象丢响应显示相符候选，移除后按业务版本核实', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  seedReviewBoards((await service.readWorkspace()).database.path);
  await page.setViewportSize({ width: 390, height: 844 });
  const date = '2026-11-16';
  const dayPath = service.url + '/api/days/' + date;
  const createPath = dayPath + '/plan-items';
  const title = '回看 JVM 内存模型笔记';
  const previous = '整理面试笔记';
  await page.goto(service.url + '/day/' + date);
  await page.getByRole('button', { name: previous, exact: true }).click();
  await page.getByRole('button', { name: '关闭详情', exact: true }).click();
  const openTimeline = page.getByRole('button', { name: '打开时间轴', exact: true });
  await openTimeline.click();
  const timeline = page.getByRole('dialog', { name: '时间轴', exact: true });
  const slot = timeline.getByRole('button', { name: '空时段 15:10–16:30 · 未安排', exact: true });
  await slot.click();
  const create = page.getByRole('dialog', { name: '新增计划项' });
  const prefill = [await create.getByLabel('开始时刻').inputValue(), await create.getByLabel('结束时刻').inputValue()];
  const task = create.getByRole('combobox', { name: '任务', exact: true });
  const label = await task.getByRole('option', { name: new RegExp('^' + title) }).textContent();
  if (!label) throw new Error('未读到新增使用的任务');
  await task.selectOption({ label });
  const writes: [string, number, boolean][] = [];
  let savedId = '';
  await page.route(createPath, async route => {
    const actual = await route.fetch();
    if (!actual.ok()) throw new Error(await actual.text());
    savedId = (await actual.json()).data.planItemId;
    writes.push(['新增', actual.status(), !!route.request().headers()['idempotency-key']]);
    await route.abort('connectionreset');
  });
  await create.getByRole('button', { name: '新增', exact: true }).click();
  const createObservation = await create.getByText(/当前计划有 1 个相符的计划项/).textContent();
  const retainedTask = await task.inputValue();
  await create.getByRole('button', { name: '保留输入，继续编辑' }).click();
  await create.getByRole('button', { name: '取消', exact: true }).click();
  await create.getByRole('button', { name: '放弃修改', exact: true }).click();
  await create.waitFor({ state: 'hidden' });
  const capture = () => page.evaluate(() => new Promise<{ active: string; overflow: number; visible: boolean }>(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const active = document.activeElement;
      const focused = active?.querySelector('.day-timeline-title')?.textContent
        ?? active?.getAttribute('aria-label') ?? active?.textContent?.trim() ?? '';
      const bounds = active?.getBoundingClientRect();
      const scrollport = active?.closest('.day-drawer-scroll')?.getBoundingClientRect();
      resolve({ active: active === document.body ? 'BODY' : active?.matches('[role="dialog"]') ? 'DIALOG' : focused,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        visible: !!bounds && bounds.top >= (scrollport?.top ?? 0) && bounds.bottom <= (scrollport?.bottom ?? innerHeight) });
    }));
  }));
  const afterCreate = await capture();
  const stillSelected = await timeline.getByRole('button', { name: new RegExp(previous) }).getAttribute('aria-pressed');
  const added = timeline.getByRole('button', { name: new RegExp(title) });
  await added.click();
  const removePath = service.url + '/api/plan-items/' + savedId;
  await page.route(new RegExp(removePath + '\\?basePlanVersion='), async route => {
    const actual = await route.fetch();
    if (!actual.ok()) throw new Error(await actual.text());
    writes.push(['移除', actual.status(), !!route.request().headers()['idempotency-key']]);
    await route.abort('connectionreset');
  });
  await page.getByRole('button', { name: '更多操作', exact: true }).click();
  await page.getByRole('menuitem', { name: '删除计划项', exact: true }).click();
  const remove = page.getByRole('dialog', { name: '删除计划项' });
  await remove.getByRole('button', { name: '确认删除', exact: true }).click();
  const removedObservation = await remove.getByText(/当前业务状态已达到本次操作的目的/).textContent();
  await remove.getByRole('button', { name: '完成核实' }).click();
  await remove.waitFor({ state: 'hidden' });
  await page.getByRole('dialog', { name: '计划详情', exact: true }).waitFor({ state: 'hidden' });
  const afterRemove = await capture();
  const selectedAfterRemove = await page.locator('.day-formal-plan-item')
    .filter({ has: page.getByRole('button', { name: previous, exact: true }) }).getAttribute('data-selected');
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN');
  if (!csrf) throw new Error('没有取得 Web CSRF Cookie');
  const headers = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) };
  const current = (await (await page.request.get(dayPath, { headers })).json()).data as DayPlanVO;
  await openTimeline.click();
  await slot.waitFor();
  expect(JSON.stringify({ prefill, writes, createObservation, retainedTask: !!retainedTask,
    removedObservation, afterCreate, stillSelected, afterRemove, selectedAfterRemove,
    current: { version: current.formalPlan?.versionNo, itemCount: current.items.length,
      absent: !current.items.some(item => item.planItemId === savedId), slotRestored: await slot.count() },
  }, null, 2) + '\n').toMatchSnapshot('day-plan-lost-receipts.json');
});

test('已提交的时段调整后来被另端移除，业务读回区分历史与当前', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  seedReviewBoards((await service.readWorkspace()).database.path);
  const date = '2026-11-16';
  const day = service.url + '/api/days/' + date;
  await page.goto(service.url + '/day/' + date);
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN');
  if (!csrf) throw new Error('没有取得 Web CSRF Cookie');
  const headers = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) };
  const title = '整理面试笔记';
  const neighbor = '算法练习：二叉树遍历';
  const resource = service.url + '/api/plan-items/' + (await (await page.request.get(day, { headers })).json()).data.items
    .find((item: DayPlanVO['items'][number]) => item.title === title).planItemId;
  await page.getByRole('button', { name: title, exact: true }).click();
  await page.getByRole('button', { name: '修改计划时段', exact: true }).click();
  const form = page.getByRole('dialog', { name: '修改计划时段' });
  await form.getByLabel('开始时刻').fill(date + 'T16:40');
  await form.getByLabel('结束时刻').fill(date + 'T17:20');
  const results: number[] = [];
  const historyPages: boolean[] = [];
  await page.route(url => url.pathname === '/api/days/' + date + '/plan-versions', async route => {
    const url = new URL(route.request().url());
    historyPages.push(url.searchParams.has('before'));
    url.searchParams.set('limit', '1');
    await route.fulfill({ response: await page.request.get(url.toString(), { headers }) });
  });
  await page.route(resource, async route => {
    const saved = await route.fetch();
    if (!saved.ok()) throw new Error(await saved.text());
    const updated = (await saved.json()).data;
    const removed = await page.request.delete(resource + '?basePlanVersion=' + updated.planVersion, {
      headers: { ...headers, 'Idempotency-Key': 'another-window-removed-plan-item' },
    });
    if (!removed.ok()) throw new Error(await removed.text());
    results.push(saved.status(), removed.status());
    await route.abort('connectionreset');
  }, { times: 1 });
  await form.getByRole('button', { name: '保存', exact: true }).click();
  const observed = await form.getByText(/正式计划第 \d+ 版包含所填时段/).textContent();
  await form.getByRole('button', { name: '保留输入，继续编辑' }).click();
  await form.getByRole('button', { name: '取消', exact: true }).click();
  await form.getByRole('button', { name: '放弃修改', exact: true }).click();
  await form.waitFor({ state: 'hidden' });
  const settled = await page.evaluate(() => new Promise(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve({
      focus: document.activeElement === document.body ? 'BODY' : document.activeElement?.textContent?.trim(),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    })));
  }));
  const current = (await (await page.request.get(day, { headers })).json()).data as DayPlanVO;
  expect(JSON.stringify({ results, observed, historyPages,
    selected: await page.locator('.day-formal-plan-item')
      .filter({ has: page.getByRole('button', { name: neighbor, exact: true }) }).getAttribute('data-selected'),
    currentVersion: current.formalPlan?.versionNo, absent: !current.items.some(item => item.title === title), settled,
  }, null, 2) + '\n').toMatchSnapshot('day-plan-edit-later-removed.json');
});
