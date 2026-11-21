import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect } from '@playwright/test';
import { goalTestSession } from './goal-detail-fixture';
import { test } from './isolated-server';
import { seedSnapshotBoard } from './snapshot-board-fixture';
import { designEvidence, pixelCalibration } from './visual-evidence';

const boardTolerance = 12_000;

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
