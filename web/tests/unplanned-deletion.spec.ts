import { DatabaseSync } from 'node:sqlite';
import { expect } from '@playwright/test';
import { goalTestSession } from './goal-detail-fixture';
import { test } from './isolated-server';

test.describe('隔离业务时钟', () => {
  test.use({ initialClock: '2026-11-18T00:00:00Z' })
test('永久删除计划外活动会重核残留、保留幂等结果', async ({ page, service }) => {
  await service.setClock('2026-11-18T04:00:00Z');
  const { request, data, web, mcp, createGoal, createTask } = await goalTestSession(page, service, '2026-11-18');
  const schedule = await data('GET', '/schedule');
  const tag = schedule.activityTags.find((item: { name: string }) => item.name === '学习');
  const today = '/days/2026-11-19/unplanned-activities';
  const name = '本次整理的活动';
  const originalName = '整理活动旧称';
  const goalId = (await createGoal({ name: '复习归属' })).goal.goal.goalId;
  const taskId = await createTask({ name: '复习前置任务', needsReview: true, activityTagId: tag.activityTagId,
    attributions: [{ goalId }] });
  const complete = '/tasks/' + taskId + '/complete';
  const completion = await data('POST', complete + '/preview', { baseVersion: 0 });
  const { reviewSequenceId } = await data('POST', complete, { baseVersion: 0, previewBasis: completion.previewBasis });
  await service.setClock('2026-11-19T04:00:00Z');
  const record = await data('POST', today, {
    name: originalName, taskId, activityTagId: tag.activityTagId, note: '应删除的备注',
    review: { reviewSequenceId, round: 1 },
    timeRange: { start: { local: '2026-11-19T09:00' }, end: { local: '2026-11-19T09:20' } },
  });
  const url = '/unplanned-activities/' + record.unplannedActivityId;
  const preview = () => data('POST', url + '/deletion-preview', undefined, web, '');
  const remove = (basis: string, version: number, key: string) => request('DELETE', url + '?' + new URLSearchParams({
    previewBasis: basis, baseVersion: String(version),
  }), undefined, web, key);
  const compact = (response: Awaited<ReturnType<typeof request>>) => [response.status, response.body.code];
  const renamed = await data('PATCH', url, { baseVersion: record.version, name });
  const setDisposition = (baseVersion: number, disposition: object | null) =>
    data('PATCH', url, { baseVersion, disposition });
  const first = await setDisposition(renamed.version, { kind: 'CONTINUE' });
  const cleared = await setDisposition(first.version, null);
  const active = await setDisposition(cleared.version, { kind: 'PAUSE' });
  const pass = '/review-sequences/' + reviewSequenceId + '/rounds/1/pass';
  await data('POST', pass, { baseVersion: 0, carrier: { unplannedActivityId: record.unplannedActivityId } });
  const blocked = await preview();
  const blockedDelete = compact(await remove(blocked.previewBasis, active.version, 'blocked-by-pass'));
  const mcpPreview = compact(await request('POST', url + '/deletion-preview', undefined, mcp));
  const mcpDelete = compact(await request('DELETE', url + '?' + new URLSearchParams({
    previewBasis: blocked.previewBasis, baseVersion: String(active.version),
  }), undefined, mcp));
  await data('POST', pass + '/undo', { baseVersion: 1 });
  const voided = await data('POST', url + '/void', { baseVersion: active.version });
  const before = await preview();
  await data('POST', today, { name: '后续活动', activityTagId: tag.activityTagId, note: '引用' + name + '和' + originalName });
  await data('POST', today, { name: '旧名引用', activityTagId: tag.activityTagId, note: originalName });
  const after = await preview();
  const activityId = record.unplannedActivityId as string;
  const segmentId = record.segments[0].segmentId as string;
  using db = new DatabaseSync((await service.readWorkspace()).database.path, { readOnly: true });
  const matrix = () => ({
    activity: db.prepare('SELECT COUNT(*) AS amount FROM unplanned_activity WHERE id = ?').get(activityId)?.amount,
    segments: db.prepare('SELECT COUNT(*) AS amount FROM execution_segment WHERE unplanned_activity_id = ?').get(activityId)?.amount,
    attributions: db.prepare('SELECT COUNT(*) AS amount FROM execution_segment_goal WHERE execution_segment_id = ?').get(segmentId)?.amount,
    dispositions: db.prepare('SELECT COUNT(*) AS amount FROM disposition WHERE unplanned_activity_id = ?').get(activityId)?.amount,
    passes: db.prepare('SELECT COUNT(*) AS amount FROM review_pass WHERE unplanned_activity_id = ?').get(activityId)?.amount,
    revisions: db.prepare('SELECT COUNT(*) AS amount FROM field_revision WHERE entity_id IN (?, ?)').get(activityId, segmentId)?.amount,
  });
  const matrixBefore = matrix();
  const versionConflict = compact(await remove(after.previewBasis, voided.version - 1, 'outdated-version'));
  const scopeConflict = compact(await remove(before.previewBasis, voided.version, 'outdated-preview'));
  const deletion = compact(await remove(after.previewBasis, voided.version, 'delete-unplanned'));
  const replay = compact(await remove(after.previewBasis, voided.version, 'delete-unplanned'));
  const update = compact(await request('PATCH', url, { baseVersion: voided.version, name: '不应复活' }));
  const day = await data('GET', '/days/2026-11-19');
  expect(JSON.stringify({
    active: [blocked.deletable, blocked.blockedReasons, blockedDelete], mcpPreview, mcpDelete,
    voided: [before.deletable, before.segmentCount, before.dispositionCount, before.revokedReviewPassCount],
    textMatches: after.residualTextMatches.map(({ entityType, field, snippet }: { entityType: string; field: string; snippet: string }) =>
      [entityType, field, snippet]),
    versionConflict, scopeConflict, deletion, replay, update,
    matrixBefore, matrixAfter: matrix(),
    audit: db.prepare(`SELECT entity_type, field_name
      FROM deletion_record WHERE operation_id = (SELECT operation_id FROM deletion_record WHERE entity_id = ?)
      ORDER BY entity_type, entity_id`).all(activityId),
    passHistory: (await data('GET', '/history/REVIEW_SEQUENCE/' + reviewSequenceId)).items.map(
      (entry: { operationType: string }) => entry.operationType),
    activities: day.unplannedActivities.map((activity: { name: string }) => activity.name),
  }, null, 2) + '\n').toMatchSnapshot('unplanned-deletion.json');
});
})

test('复盘中的活动删除确认展示残留，恢复作废后只展示阻断原因', async ({ page, service }, info) => {
  const { data } = await goalTestSession(page, service);
  const tag = (await data('GET', '/activity-tags')).items.find((item: { builtinCode: string }) => item.builtinCode === 'STUDY');
  const name = '排查本地 MySQL 连接问题';
  const today = '/days/2026-11-19/unplanned-activities';
  const record = await data('POST', today, {
    name, activityTagId: tag.activityTagId,
    timeRange: { start: { local: '2026-11-19T09:00' }, end: { local: '2026-11-19T09:20' } },
  });
  const url = '/unplanned-activities/' + record.unplannedActivityId;
  let voided = await data('POST', url + '/void', { baseVersion: record.version });
  await data('POST', today, { name: '继续联调', activityTagId: tag.activityTagId, note: '排查本地 MySQL 连接问题后再联调下单接口。' });
  await page.goto(service.url + '/day/2026-11-19/review');
  await page.getByRole('button', { name: name, exact: true }).click();
  const open = () => page.getByRole('button', { name: '永久删除', exact: true }).click();
  const measuredTime = async () => (await data('GET', '/stats?period=DAY&anchor=2026-11-19')).measures.totalActualSeconds;
  const statistics = [await measuredTime()];
  const observations = [];
  const widths = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }];
  for (const viewport of widths) {
    await page.setViewportSize(viewport);
    await open();
    const dialog = page.getByRole('dialog', { name: '永久删除计划外活动「' + name + '」？' });
    await dialog.getByText('以下文字提到了该名称，删除后不会自动修改').waitFor();
    await expect(dialog).toHaveScreenshot('s5-unplanned-preview-' + viewport.width + '.png', { maxDiffPixels: 24 });
    await page.screenshot({ path: info.outputPath('activity-preview-' + viewport.width + '.png') });
    observations.push({
      width: viewport.width, state: 'preview',
      overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      dialog: await dialog.ariaSnapshot(),
    });
    await dialog.getByRole('button', { name: '取消' }).click();
    const restored = await data('POST', url + '/restore', { baseVersion: voided.version });
    statistics.push(await measuredTime());
    await open();
    const blocked = page.getByRole('dialog', { name: '不能永久删除计划外活动「' + name + '」' });
    await blocked.getByText('未作废：只能永久删除已作废的计划外活动').waitFor();
    await expect(blocked).toHaveScreenshot('s5-unplanned-blocked-' + viewport.width + '.png', { maxDiffPixels: 24 });
    await page.screenshot({ path: info.outputPath('activity-blocked-' + viewport.width + '.png') });
    observations.push({
      width: viewport.width, state: 'blocked',
      overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      dialog: await blocked.ariaSnapshot(),
    });
    await blocked.getByRole('button', { name: '知道了' }).click();
    voided = await data('POST', url + '/void', { baseVersion: restored.version });
    statistics.push(await measuredTime());
    await page.reload();
    await page.getByRole('button', { name, exact: true }).click();
  }
  await open();
  const confirmation = page.getByRole('dialog', { name: '永久删除计划外活动「' + name + '」？' });
  const confirm = confirmation.getByRole('button', { name: '永久删除', exact: true });
  await confirm.waitFor();
  await data('POST', today, { name: '后来记录', activityTagId: tag.activityTagId, note: '新提及' + name });
  await confirm.click();
  await confirmation.getByText('新提及' + name, { exact: false }).waitFor();
  const stale = await confirmation.getByRole('alert').innerText();
  const finalWrites: [number, boolean][] = [];
  await page.route(requestUrl => requestUrl.pathname === '/api' + url && requestUrl.searchParams.has('previewBasis'), async route => {
    if (route.request().method() !== 'DELETE') return route.continue();
    const response = await route.fetch();
    finalWrites.push([response.status(), !!route.request().headers()['idempotency-key']]);
    await route.abort('connectionreset');
  });
  const deletionRead = page.waitForResponse(response => response.url().includes('/execution-deletions?')
    && response.request().method() === 'GET');
  await confirm.click();
  const proof = (await (await deletionRead).json()).data;
  const result = page.getByRole('status').filter({ hasText: '已永久删除计划外活动「' + name + '」' });
  await result.waitFor();
  await page.getByRole('button', { name, exact: true, includeHidden: true }).waitFor({ state: 'detached' });
  statistics.push(await measuredTime());
  observations.push({ state: 'outdated', message: stale }, { state: 'deleted', notice: await result.textContent(),
    focus: await page.evaluate(() => document.activeElement === document.body ? 'BODY' : document.activeElement?.textContent),
    finalWrites, deletionEvidence: [proof.targetType, proof.targetId === record.unplannedActivityId, proof.operationAffectedBusinessDate],
    statistics });
  expect(JSON.stringify(observations, null, 2) + '\n').toMatchSnapshot('unplanned-deletion-dialogs.json');
});
