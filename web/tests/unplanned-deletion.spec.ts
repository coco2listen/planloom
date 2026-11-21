import { expect } from '@playwright/test';
import { goalTestSession } from './goal-detail-fixture';
import { test } from './isolated-server';

test('永久删除计划外活动会重核残留、保留幂等结果并刷新文件', async ({ page, service }) => {
  const { request, data, web } = await goalTestSession(page, service);
  const schedule = await data('GET', '/schedule');
  const tag = schedule.activityTags.find((item: { name: string }) => item.name === '学习');
  const today = '/days/2026-11-19/unplanned-activities';
  const name = '本次整理的活动';
  const record = await data('POST', today, {
    name, activityTagId: tag.activityTagId,
    timeRange: { start: { local: '2026-11-19T09:00' }, end: { local: '2026-11-19T09:20' } },
  });
  const url = '/unplanned-activities/' + record.unplannedActivityId;
  const blocked = await data('POST', url + '/deletion-preview', undefined, web, '');
  const voided = await data('POST', url + '/void', { baseVersion: record.version });
  const preview = () => data('POST', url + '/deletion-preview', undefined, web, '');
  const before = await preview();
  await data('POST', today, { name: '后续活动', activityTagId: tag.activityTagId, note: '引用' + name });
  const after = await preview();
  const remove = (basis: string, version: number, key: string) => request('DELETE', url + '?' + new URLSearchParams({
    previewBasis: basis, baseVersion: String(version),
  }), undefined, web, key);
  const compact = (response: Awaited<ReturnType<typeof request>>) => [response.status, response.body.code];
  const versionConflict = compact(await remove(after.previewBasis, voided.version - 1, 'outdated-version'));
  const scopeConflict = compact(await remove(before.previewBasis, voided.version, 'outdated-preview'));
  const deletion = compact(await remove(after.previewBasis, voided.version, 'delete-unplanned'));
  const replay = compact(await remove(after.previewBasis, voided.version, 'delete-unplanned'));
  const update = compact(await request('PATCH', url, { baseVersion: voided.version, name: '不应复活' }));
  const day = await data('GET', '/days/2026-11-19');
  const snapshot = await data('GET', '/snapshot');
  expect(JSON.stringify({
    active: [blocked.deletable, blocked.blockedReasons],
    voided: [before.deletable, before.segmentCount],
    textMatches: after.residualTextMatches.map(({ entityType, field, snippet }: { entityType: string; field: string; snippet: string }) =>
      [entityType, field, snippet]),
    versionConflict, scopeConflict, deletion, replay, update,
    activities: day.unplannedActivities.map((activity: { name: string }) => activity.name),
    snapshot: [snapshot.fileState, snapshot.staleCauses],
  }, null, 2) + '\n').toMatchSnapshot('unplanned-deletion.json');
});
