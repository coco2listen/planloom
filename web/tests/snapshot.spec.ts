import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { expect } from '@playwright/test';
import { goalTestSession } from './goal-detail-fixture';
import { test } from './isolated-server';
import { seedSnapshotBoard } from './snapshot-board-fixture';
import { designEvidence, pixelCalibration, variantEvidence } from './visual-evidence';

const boardTolerance = 12_000;
const notesOffTolerance = 3_000;
const notesOffRegion = { top: 330, bottom: 666 };

test.use({ initialClock: '2026-11-18T14:41:00Z' });

test('手动生成的本地快照有七个日期、只读事实和经过转义的文本', async ({ page, service, browser }) => {
  const { data } = await goalTestSession(page, service, '2026-11-18');
  const before = await data('GET', '/snapshot');
  const schedule = await data('GET', '/schedule');
  const tag = schedule.activityTags.find((item: { name: string }) => item.name === '学习');
  const name = '<script>window.planloomLeak = 1</script> & 调试';
  await data('POST', '/days/2026-11-18/unplanned-activities', { activityTagId: tag.activityTagId, name });
  const generated = await data('POST', '/snapshot/generate', undefined, undefined, '');
  const file = join(service.workspace, 'snapshot', 'planloom-snapshot.html');
  const html = await readFile(file, 'utf8');
  const context = await browser.newContext({ offline: true });
  try {
    const offline = await context.newPage();
    const remote: string[] = [];
    offline.on('request', request => {
      if (request.url().startsWith('http')) remote.push(request.url());
    });
    await offline.goto(pathToFileURL(file).href);
    await offline.getByRole('heading', { name: /日计划快照/ }).waitFor();
    const layouts = [];
    for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
      await offline.setViewportSize(viewport);
      layouts.push(await offline.getByRole('navigation', { name: '日期索引' }).evaluate(index => ({
        width: innerWidth,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        widths: [...new Set(Array.from(index.querySelectorAll('a'), link => Math.round(link.getBoundingClientRect().width)))].length,
      })));
    }
    expect(JSON.stringify({
      before: before.fileState, generated: generated.fileState,
      fileMatches: generated.file.path === file, remote,
      dates: await offline.getByRole('navigation', { name: '日期索引' }).getByRole('link').count(),
      unpublished: await offline.getByText('未发布正式计划', { exact: true }).count(),
      privacy: await offline.getByText(/此本地 HTML 文件可直接读取/).textContent(),
      escaped: html.includes('&lt;script&gt;window.planloomLeak = 1&lt;/script&gt; &amp; 调试'),
      originalShown: await offline.getByText(name, { exact: true }).count(),
      literalScriptFound: html.includes(name), privatePaths: html.includes(service.workspace),
      layouts,
    }, null, 2) + '\n').toMatchSnapshot('snapshot-offline.json');
  } finally {
    await context.close();
  }
});

test('设置经打包服务生成八格快照并对照正式画板', async ({ page, service, browser }, info) => {
  await goalTestSession(page, service, '2026-11-18', '04:00');
  const draft = '未发布草稿私有文本';
  const details = '任务详情私有文本';
  seedSnapshotBoard((await service.readWorkspace()).database.path, draft, details);
  await page.goto(service.url + '/settings?category=data-snapshot');
  const panel = page.getByRole('region', { name: 'HTML 只读快照' });
  await panel.getByText('尚未生成', { exact: true }).waitFor();
  const before = await panel.innerText();
  await panel.getByRole('button', { name: '手动生成' }).click();
  await panel.getByText('已生成', { exact: true }).waitFor();
  const after = await panel.innerText();
  const file = join(service.workspace, 'snapshot', 'planloom-snapshot.html');
  const html = await readFile(file, 'utf8');
  const context = await browser.newContext({ offline: true });
  try {
    const offline = await context.newPage();
    await offline.goto(pathToFileURL(file).href);
    const layouts = [];
    for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
      await page.setViewportSize(viewport);
      await offline.setViewportSize(viewport);
      await page.evaluate(() => document.fonts.ready);
      await offline.evaluate(() => document.fonts.ready);
      const settingsScreenshot = info.outputPath('settings-' + viewport.width + '.png');
      await page.screenshot({ path: settingsScreenshot, animations: 'disabled' });
      await info.attach('数据与快照-' + viewport.width, { path: settingsScreenshot, contentType: 'image/png' });
      const first = await offline.screenshot({ animations: 'disabled' });
      const { differingPixels } = await designEvidence(info, 'snapshot', viewport.width, first);
      const calibration = await pixelCalibration(info, first, await offline.screenshot({ animations: 'disabled' }), {
        board: 'snapshot', width: viewport.width, toleratedPixels: boardTolerance, shiftPixels: 4,
      });
      layouts.push({ width: viewport.width, withinTolerance: differingPixels <= boardTolerance, ...calibration,
        settingsOverflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
        snapshotOverflow: await offline.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) });
    }
    const index = offline.getByRole('navigation', { name: '日期索引' });
    expect(JSON.stringify({
      settings: [before, after].map(text => text.replaceAll(service.workspace, '<规划空间>')),
      dates: await index.getByRole('link').evaluateAll(links => links.map(link => link.getAttribute('href'))),
      firstDay: await offline.locator('#day-2026-11-12').innerText(),
      futurePlan: await offline.locator('#day-2026-11-19').getByText('已发布 · 第 1 版').count(),
      privateFields: [draft, details].filter(text => html.includes(text)), layouts,
    }, null, 2) + '\n').toMatchSnapshot('snapshot-board.json');
  } finally {
    await context.close();
  }
});

test('设置关闭备注后立即替换实际文件，并核对回读、版本及历史', async ({ page, service }, testInfo) => {
  const workspace = join(service.userHome, 'Planloom');
  await mkdir(workspace);
  const { data, request } = await goalTestSession(page, { ...service, workspace }, '2026-11-18', '04:00');
  const database = (await service.readWorkspace()).database.path;
  seedSnapshotBoard(database, '不发布的草稿文本', '离线排除的任务详情');
  const before = await data('POST', '/snapshot/generate', undefined, undefined, '');
  const file = join(workspace, 'snapshot', 'planloom-snapshot.html');
  const privateTexts = ['先看了 B+ 树页结构，覆盖索引留到下一轮', '连接池参数与文档不一致',
    '公司工位', '取消订单的幂等键还没想清楚', '时间不够'];
  const facts = async () => {
    const html = await readFile(file, 'utf8');
    return { privateTexts: privateTexts.filter(text => html.includes(text)),
      privacyHint: html.includes('任务和目标名称仍可能含私人信息'),
      titles: ['实现订单接口', 'Java 后端'].filter(text => html.includes(text)) };
  };
  const initialFile = await facts();
  await page.goto(service.url + '/settings?category=data-snapshot');
  const panel = page.getByRole('region', { name: 'HTML 只读快照' });
  const toggle = panel.getByRole('switch', { name: '包含备注与反馈' });
  await toggle.waitFor();
  const writeResponse = page.waitForResponse(r => r.url().endsWith('/api/snapshot/settings') && r.request().method() === 'PATCH');
  await toggle.press('Space');
  const written = await writeResponse;
  const saveRequest = written.request();
  const payload = saveRequest.postDataJSON();
  const key = (await saveRequest.allHeaders())['idempotency-key'];
  const result = (await written.json()).data;
  await panel.getByText('新快照排除备注与反馈。任务名称等文本仍可能含私人信息。', { exact: true }).waitFor();
  const after = await facts();
  const info = { checked: await toggle.isChecked(), status: result.fileState, notes: result.includeNotes, version: result.version };
  const layouts = [];
  const visual = [];
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(viewport);
    await page.evaluate(() => document.fonts.ready);
    const suffix = viewport.width === 1440 ? '' : '_1366×768';
    const reference = await readFile(new URL(
      '../../.scratch/planloom-figma-ia/assets/review/candidate/settings_变体_备注关闭_已更新' + suffix + '.png',
      import.meta.url));
    const first = await page.screenshot({ animations: 'disabled' });
    const comparison = await variantEvidence(testInfo, 'notes-off-' + viewport.width, first, reference, notesOffRegion);
    const calibration = await pixelCalibration(testInfo, first, await page.screenshot({ animations: 'disabled' }), {
      board: 'notes-off', width: viewport.width, toleratedPixels: notesOffTolerance, shiftPixels: 4,
      reference, region: notesOffRegion,
    });
    visual.push({ width: viewport.width, withinTolerance: comparison.differingPixels <= notesOffTolerance,
      ...calibration });
    layouts.push(await page.evaluate(() => ({
      width: innerWidth,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    })));
  }
  await service.setClock('2026-11-18T14:42:00Z');
  const replay = await request('PATCH', '/snapshot/settings', payload, undefined, key);
  const reused = await request('PATCH', '/snapshot/settings', { ...payload, includeNotes: true }, undefined, key);
  const conflict = await request('PATCH', '/snapshot/settings', { ...payload, includeNotes: true });
  const historyResource = await request('GET', '/history/SNAPSHOT_STATE/current');
  const history = await data('GET', '/history/TASK/2');
  const audit = new DatabaseSync(database, { readOnly: true });
  let auditOperations;
  try {
    auditOperations = audit.prepare(`SELECT count(*) AS operations FROM operation_record
      WHERE operation_type = 'UPDATE_SNAPSHOT_SETTINGS'`).get();
  } finally {
    audit.close();
  }
  const enabled = await data('PATCH', '/snapshot/settings', { baseVersion: result.version, includeNotes: true });
  expect(JSON.stringify({
    before: { includeNotes: before.includeNotes, ...initialFile }, after, info, layouts,
    payload: { includeNotes: payload.includeNotes, baseVersion: payload.baseVersion },
    replay: { status: replay.status, version: replay.body.data?.version,
      lastSuccessAt: replay.body.data?.lastSuccessAt }, reused: [reused.status, reused.body.code],
    conflict: [conflict.status, conflict.body.code, conflict.body.versionConflict],
    history: { taskEntries: history.total, settingsResource: historyResource.status }, auditOperations,
    reenabled: { notes: enabled.includeNotes, version: enabled.version, lastSuccessAt: enabled.lastSuccessAt,
      fileStillExcluded: await facts() },
  }, null, 2) + '\n').toMatchSnapshot('snapshot-notes-setting.json');
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    expect(JSON.stringify(visual, null, 2) + '\n').toMatchSnapshot('snapshot-notes-off-board.json');
  }
});

test('关闭备注的响应丢失后，设置先锁定写入，再读回已经保存的值', async ({ page, service }) => {
  const { data } = await goalTestSession(page, service, '2026-11-18');
  await page.goto(service.url + '/settings?category=data-snapshot');
  const panel = page.getByRole('region', { name: 'HTML 只读快照' });
  const toggle = panel.getByRole('switch', { name: '包含备注与反馈' });
  const generate = panel.getByRole('button', { name: '手动生成' });
  await toggle.waitFor();
  const attempts: number[] = [];
  await page.route('**/api/snapshot/settings', async route => {
    const committed = await route.fetch();
    attempts.push(committed.status());
    await route.abort('connectionreset');
  });
  await toggle.click();
  const recovery = panel.getByRole('button', { name: '重新读取' });
  await recovery.waitFor();
  const pending = { checked: await toggle.isChecked(), switchDisabled: await toggle.isDisabled(),
    generationDisabled: await generate.isDisabled() };
  const response = page.waitForResponse(r => r.url().endsWith('/api/snapshot') && r.request().method() === 'GET');
  await recovery.click();
  const readBack = await response;
  await recovery.waitFor({ state: 'hidden' });
  const status = await data('GET', '/snapshot');
  expect(JSON.stringify({ attempts, pending, recovered: { http: readBack.status(),
    checked: await toggle.isChecked(), switchDisabled: await toggle.isDisabled(),
    fileState: status.fileState, version: status.version } }, null, 2) + '\n')
    .toMatchSnapshot('snapshot-notes-readback.json');
});
