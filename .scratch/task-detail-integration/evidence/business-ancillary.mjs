import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { chromium, expect } from '/Users/silas/workspace/planloom/web/node_modules/@playwright/test/index.mjs';
import { isolatedSession, setClock } from '/Users/silas/workspace/frontend-lab/previews/planloom-task-detail/fixture/isolated-service.mjs';

const [metadata] = process.argv.slice(2);
const api = await isolatedSession(metadata);
const home = 'http://127.0.0.1:43223';
const date = '2026-11-28';
const output = '/Users/silas/workspace/planloom/.scratch/task-detail-integration/evidence/business-ancillary';
await mkdir(output, { recursive: true });
const { items: tags } = await api.read('/activity-tags');
const { activityTagId } = tags.find(tag => tag.builtinCode === 'STUDY');
const task = async (name, fields = {}) => (await api.mcp('POST', '/tasks', { name, activityTagId, ...fields })).taskId;
const goal = async name => (await api.mcp('POST', '/goals', { name })).goal.goal.goalId;
const [fromGoalId, toGoalId] = await Promise.all([goal('附属验收原目标'), goal('附属验收新目标')]);
const main = await task('附属流程业务验收', {
  needsReview: true, completionCriteria: '核对样本并写入结果', attributions: [{ goalId: fromGoalId }, { goalId: toGoalId }],
});
const mainPath = '/tasks/' + main;
const detail = () => api.read(mainPath);
const disposable = await task('工作台附属流程删除夹具');
const blocked = await task('工作台附属流程删除阻塞夹具');
await task('工作台附属流程保留子任务', { parentTaskId: blocked });
const day = await api.read('/days/' + date);
const occupied = day.unplannedActivities.flatMap(row => row.segments)
  .concat(day.items.flatMap(row => row.execution.segments))
  .filter(segment => !segment.voided);
const initialClock = JSON.parse(await readFile(join(api.app, 'test-clock.json'), 'utf8'));
const startClock = Date.parse(initialClock.instant) + 60_000;
const candidate = Array.from({ length: 22 }, (_, index) => startClock + 600_000 * index).find(start =>
  occupied.every(segment => Date.parse(segment.endedAt) <= start ||
    Date.parse(segment.startedAt) >= start + 600_000));
assert(candidate, '须有十分钟可用的隔离验收时间。');
const local = time => new Date(time + 8 * 3_600_000).toISOString().slice(0, 16);
// A historical assignment is effective at the segment start. The clock only moves forward.
const observationClock = candidate + 660_000;
assert.equal(local(observationClock).slice(0, 10), date);
await setClock(api.app, new Date(observationClock).toISOString());
const activity = await api.web('POST', '/days/' + date + '/unplanned-activities', {
  name: '附属验收投入',
  taskId: main,
  activityTagId,
  timeRange: { start: { local: local(candidate) }, end: { local: local(candidate + 600_000) } },
});
assert(activity.unplannedActivityId);
const correctionPath = mainPath + '/attribution-corrections';
const results = { taskId: main, blockedTaskId: blocked };
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 880 }, locale: 'zh-CN', reducedMotion: 'reduce' });
  page.setDefaultTimeout(6990);
  const gotoTask = async id => {
    await page.goto(home + '/tasks/' + id);
    await page.locator('.task-detail-page h1').waitFor();
  };
  const snap = async name => {
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    await page.screenshot({ path: join(output, name + '.png'), animations: 'disabled' });
  };
  const outside = async () => {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.mouse.click(3, 3);
  };
  await gotoTask(main);
  const moreTaskInfo = page.getByLabel('更多任务信息', { exact: true });
  await expect(page.getByText('任务属性', { exact: true })).toBeHidden();
  await moreTaskInfo.click();
  await page.getByText('任务属性', { exact: true }).click();
  const edit = page.getByRole('button', { name: '编辑任务属性', exact: true });
  await edit.click();
  const editor = page.getByRole('dialog', { name: '编辑任务属性' });
  await editor.getByRole('textbox', { name: '说明', exact: true }).fill('在隔离真实服务中写入说明。');
  await editor.getByRole('button', { name: '保存', exact: true }).click();
  await expect(editor).toBeHidden();
  assert.equal((await detail()).task.description, '在隔离真实服务中写入说明。');
  await expect(edit).toBeFocused();
  results.attributes = { saved: true, focusRestored: true };

  await page.locator('summary').filter({ hasText: '排程与历史归属' }).click();
  const openCorrection = page.getByRole('button', { name: '更正历史归属', exact: true });
  const correction = page.getByRole('dialog', { name: '更正历史归属' });
  await openCorrection.click();
  await expect(correction).toBeVisible();
  await outside();
  await expect(correction).toBeHidden();
  await expect(openCorrection).toBeFocused();
  await openCorrection.click();
  await correction.getByLabel('开始日期', { exact: true }).fill(date);
  await correction.getByLabel('结束日期', { exact: true }).fill(date);
  await correction.getByRole('combobox', { name: '原目标', exact: true }).selectOption(fromGoalId);
  await correction.getByRole('combobox', { name: '新目标', exact: true }).selectOption(toGoalId);
  const impact = correction.locator('.task-correction-impact');
  await expect(impact).toContainText('10 分');
  await snap('correction-390');
  await page.setViewportSize({ width: 1280, height: 880 });
  await snap('correction-1280');
  await correction.getByRole('button', { name: '确认更正', exact: true }).click();
  await expect(correction).toBeHidden();
  await expect(page.getByText('已更正历史归属', { exact: true })).toBeVisible();
  assert.equal((await detail()).investment.ownActualSeconds, 600);
  const afterCorrection = await api.web('POST', correctionPath + '/preview', {
    baseVersion: (await detail()).task.version, dateFrom: date, dateTo: date, fromGoalId, toGoalId,
  });
  assert.equal(afterCorrection.segmentCount, 0);
  results.attribution = { saved: true, focusRestored: true, actualSeconds: 600, remainingSegmentsInOldAttribution: 0 };

  const proposal = await api.mcp('POST', correctionPath, {
    baseVersion: (await detail()).task.version, dateFrom: date, dateTo: date, fromGoalId: toGoalId, toGoalId: fromGoalId,
  });
  assert(proposal.pendingChange.pendingChangeId);
  await page.reload();
  const confirm = page.getByRole('button', { name: '确认执行', exact: true });
  await expect(confirm).toBeVisible();
  await snap('proposal-1280');
  await confirm.click();
  const pendingPath = '/pending-changes/' + proposal.pendingChange.pendingChangeId;
  await expect.poll(async () => (await api.read(pendingPath)).status).toBe('APPLIED');
  results.proposal = { state: 'APPLIED' };

  let version = (await detail()).task.version;
  for (let index = 0; index < 50; index += 1) {
    const saved = await api.web('PATCH', mainPath + '/details', {
      baseVersion: version, description: '分页测试记录 ' + (index + 1),
    });
    version = saved.version;
  }
  await page.reload();
  await moreTaskInfo.click();
  const historyOpen = page.getByRole('button', { name: '变更历史', exact: true });
  await historyOpen.click();
  const history = page.getByRole('dialog', { name: '变更历史' });
  await expect(history.locator('.entity-history-list > .entity-history-line')).toHaveCount(50);
  await history.getByRole('button', { name: '加载更多', exact: true }).click();
  await expect.poll(() => history.locator('.entity-history-list > .entity-history-line').count()).toBeGreaterThan(50);
  await snap('history-1280');
  await outside();
  await expect(history).toBeHidden();
  await expect(historyOpen).toBeFocused();
  results.history = { loaded: true, paginated: true, focusRestored: true };

  const quickComplete = mainPath + '/complete';
  const { task: versioned } = await detail();
  const { previewBasis } = await api.web('POST', quickComplete + '/preview', { baseVersion: versioned.version });
  await api.web('POST', quickComplete, { baseVersion: versioned.version, previewBasis });
  await page.reload();
  await page.locator('summary').filter({ has: page.getByText('复习', { exact: true }) }).click();
  const adjust = page.getByRole('button', { name: '调整剩余间隔', exact: true });
  await adjust.click();
  const review = page.getByRole('dialog', { name: '调整剩余复习间隔' });
  await expect(review).toBeVisible();
  await outside();
  await expect(review).toBeHidden();
  await expect(adjust).toBeFocused();
  await adjust.click();
  await review.getByRole('spinbutton', { name: '第 1 轮（天）' }).fill('9');
  await snap('review-1280');
  await review.getByRole('button', { name: '保存间隔' }).click();
  await expect(review).toBeHidden();
  assert.equal((await detail()).review.sequences[0].rounds[0].intervalDays, 9);
  results.review = { firstIntervalDays: 9, outsideDismiss: true, focusRestored: true };

  await page.setViewportSize({ width: 390, height: 880 });
  await gotoTask(blocked);
  const menu = page.getByRole('button', { name: '更多操作', exact: true });
  const openDelete = () => page.getByRole('button', { name: '永久删除', exact: true });
  await menu.click();
  await expect(openDelete()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(openDelete()).toBeHidden();
  await expect(menu).toBeFocused();
  await menu.click();
  await expect(openDelete()).toBeVisible();
  await outside();
  await expect(openDelete()).toBeHidden();
  await expect(menu).toBeFocused();
  await menu.click();
  await openDelete().click();
  const blockedDialog = page.getByRole('dialog', { name: /^不能永久删除任务/ });
  await expect(blockedDialog).toBeVisible();
  assert.equal(await blockedDialog.getByRole('button', { name: '永久删除', exact: true }).count(), 0);
  await snap('deletion-blocked-390');
  await blockedDialog.getByRole('button', { name: '知道了', exact: true }).click();
  await expect(menu).toBeFocused();

  await gotoTask(disposable);
  await menu.click();
  await openDelete().click();
  const deletion = page.getByRole('dialog', { name: /^永久删除任务/ });
  await expect(deletion.getByRole('button', { name: '永久删除', exact: true })).toBeEnabled();
  await snap('deletion-allowed-390');
  await outside();
  await expect(deletion).toBeHidden();
  await expect(menu).toBeFocused();
  assert.equal((await api.read('/tasks/' + disposable)).task.taskId, disposable);
  await menu.click();
  await openDelete().click();
  await deletion.getByRole('button', { name: '永久删除', exact: true }).click();
  await page.waitForURL('**/tasks');
  await expect(page.getByRole('status').filter({ hasText: '已永久删除「工作台附属流程删除夹具」' })).toBeVisible();
  await assert.rejects(api.read('/tasks/' + disposable), /404/);
  results.deletion = { blocked: true, noBlockedSubmit: true, cancelPreserved: true, focusRestored: true, deletionStatus: 404 };
  results.menu = { escapeClosed: true, outsideDismiss: true, focusRestored: true };
  console.log(JSON.stringify(results, null, 2));
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await writeFile(join(output, 'results.json'), JSON.stringify({ ...results, pass: !process.exitCode }, null, 2) + '\n');
  await browser.close();
}
