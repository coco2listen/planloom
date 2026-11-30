import { expect, type Locator, type Page, type TestInfo } from '@playwright/test';
import type { GoalList } from '../src/features/goal/types/goal';
import { goalTestSession } from './goal-detail-fixture';
import { test } from './isolated-server';

const actionTimeout = 4_000;
const viewports = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }, { width: 390, height: 768 }];

async function capture(page: Page, element: Locator, label: string, info: TestInfo) {
  const layouts = [];
  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    await page.evaluate(() => document.fonts.ready);
    const path = info.outputPath(label + '-' + viewport.width + '.png');
    await page.screenshot({ path, animations: 'disabled' });
    await info.attach(label + '-' + viewport.width, {
      path, contentType: 'image/png',
    });
    layouts.push(await element.evaluate(node => ({
      viewport: window.innerWidth,
      overflow: [document.documentElement.scrollWidth - document.documentElement.clientWidth,
        node.scrollWidth - node.clientWidth],
    })));
  }
  await page.setViewportSize(viewports[0]);
  return layouts;
}

async function activeLabel(page: Page) {
  return page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    return document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent;
  });
}

async function openGoalDeletion(page: Page) {
  await page.getByRole('button', { name: '目标更多操作' }).click();
  await page.getByRole('menuitem', { name: '删除目标' }).click();
  return page.getByRole('alertdialog');
}

test('阶段删除阻断可核对和返回，成功删除阶段与里程碑后详情更新路线、进度和历史', async ({ page, service }, info) => {
  const { createGoal, createTask, data, mcp, preview } = await goalTestSession(page, service);
  const { goal, phases } = (await createGoal({
    name: 'Java 后端',
    phases: [
      { clientRef: 'project', name: '项目实践', exitConditions: [{ content: '接口实现' }] },
      { clientRef: 'interview', name: '求职冲刺', predecessorRefs: ['project'] },
    ],
    milestones: [
      { clientRef: 'mysql', name: '完成 MySQL 面试题', conditions: [{ content: '完成练习' }] },
      { clientRef: 'java', name: '通过 Java 面试' },
    ],
  })).goal;
  const { goalId } = goal;
  for (const name of ['实现订单接口', '编写订单服务单元测试', '订单服务接口文档']) {
    await createTask({ name, attributions: [{ goalId, phaseId: phases[0].phaseId }] });
  }
  await data('PUT', '/outcome-conditions/' + phases[0].exitConditions[0].conditionId + '/evidence',
    { baseVersion: 0, content: '接口已验证' });
  await data('POST', '/decisions', {
    question: '何时投递简历', status: 'CONFIRMED', conclusion: '完成 MySQL 面试题后再开始投递简历。',
  }, mcp);

  const path = '/goals/' + goalId;
  await page.goto(service.url + path);
  async function readHistory(pattern: RegExp) {
    await page.getByRole('button', { name: '变更历史', exact: true }).click();
    const history = page.getByRole('dialog', { name: '变更历史' });
    const line = await history.getByText(pattern).first().textContent();
    await history.getByRole('button', { name: '关闭', exact: true }).click();
    return line;
  }
  async function openPhaseDeletion(name: string) {
    await page.getByRole('button', { name: new RegExp(name) }).click();
    await page.getByRole('button', { name: '永久删除阶段「' + name + '」' }).click();
    return page.getByRole('alertdialog');
  }

  const blocked = await openPhaseDeletion('项目实践');
  const blockers = blocked.getByRole('region', { name: '阻断删除' });
  await blockers.waitFor({ timeout: actionTimeout });
  await blockers.getByRole('button', { name: /任务归属/ }).click();
  const blockerDetails = await blockers.textContent();
  const blockedActions = await blocked.getByRole('button').allTextContents();
  const blockedLayout = await capture(page, blocked, 'X1 阶段删除受阻', info);
  await blocked.getByRole('button', { name: '关闭', exact: true }).click();
  await blocked.waitFor({ state: 'hidden' });
  const phaseRestored = await activeLabel(page);
  await page.getByRole('dialog', { name: '项目实践' }).getByRole('button', { name: '关闭' }).click();

  const phase = await openPhaseDeletion('求职冲刺');
  await phase.getByRole('button', { name: /将删除 1 条先后关系/ }).click();
  await phase.getByText('项目实践 → 求职冲刺').waitFor();
  const phaseLayout = await capture(page, phase, 'X2 阶段删除范围', info);
  await phase.getByRole('button', { name: '永久删除', exact: true }).click();
  const phaseNotice = page.getByRole('status').filter({ hasText: '已永久删除阶段' });
  const phaseResult = await phaseNotice.textContent();
  await page.getByRole('button', { name: /求职冲刺/ }).waitFor({ state: 'hidden' });
  const phaseResultLayout = await capture(page, page.getByRole('main'), 'X3 阶段删除结果', info);
  const phaseHistory = await readHistory(/永久删除阶段「已删除的阶段」/);

  const duplicateProgress = await page.getByRole('progressbar', { name: '里程碑达成', exact: true }).count();
  const progress = async () => {
    const { items }: GoalList = await data('GET', '/goals');
    const goal = items.find(item => path === '/goals/' + item.goalId);
    if (!goal) throw new Error('目标列表未返回当前目标');
    const { done, total } = goal.milestones;
    return done + ' / ' + total;
  };
  const before = await progress();
  const milestoneEntry = page.getByRole('button', { name: '里程碑「完成 MySQL 面试题」更多操作' });
  await milestoneEntry.click();
  await page.getByRole('menuitem', { name: '永久删除' }).click();
  const milestone = page.getByRole('alertdialog', { name: '永久删除里程碑「完成 MySQL 面试题」？' });
  const disclosure = milestone.getByRole('button', { name: /1 处可能残留的文字/ });
  await disclosure.waitFor();
  const snippet = milestone.getByText('「完成 MySQL 面试题后再开始投递简历。」', { exact: true });
  const beforeExpand = await snippet.count();
  await disclosure.click();
  const match = await snippet.textContent();
  const note = await milestone.getByText(/按名称匹配/).textContent();
  const milestoneLayout = await capture(page, milestone, 'X5 里程碑删除范围', info);
  await page.keyboard.press('Escape');
  await milestone.waitFor({ state: 'hidden' });
  const milestoneRestored = await activeLabel(page);
  await milestoneEntry.click();
  await page.getByRole('menuitem', { name: '永久删除' }).click();
  await milestone.getByRole('button', { name: '永久删除', exact: true }).click();
  const milestoneResult = await page.getByRole('status').filter({ hasText: '已永久删除里程碑' }).textContent();
  await milestoneEntry.waitFor({ state: 'hidden' });
  const after = await progress();
  const deletedFocus = await activeLabel(page);
  const milestoneResultLayout = await capture(page, page.getByRole('main'), 'X13 里程碑删除结果', info);
  const milestoneHistory = await readHistory(/永久删除里程碑「已删除的里程碑」/);
  const stayedOnDetail = new URL(page.url()).pathname === path;

  const goalBlocked = page.getByRole('alertdialog', { name: '不能删除目标「Java 后端」' });
  let goalBlockLayout: Awaited<ReturnType<typeof capture>> | undefined;
  async function readBlockedSuggestion(visual = false) {
    await openGoalDeletion(page);
    await goalBlocked.waitFor();
    const suggestion = await goalBlocked.getByText(/^可(先取消目标，再归档|归档此目标)。$/).allTextContents();
    if (visual) goalBlockLayout = await capture(page, goalBlocked, 'X6 目标删除受阻', info);
    await goalBlocked.getByRole('button', { name: '关闭', exact: true }).click();
    return suggestion;
  }
  const activeSuggestion = await readBlockedSuggestion(true);
  const version = (await data('GET', path)).goal.version;
  const completion = await preview(path, version);
  await data('POST', path + '/complete', { baseVersion: version, previewBasis: completion.previewBasis });
  await page.reload();
  const completedSuggestion = await readBlockedSuggestion();
  const completedVersion = (await data('GET', path)).goal.version;
  await data('POST', path + '/archive', { baseVersion: completedVersion });
  await page.reload();
  const archivedSuggestion = await readBlockedSuggestion();

  expect(JSON.stringify({ blockerDetails, blockedActions, blockedLayout, phaseRestored,
    phaseLayout, phaseResult, phaseResultLayout, phaseHistory, beforeExpand, match, note, milestoneLayout, milestoneRestored,
    milestoneResult, milestoneResultLayout, duplicateProgress, progress: [before, after], milestoneHistory, stayedOnDetail, deletedFocus,
    goalBlockLayout, blockedSuggestions: [activeSuggestion, completedSuggestion, archivedSuggestion] },
    null, 2) + '\n').toMatchSnapshot('goal-deletion-browser.json');
});

test('删除范围过期时重新核对，失败保留对象，丢失成功响应先读回后重放原请求', async ({ page, service }, info) => {
  const { createGoal, createTask, data } = await goalTestSession(page, service);
  const goal = (await createGoal({ name: '临时练习目标' })).goal.goal;
  const path = '/goals/' + goal.goalId;
  await page.goto(service.url + path);
  const dialog = await openGoalDeletion(page);
  const confirm = dialog.getByRole('button', { name: '确认删除', exact: true });
  await confirm.waitFor({ timeout: actionTimeout });
  await createTask({ name: '浏览器打开预览后关联的任务', attributions: [{ goalId: goal.goalId }] });
  await confirm.click();
  const expired = page.getByRole('alertdialog', { name: '删除范围有变动' });
  await expired.waitFor();
  const staleActions = await expired.getByRole('button').allTextContents();
  const staleLayout = await capture(page, expired, 'X10 预览过期', info);
  await expired.getByRole('button', { name: '刷新预览' }).click();
  const newImpact = await dialog.getByText('浏览器打开预览后关联的任务', { exact: true }).textContent();

  const original: { key: string | undefined; search: string }[] = [];
  await page.route('**/api' + path + '?*', async route => {
    const req = route.request();
    original.push({ key: req.headers()['idempotency-key'], search: new URL(req.url()).search });
    if (original.length === 1) {
      await route.fulfill({ status: 503, contentType: 'application/problem+json', json: {
        type: 'urn:planloom:problem:sqlite-busy', status: 503, code: 'SQLITE_BUSY', title: '暂时无法删除', detail: '业务数据正在写入，请稍后重试。',
      } });
    } else if (original.length === 2) {
      const committed = await route.fetch();
      if (!committed.ok()) throw new Error(await committed.text());
      await route.fulfill({ response: committed, contentType: 'text/plain', body: '响应丢失' });
    } else {
      await route.continue();
    }
  });
  await confirm.click();
  const failure = page.getByRole('alertdialog', { name: '删除未完成' });
  const error = await failure.getByRole('alert').textContent();
  const retained = (await data('GET', path)).goal.name;
  const failedLayout = await capture(page, failure, 'X11 删除失败', info);
  await failure.getByRole('button', { name: '重试' }).click();
  const uncertain = page.getByRole('alertdialog', { name: '删除结果待核实' });
  await uncertain.waitFor();
  const uncertaintyActions = await uncertain.getByRole('button').allTextContents();
  await uncertain.getByRole('button', { name: '重新读取' }).click();
  const readBack = await uncertain.getByRole('status').filter({ hasText: '当前已找不到对象' }).textContent();
  const beforeReplay = new URL(page.url()).pathname === path;
  await uncertain.getByRole('button', { name: '按原请求重试' }).click();
  const feedback = await page.getByRole('status').filter({ hasText: '已删除目标「临时练习目标」' }).textContent();
  const destination = new URL(page.url()).pathname;
  const replay = original.map(item => ({
    sameKey: item.key === original[0]?.key,
    sameParameters: item.search === original[0]?.search,
  }));

  const removedElsewhere = (await createGoal({ name: '另一窗口删除的目标' })).goal.goal;
  const removedPath = '/goals/' + removedElsewhere.goalId;
  await page.goto(service.url + removedPath);
  const competingDialog = await openGoalDeletion(page);
  const competingConfirm = competingDialog.getByRole('button', { name: '确认删除', exact: true });
  await competingConfirm.waitFor();
  const basis = await data('POST', removedPath + '/deletion-preview');
  await data('DELETE', removedPath + '?' + new URLSearchParams({ baseVersion: '0', previewBasis: basis.previewBasis }));
  await competingConfirm.click();
  const competingFailure = page.getByRole('alertdialog', { name: '删除未完成' });
  const competingResult = {
    message: await competingFailure.getByRole('alert').textContent(),
    actions: await competingFailure.getByRole('button').allTextContents(),
    stayedOnDetail: new URL(page.url()).pathname === removedPath,
    successAnnouncements: await page.getByRole('status').filter({ hasText: '已删除目标' }).count(),
  };

  expect(JSON.stringify({ staleActions, staleLayout, newImpact, error, retained, failedLayout,
    uncertaintyActions, readBack, beforeReplay, feedback, destination, replay, competingResult }, null, 2) + '\n')
    .toMatchSnapshot('goal-deletion-recovery-browser.json');
});

test('预览响应丢失时只提示重试预览，重新取得范围后才可确认删除', async ({ page, service }, info) => {
  const { createGoal, data } = await goalTestSession(page, service);
  const goal = (await createGoal({ name: '等待删除预览的目标' })).goal.goal;
  const path = '/goals/' + goal.goalId;
  await page.goto(service.url + path);

  let previewRequests = 0;
  let deleteRequests = 0;
  page.on('request', request => {
    if (request.method() === 'DELETE' && new URL(request.url()).pathname === '/api' + path) deleteRequests++;
  });
  await page.route('**/api' + path + '/deletion-preview', async route => {
    if (++previewRequests === 1) {
      const received = await route.fetch();
      if (!received.ok()) throw new Error(await received.text());
      await route.abort('connectionreset');
    } else {
      await route.continue();
    }
  });

  const dialog = await openGoalDeletion(page);
  const message = await dialog.getByRole('alert').textContent();
  const failed = {
    title: await dialog.locator('[data-slot="alert-dialog-title"]').textContent(),
    message,
    actions: await dialog.getByRole('button').allTextContents(),
  };
  await capture(page, dialog, '预览响应丢失', info);
  await dialog.getByRole('button', { name: '重试预览' }).click();
  const preview = await dialog.getByRole('region', { name: '移出当前工作' }).textContent();
  const retryActions = await dialog.getByRole('button').allTextContents();
  const retained = (await data('GET', path)).goal.name;

  expect(JSON.stringify({ failed, preview, retryActions, retained, previewRequests, deleteRequests }, null, 2) + '\n')
    .toMatchSnapshot('goal-deletion-preview-recovery-browser.json');
});

test('删除预览定位外部依赖与待执行草稿，处理引用后刷新才恢复确认', async ({ page, service }, info) => {
  const { createGoal, createTask, data, mcp } = await goalTestSession(page, service);
  const goal = (await createGoal({ name: '移除实验目标' })).goal.goal;
  const other = (await createGoal({ name: '保留实验目标' })).goal.goal;
  const path = '/goals/' + goal.goalId;
  const study = (await data('GET', '/activity-tags')).items.find((tag: { builtinCode: string }) => tag.builtinCode === 'STUDY').activityTagId;
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '04:00', endTime: '04:00', activityTagId: study, fixedOccupied: false }], weekdayOverrides: [],
  });
  const root = await createTask({ name: '实验根任务', attributions: [{ goalId: goal.goalId }], activityTagId: study });
  const child = await createTask({ name: '实验子任务', parentTaskId: root, activityTagId: study });
  const source = await createTask({ name: '外部验证任务', attributions: [{ goalId: other.goalId }],
    dependencies: [{ dependsOnTaskId: child }] });
  await page.goto(service.url + path);
  const dialog = await openGoalDeletion(page);
  const blocked = dialog.getByRole('region', { name: '阻断删除' });
  const refresh = dialog.getByRole('button', { name: '刷新预览', exact: true });
  const confirm = dialog.getByRole('button', { name: '确认删除', exact: true });
  await blocked.getByRole('button', { name: /外部任务的强制依赖/ }).click({ timeout: actionTimeout });
  const dependency = await blocked.innerText();
  const dependencyActions = await dialog.locator('footer').getByRole('button').allTextContents();
  const dependencyLayout = await capture(page, dialog, '外部依赖阻断', info);
  async function openReference(name: string) {
    const [reference] = await Promise.all([
      page.waitForEvent('popup'), blocked.getByRole('link', { name, exact: true }).click(),
    ]);
    return reference;
  }
  const task = await openReference('外部验证任务');
  const referencedChild = await task.getByRole('link', { name: /实验子任务/ }).textContent();
  const taskPath = new URL(task.url()).pathname === '/tasks/' + source;
  await task.close();
  await data('PATCH', '/tasks/' + source, { baseVersion: 0, dependencies: [] }, mcp);
  await refresh.click();
  await confirm.waitFor();
  const afterDependency = await blocked.count();

  const date = '2026-11-20';
  await data('PUT', '/days/' + date + '/draft', { draftId: null, baseDraftVersion: null, aiSummary: null,
    items: [{ kind: 'TASK', taskId: child, activityTagId: study, aiReason: null, timeRange: {
      start: { local: date + 'T09:00' }, end: { local: date + 'T10:00' },
    } }], unscheduledTasks: [],
  }, mcp);
  await confirm.click();
  const stale = await dialog.getByRole('alert').innerText();
  const staleActions = await dialog.locator('footer').getByRole('button').allTextContents();
  await refresh.click();
  await blocked.getByRole('button', { name: /待执行草稿引用/ }).click();
  const draftBlock = await blocked.innerText();
  const draftLayout = await capture(page, dialog, '待执行草稿阻断', info);
  const draft = await openReference(date + ' 草稿');
  await draft.getByRole('button', { name: '删除实验子任务', exact: true }).click();
  const draftPath = new URL(draft.url()).pathname;
  await draft.getByRole('dialog', { name: '删除草稿计划项' }).getByRole('button', { name: '确认删除' }).click();
  const afterDraftEdit = await draft.getByText('草稿还没有计划项。', { exact: true }).textContent();
  await draft.close();
  await refresh.click();
  await confirm.waitFor();
  const afterDraft = { blockers: await blocked.count(), confirm: await confirm.innerText(),
    goalStillPresent: (await data('GET', path)).goal.name };

  expect(JSON.stringify({ dependency, dependencyActions, dependencyLayout, taskPath, referencedChild, afterDependency,
    stale, staleActions, draftBlock, draftLayout, draftPath, afterDraftEdit, afterDraft }, null, 2) + '\n')
    .toMatchSnapshot('goal-deletion-active-references-browser.json');
});
