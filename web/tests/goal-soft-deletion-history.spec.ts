import { DatabaseSync } from 'node:sqlite';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import type { DayPlanVO, PlanVersionPageVO } from '../src/features/dayplan/types/dayplan';
import type { ExecutionSegmentVO } from '../src/features/execution/types/execution';
import type { StatsVO } from '../src/features/stats/types/stats';
import { goalTestSession } from './goal-detail-fixture';
import { test } from './isolated-server';

const legacyJar = process.env.PLANLOOM_TEST_LEGACY_JAR;
const date = '2026-11-20';
const dayPath = '/days/' + date;
const statsPath = '/stats?period=DAY&anchor=' + date;
const targetName = '旧目标的原名称';
const exclusiveName = '专属任务的原名称';
const publishedOnlyName = '仅有正式计划的任务';
const sharedName = '共享任务的原名称';
const retainedName = '已另行归属的任务';

test.use({ initialJar: legacyJar, initialClock: '2026-11-19T04:00:00Z' });

test('升级后可从 Web 删除有历史的目标并查看原计划、执行和投入，既有幂等请求仍可重放', async ({ page, service }, info) => {
  // 在旧版本通过设置页面建立 Web 会话，当前版本重启后再验证业务路由。
  const { data, request, mcp } = await goalTestSession(page, service, undefined, undefined, legacyJar ? '/settings' : '/day');
  const response = (reply: Awaited<ReturnType<typeof request>>) => [reply.status, reply.body.code];
  const targetInput = { name: targetName };
  const targetKey = 'legacy-create-target';
  const target = (await data('POST', '/goals', targetInput, mcp, targetKey)).goal.goal;
  const other = (await data('POST', '/goals', { name: '原共享归属' }, mcp)).goal.goal;
  const corrected = (await data('POST', '/goals', { name: '确认更正的归属' }, mcp)).goal.goal;
  const publishedOnly = (await data('POST', '/goals', { name: '仅有正式计划的目标' }, mcp)).goal.goal;
  const attributions = (...goals: { goalId: string }[]) => goals.map(({ goalId }) => ({ goalId }));
  const goalPath = '/goals/' + target.goalId;
  const preview = (path: string) => data('POST', path + '/deletion-preview');
  const deletePath = (path: string, baseVersion: number, previewBasis: string) =>
    path + '?' + new URLSearchParams({ baseVersion: String(baseVersion), previewBasis });

  const tags = (await data('GET', '/activity-tags')).items as { builtinCode: string; activityTagId: string }[];
  const activityTagId = tags.find(tag => tag.builtinCode === 'STUDY')!.activityTagId;
  const exclusiveInput = { name: exclusiveName, activityTagId, attributions: attributions(target) };
  const sharedInput = { name: sharedName, activityTagId, attributions: attributions(target, other, corrected) };
  const exclusiveKey = 'legacy-create-exclusive';
  const sharedKey = 'legacy-create-shared';
  const exclusive = (await data('POST', '/tasks', exclusiveInput, mcp, exclusiveKey)).taskId as string;
  const shared = (await data('POST', '/tasks', sharedInput, mcp, sharedKey)).taskId as string;
  const task = async (name: string, ...goals: { goalId: string }[]) =>
    (await data('POST', '/tasks', { name, activityTagId, attributions: attributions(...goals) }, mcp)).taskId as string;
  const retained = await task(retainedName, target);
  const only = await task(publishedOnlyName, publishedOnly);
  const originalIndependent = await task('既有独立任务', ...(legacyJar ? [] : [publishedOnly]));
  const detachGoal = (await data('POST', '/goals', { name: '旧规则解除归属的目标' }, mcp)).goal.goal;
  const detached = await task('旧规则留下的独立任务', detachGoal);
  // 正常回归也覆盖已解除归属的任务。提供 V8 包时，由旧删除流程真实解除归属。
  if (!legacyJar) {
    const legacy = new DatabaseSync((await service.readWorkspace()).database.path);
    try {
      legacy.exec('BEGIN');
      legacy.prepare('DELETE FROM task_goal_link WHERE task_id IN (?, ?)').run(originalIndependent, detached);
      legacy.prepare('DELETE FROM task_goal_period WHERE task_id IN (?, ?)').run(originalIndependent, detached);
      legacy.exec('COMMIT');
    } finally {
      legacy.close();
    }
  }
  const detachPath = '/goals/' + detachGoal.goalId;
  await data('DELETE', deletePath(detachPath, detachGoal.version, (await preview(detachPath)).previewBasis));

  const range = (from: string, to: string) => ({ start: { local: date + 'T' + from }, end: { local: date + 'T' + to } });
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '04:00', endTime: '04:00', activityTagId, fixedOccupied: false }], weekdayOverrides: [],
  });
  const items = [[exclusive, '09:00', '10:00'], [shared, '10:30', '11:30'], [only, '15:00', '16:00']]
    .map(([taskId, from, to]) => ({ kind: 'TASK', taskId, activityTagId,
      aiReason: taskId === exclusive ? '保留计划引用的安排理由。' : null, timeRange: range(from, to) }));
  if (legacyJar) {
    // 只有升级输入使用旧服务的草稿接口。
    const draft = await data('PUT', dayPath + '/draft', {
      draftId: null, baseDraftVersion: null, aiSummary: null, unscheduledTasks: [], items,
    }, mcp);
    await data('POST', '/drafts/' + draft.draftId + '/publish', { baseDraftVersion: draft.draftVersion });
  } else {
    await data('POST', dayPath + '/plan', { items }, mcp);
  }
  const initialDay: DayPlanVO = await data('GET', dayPath);
  const exclusiveItem = initialDay.items.find(item => item.task?.taskId === exclusive)!;
  const sharedItem = initialDay.items.find(item => item.task?.taskId === shared)!;
  const onlyItem = initialDay.items.find(item => item.task?.taskId === only)!;
  await service.setClock('2026-11-20T05:00:00Z');
  await data('PATCH', '/plan-items/' + onlyItem.planItemId, {
    basePlanVersion: onlyItem.planVersion, timeRange: range('15:30', '16:30'),
  });
  for (const [item, from, to] of [[exclusiveItem, '09:10', '09:30'], [sharedItem, '10:40', '11:10']] as const) {
    await data('POST', '/plan-items/' + item.planItemId + '/execution-segments', {
      baseVersion: 0, timeRange: range(from, to),
    });
  }
  for (const [name, taskId, from, to] of [
    ['专属任务补录', exclusive, '11:45', '11:55'], ['另行归属前补录', retained, '12:05', '12:20'],
    ['独立任务补录', originalIndependent, '12:25', '12:30'],
  ]) {
    await data('POST', dayPath + '/unplanned-activities', { name, taskId, activityTagId, timeRange: range(from, to) });
  }
  await service.setClock('2026-11-21T04:00:00Z');
  await data('PUT', '/tasks/' + retained + '/attributions', { baseVersion: 0, attributions: attributions(other) }, mcp);
  const correction = { baseVersion: 0, dateFrom: date, dateTo: date, fromGoalId: other.goalId, toGoalId: target.goalId };
  const corrections = '/tasks/' + shared + '/attribution-corrections';
  const correctionPreview = await data('POST', corrections + '/preview', correction);
  await data('POST', corrections, { ...correction, previewBasis: correctionPreview.previewBasis });

  async function history(headers?: Record<string, string>, includeVersions = true) {
    const day: DayPlanVO = await data('GET', dayPath, undefined, headers);
    const segments = (rows: ExecutionSegmentVO[]) => rows.map(row => [row.startedAt, row.endedAt, row.voided]);
    const planned = day.items.map(item => [item.title, item.task?.name, item.aiReason, item.plannedMinutes, item.execution.actualSeconds,
      segments(item.execution.segments)]);
    const unplanned = day.unplannedActivities.map(item => [item.name, item.task?.name, item.actualSeconds, segments(item.segments)]);
    const versions: PlanVersionPageVO | undefined = includeVersions ? await data('GET', dayPath + '/plan-versions') : undefined;
    return {
      day: [day.day.relation, day.day.planLayerFrozen, day.formalPlan?.versionNo, day.formalPlan?.versionCount], planned, unplanned,
      ...(versions && { versions: versions.items.map(version => [version.versionNo, version.isFinal,
        version.items.map(item => [item.title, item.timeRange.startAt, item.timeRange.endAt, item.aiReason])]) }),
    };
  }
  async function investment(headers?: Record<string, string>) {
    const all: StatsVO = await data('GET', statsPath, undefined, headers);
    const scope: StatsVO = await data('GET', statsPath + '&filter=' + target.goalId, undefined, headers);
    return {
      complete: all.range.complete,
      all: [all.measures.totalActualSeconds, all.measures.recordedSegmentCount, all.breakdown.overlapSeconds],
      categories: all.breakdown.items.map(item => [item.category.ref?.name, item.actualSeconds, item.category.ref?.deleted]),
      scoped: [scope.filter.ref?.name, scope.measures.totalActualSeconds, scope.filter.ref?.deleted],
    };
  }
  const before = { history: await history(), investment: await investment() };
  await service.restartInitialized();
  mcp.Authorization = 'Bearer ' + await service.mcpToken();
  const upgraded = { history: await history(), investment: await investment() };
  const impact = await preview(goalPath);
  const mcpPreview = await request('POST', goalPath + '/deletion-preview', undefined, mcp);
  const deletion = deletePath(goalPath, target.version, impact.previewBasis);
  const mcpDelete = await request('DELETE', deletion, undefined, mcp);
  expect(JSON.stringify({
    deletable: impact.deletable, blockers: impact.blockers.map((row: { kind: string }) => row.kind),
    exclusive: impact.exclusiveTasksToDelete.map((row: { name: string }) => row.name),
    shared: impact.tasksKeepingOtherGoals.map((row: { name: string }) => row.name),
    mcp: [response(mcpPreview), response(mcpDelete)],
  }, null, 2) + '\n').toMatchSnapshot('goal-soft-deletion-history-preview.json');

  await page.goto(service.url + goalPath);
  await page.getByRole('button', { name: '目标更多操作' }).click();
  await page.getByRole('menuitem', { name: '删除目标' }).click();
  const dialog = page.getByRole('alertdialog');
  const historyNotice = await dialog.getByText(/保留已有的日计划/).innerText();
  const taskImpact = await dialog.getByRole('region', { name: '专属任务及子任务' }).innerText();
  const confirmed = page.waitForResponse(reply => reply.request().method() === 'DELETE' && new URL(reply.url()).pathname === '/api' + goalPath);
  await dialog.getByRole('button', { name: '确认删除' }).click();
  const result = await confirmed;
  await page.waitForURL(/\/goals(?:\?|$)/);
  const deletedUrl = new URL(result.url());
  const deleteKey = (await result.request().allHeaders())['idempotency-key'];
  const retry = await request('DELETE', goalPath + deletedUrl.search, undefined, undefined, deleteKey);
  const onlyPath = '/goals/' + publishedOnly.goalId;
  const onlyPreview = await preview(onlyPath);
  const deletedOnly = await request('DELETE', deletePath(onlyPath, publishedOnly.version, onlyPreview.previewBasis));

  const originalShared = await request('POST', '/tasks', sharedInput, mcp, sharedKey);
  const currentShared = await data('GET', '/tasks/' + shared, undefined, mcp);
  const investmentAfterDeletion = await investment();
  await data('PUT', '/tasks/' + shared + '/attributions', {
    baseVersion: currentShared.task.version, attributions: attributions(corrected),
  }, mcp);
  const replay = [
    await request('POST', '/goals', targetInput, mcp, targetKey),
    await request('POST', '/tasks', exclusiveInput, mcp, exclusiveKey), originalShared,
  ].map(response);
  const current = await Promise.all([undefined, mcp].map(async headers => {
    const visibleTasks = (await data('GET', '/tasks?schedulable=true', undefined, headers)).items as { name: string }[];
    const visibleGoals = (await data('GET', '/goals', undefined, headers)).items as { name: string }[];
    return { tasks: visibleTasks.map(row => row.name).sort(), goals: visibleGoals.map(row => row.name).sort(),
      deleted: [response(await request('GET', goalPath, undefined, headers)),
        response(await request('GET', '/tasks/' + exclusive, undefined, headers))] };
  }));
  const independent = await Promise.all([originalIndependent, detached].map(id => data('GET', '/tasks/' + id, undefined, mcp)));
  const after = { history: await history(), investment: await investment() };
  const { versions: _formalVersions, ...dayWithFacts } = after.history;
  const mcpHistory = { history: await history(mcp, false), investment: await investment(mcp) };
  const stdio = new Client({ name: 'planloom-expect-test', version: '1.0.0' });
  let mcpTools;
  try {
    await stdio.connect(new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL('../../local/dist/planloom-mcp.js', import.meta.url))],
      env: { PLANLOOM_HOME: service.home },
    }));
    async function call<T>(name: string, args: Record<string, unknown>) {
      const result = await stdio.callTool({ name, arguments: args });
      if (result.isError) throw new Error(JSON.stringify(result.content));
      return result.structuredContent as T;
    }
    const [plan, stats, candidates, tools] = await Promise.all([
      call<DayPlanVO>('get_day_plan', { businessDate: date }),
      call<StatsVO>('get_stats', { period: 'DAY', anchor: date, filter: target.goalId }),
      call<{ items: { name: string }[] }>('list_tasks', { schedulable: true }),
      stdio.listTools(),
    ]);
    mcpTools = {
      historical: plan.items.map(item => item.title),
      stats: [stats.filter.ref?.name, stats.filter.ref?.deleted, stats.measures.totalActualSeconds],
      schedulable: candidates.items.map(item => item.name).sort(),
      goalDeletionTools: tools.tools.filter(tool => /delete_goal|goal_deletion/.test(tool.name)).map(tool => tool.name),
    };
  } finally {
    await stdio.close();
  }
  expect(JSON.stringify({
    before, after, mcpTools,
    sameAfterUpgrade: JSON.stringify(upgraded) === JSON.stringify(before),
    sameViaMcp: JSON.stringify(mcpHistory) === JSON.stringify({ history: dayWithFacts, investment: after.investment }),
    sameAfterReattribution: JSON.stringify(investmentAfterDeletion) === JSON.stringify(after.investment),
    removal: [result.status(), (await result.json()).code, response(retry), onlyPreview.deletable, response(deletedOnly)],
    current, replay, sameShared: originalShared.body.data?.taskId === shared,
    sharedAttribution: currentShared.attributions.map((row: { goal: { name: string } }) => row.goal.name).sort(),
    independent: independent.map(item => [item.task.name, item.attributions.length]),
  }, null, 2) + '\n').toMatchSnapshot('goal-soft-deletion-history-http.json');

  await page.goto(service.url + '/day/' + date);
  await page.getByRole('button', { name: '版本历史', exact: true }).click();
  const versions = page.getByRole('region', { name: '版本历史' });
  await versions.getByRole('article').filter({ hasText: '第 1 版' }).getByText(/^查看完整计划/).click();
  const plan = await versions.locator('details[open] li').allTextContents();
  const linkedRecord = await page.getByText('关联任务：' + exclusiveName, { exact: false }).innerText();
  const dayOverflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await page.getByRole('link', { name: '统计', exact: true }).click();
  await page.waitForURL(/\/stats(?:\?|$)/);
  await page.goto(service.url + statsPath);
  const breakdown = page.getByRole('region', { name: '分类投入' });
  const group = await breakdown.getByRole('listitem').filter({ hasText: targetName }).innerText();
  const scope = page.getByRole('button', { name: '统计范围' });
  await scope.click();
  const deletedOption = page.getByRole('button', { name: targetName + '（已删除）', exact: true });
  const label = await deletedOption.innerText();
  const activeScope = await page.getByRole('button', { name: '确认更正的归属', exact: true }).innerText();
  await deletedOption.click();
  await scope.getByText(targetName, { exact: true }).waitFor();
  await page.reload();
  await scope.getByText(targetName, { exact: true }).waitFor();
  const scopedKpi = await page.getByRole('term').filter({ hasText: '总实际投入' }).locator('..').innerText();
  const statsOverflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const reloaded = await scope.innerText();
  const screenshot = info.outputPath('historical-goal-stats.png');
  await page.screenshot({ path: screenshot, animations: 'disabled' });
  await info.attach('已删除目标的历史统计', { path: screenshot, contentType: 'image/png' });
  // 本地自然日已进入 22 日，升级前的 04:00 日界仍使首页进入 21 日。
  await service.setClock('2026-11-21T17:00:00Z');
  await page.goto(service.url);
  await page.getByRole('heading', { name: '21日 星期六', exact: true }).waitFor();
  const home = new URL(page.url()).pathname;
  expect(JSON.stringify({ home, historyNotice, taskImpact, plan, linkedRecord, dayOverflow,
    group: group.split('\n'), label, activeScope, reloaded, scopedKpi, statsOverflow }, null, 2) + '\n')
    .toMatchSnapshot('goal-soft-deletion-history-browser.json');
});
