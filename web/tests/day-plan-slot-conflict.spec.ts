import { expect } from '@playwright/test';
import type { DayPlanVO } from '../src/features/dayplan/types/dayplan';
import { seedReviewBoards } from './day-review-fixture';
import { prepareWorkspace, test } from './isolated-server';

test.use({ initialClock: '2026-11-16T14:25:00Z' });

test('正式计划时段冲突保留输入并以业务时间显示原请求和另端当前值', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  seedReviewBoards((await service.readWorkspace()).database.path);
  const date = '2026-11-16';
  const day = '/api/days/' + date;
  const task = '整理面试笔记';
  const other = await page.context().browser()!.newContext();
  try {
    await (await other.newPage()).goto(service.url + '/day/' + date);
    const csrf = (await other.cookies()).find(cookie => cookie.name === 'XSRF-TOKEN');
    if (!csrf) throw new Error('第二窗口没有取得 Web CSRF Cookie');
    const headers = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) };
    const read = async () => {
      const response = await other.request.get(service.url + day, { headers });
      if (!response.ok()) throw new Error('读取正式计划失败：' + response.status());
      return (await response.json()).data as DayPlanVO;
    };
    const current = await read();
    const item = current.items.find(row => row.title === task)!;
    const resource = '/api/plan-items/' + item.planItemId;
    await page.goto(service.url + '/day/' + date);
    await page.getByRole('button', { name: task, exact: true }).click();
    await page.getByRole('button', { name: '修改计划时段', exact: true }).click();
    const form = page.getByRole('dialog', { name: '修改计划时段', exact: true });
    const start = form.getByLabel('开始时刻', { exact: true });
    const end = form.getByLabel('结束时刻', { exact: true });
    await start.fill(date + 'T16:40');
    await end.fill(date + 'T17:20');
    const changed = await other.request.patch(service.url + resource, {
      headers: { ...headers, 'Idempotency-Key': 'other-plan-slot' },
      data: { basePlanVersion: item.planVersion, timeRange: {
        start: { local: date + 'T16:35' }, end: { local: date + 'T17:15' },
      } },
    });
    const save = form.getByRole('button', { name: '保存', exact: true });
    const first = page.waitForResponse(response => response.url().endsWith(resource) && response.request().method() === 'PATCH');
    await save.click();
    const firstStatus = (await first).status();
    const error = form.getByRole('alert');
    await error.waitFor();
    const currentChoice = error.getByRole('button', { name: '使用当前值', exact: true });
    const myChoice = error.getByRole('button', { name: '保留我的修改', exact: true });
    const message = await error.innerText();
    const conflict = {
      local: [await start.inputValue(), await end.inputValue()],
      domainName: message.includes('计划时段'),
      currentTime: /16:35.*17:15/.test(message), myTime: /16:40.*17:20/.test(message),
      choices: [await currentChoice.textContent(), await myChoice.textContent()],
    };
    await myChoice.click();
    await error.waitFor({ state: 'hidden' });
    const retry = page.waitForResponse(response => response.url().endsWith(resource) && response.request().method() === 'PATCH');
    await save.click();
    const retryStatus = (await retry).status();
    await form.waitFor({ state: 'hidden' });
    const updated = (await read()).items.find(row => row.planItemId === item.planItemId)!;
    expect(JSON.stringify({ external: changed.status(), firstStatus, conflict, retryStatus,
      updated: [updated.timeRange.startAt, updated.timeRange.endAt],
    }, null, 2) + '\n').toMatchSnapshot('day-plan-time-conflict.json');
  } finally { await other.close(); }
});

test('另一次请求保存相同时段时仍保留待核实请求，原请求重试遵循同字段冲突规则', async ({ page, service }) => {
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
  const first: { key?: string; body?: unknown; parallel?: number } = {};
  await page.route(resource, async route => {
    first.key = route.request().headers()['idempotency-key'];
    first.body = route.request().postDataJSON();
    const parallel = await page.request.patch(resource, {
      headers: { ...headers, 'Idempotency-Key': 'another-window-same-value' }, data: first.body,
    });
    first.parallel = parallel.status();
    await route.abort('connectionreset');
  }, { times: 1 });
  const reads: { status: number; originalKey: boolean; originalBody: boolean; result: unknown }[] = [];
  await page.route(resource + '/update/result', async route => {
    const response = await route.fetch();
    reads.push({ status: response.status(), originalKey: route.request().headers()['idempotency-key'] === first.key,
      originalBody: JSON.stringify(route.request().postDataJSON()) === JSON.stringify(first.body), result: (await response.json()).data });
    await route.fulfill({ response });
  });
  await form.getByRole('button', { name: '保存', exact: true }).click();
  const readBack = form.getByRole('button', { name: '已读取，可手动重试', exact: true });
  await readBack.waitFor();
  const uncertain = await form.getByRole('alert').innerText();
  const retry = page.waitForResponse(response => response.url() === resource && response.request().method() === 'PATCH');
  await form.getByRole('button', { name: '按原请求重试', exact: true }).click();
  const saved = await retry;
  const problem = (await saved.json()).code;
  await form.getByRole('button', { name: '使用当前值', exact: true }).click();
  await form.waitFor({ state: 'hidden' });
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  const current = await read();
  expect(JSON.stringify({ parallel: first.parallel, reads, uncertain: uncertain.includes('结果待核实'), retry: saved.status(), problem,
    sameKey: saved.request().headers()['idempotency-key'] === first.key,
    sameBody: JSON.stringify(saved.request().postDataJSON()) === JSON.stringify(first.body),
    versions: [initial.formalPlan?.versionNo, current.formalPlan?.versionNo],
    selected: await itemRow.getAttribute('data-selected'), focused: await edit.evaluate(node => node === document.activeElement),
  }, null, 2) + '\n').toMatchSnapshot('day-plan-same-value-retry.json');
});

test('窄屏从空时段新增和移除计划项时，丢回执可以收敛并恢复附近焦点', async ({ page, service }) => {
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
  const observed: { phase: string; status: number; resultMatches: boolean; originalKey: boolean; originalBody: boolean }[] = [];
  let savedId = '';
  let originalCreateKey = '';
  let originalCreateBody: unknown;
  let originalDeleteKey = '';
  let deletedVersion = '';
  await page.route(createPath, async route => {
    originalCreateKey = route.request().headers()['idempotency-key'];
    originalCreateBody = route.request().postDataJSON();
    const actual = await route.fetch();
    if (!actual.ok()) throw new Error(await actual.text());
    savedId = (await actual.json()).data.planItemId;
    await route.abort('connectionreset');
  }, { times: 1 });
  await page.route(createPath + '/result', async route => {
    const result = await route.fetch();
    const data = (await result.json()).data;
    observed.push({ phase: '新增', status: result.status(), resultMatches: data?.planItemId === savedId,
      originalKey: route.request().headers()['idempotency-key'] === originalCreateKey,
      originalBody: JSON.stringify(route.request().postDataJSON()) === JSON.stringify(originalCreateBody) });
    await route.fulfill({ response: result });
  });
  await create.getByRole('button', { name: '新增', exact: true }).click();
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
    originalDeleteKey = route.request().headers()['idempotency-key'];
    deletedVersion = new URL(route.request().url()).searchParams.get('basePlanVersion') ?? '';
    const actual = await route.fetch();
    if (!actual.ok()) throw new Error(await actual.text());
    await route.abort('connectionreset');
  }, { times: 1 });
  await page.route(new RegExp(removePath + '/delete/result\\?basePlanVersion='), async route => {
    const result = await route.fetch();
    const data = (await result.json()).data;
    observed.push({ phase: '移除', status: result.status(), resultMatches: data?.planItemId === savedId,
      originalKey: route.request().headers()['idempotency-key'] === originalDeleteKey,
      originalBody: new URL(route.request().url()).searchParams.get('basePlanVersion') === deletedVersion });
    await route.fulfill({ response: result });
  });
  await page.getByRole('button', { name: '更多操作', exact: true }).click();
  await page.getByRole('menuitem', { name: '删除计划项', exact: true }).click();
  const remove = page.getByRole('dialog', { name: '删除计划项' });
  await remove.getByRole('button', { name: '确认删除', exact: true }).click();
  await remove.waitFor({ state: 'hidden' });
  await page.getByRole('dialog', { name: '计划详情', exact: true }).waitFor({ state: 'hidden' });
  const afterRemove = await capture();
  const selectedAfterRemove = await page.locator('.day-formal-plan-item')
    .filter({ has: page.getByRole('button', { name: previous, exact: true }) }).getAttribute('data-selected');
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN');
  if (!csrf) throw new Error('没有取得 Web CSRF Cookie');
  const headers = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) };
  const remembered = await page.request.post(createPath + '/result', {
    headers: { ...headers, 'Idempotency-Key': originalCreateKey }, data: originalCreateBody,
  });
  const mismatch = await page.request.post(removePath + '/delete/result?basePlanVersion=' + (Number(deletedVersion) + 1), {
    headers: { ...headers, 'Idempotency-Key': originalDeleteKey },
  });
  const current = (await (await page.request.get(dayPath, { headers })).json()).data as DayPlanVO;
  await openTimeline.click();
  await slot.waitFor();
  expect(JSON.stringify({ prefill, observed, afterCreate, stillSelected, afterRemove, selectedAfterRemove,
    recordedAfterRemoval: { status: remembered.status(), originalItem: (await remembered.json()).data?.planItemId === savedId },
    wrongVersion: { status: mismatch.status(), code: (await mismatch.json()).code },
    current: { version: current.formalPlan?.versionNo, itemCount: current.items.length,
      absent: !current.items.some(item => item.planItemId === savedId), slotRestored: await slot.count() },
  }, null, 2) + '\n').toMatchSnapshot('day-plan-lost-receipts.json');
});

test('已提交的时段调整后来被另端移除，读回原操作且跟随当前相邻行', async ({ page, service }) => {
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
  const result = page.waitForResponse(resource + '/update/result');
  await form.getByRole('button', { name: '保存', exact: true }).click();
  const verified = await result;
  const receipt = (await verified.json()).data;
  await form.waitFor({ state: 'hidden' });
  const settled = await page.evaluate(() => new Promise(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve({
      focus: document.activeElement === document.body ? 'BODY' : document.activeElement?.textContent?.trim(),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    })));
  }));
  const current = (await (await page.request.get(day, { headers })).json()).data as DayPlanVO;
  expect(JSON.stringify({ results, verified: [verified.status(), resource.endsWith('/' + receipt.planItemId)],
    selected: await page.locator('.day-formal-plan-item')
      .filter({ has: page.getByRole('button', { name: neighbor, exact: true }) }).getAttribute('data-selected'),
    currentVersion: current.formalPlan?.versionNo, absent: !current.items.some(item => item.title === title), settled,
  }, null, 2) + '\n').toMatchSnapshot('day-plan-edit-later-removed.json');
});
