import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect } from '@playwright/test';
import { goalTestSession } from './goal-detail-fixture';
import { test } from './isolated-server';

test.use({ initialClock: '2026-11-18T19:59:00Z' });

test('停服期间跨过业务日界，实际快照仍可离线打开且未重写', async ({ page, service, browser }, info) => {
  const { data } = await goalTestSession(page, service, '2026-11-18');
  const file = join(service.workspace, 'snapshot/planloom-snapshot.html');
  const schedule = await data('GET', '/schedule');
  const tag = schedule.activityTags.find((value: { name: string }) => value.name === '学习');
  await data('POST', '/days/2026-11-18/unplanned-activities', {
    activityTagId: tag.activityTagId, name: '停服后仍可读',
  });
  await service.stopProcess();
  const stopped = await readFile(file, 'utf8');
  await service.setClock('2026-11-18T20:01:00Z');
  const context = await browser.newContext({ offline: true });
  try {
    const offline = await context.newPage();
    const remote: string[] = [];
    offline.on('request', request => {
      if (request.url().startsWith('http')) remote.push(request.url());
    });
    await offline.goto(pathToFileURL(file).href);
    await offline.getByText('停服后仍可读', { exact: true }).waitFor();
    const index = offline.getByRole('navigation', { name: '日期索引' });
    const attestation = info.outputPath('offline.png');
    await offline.screenshot({ path: attestation });
    await info.attach('真实停服文件', { path: attestation, contentType: 'image/png' });
    expect(JSON.stringify({
      unchanged: stopped === await readFile(file, 'utf8'),
      remote,
      businessDate: (await offline.locator('.generated').innerText()).split('业务日期 ').at(-1),
      dates: await index.getByRole('link').count(),
      widths: await index.evaluate(node => [...new Set(Array.from(node.querySelectorAll('a'),
        link => Math.round(link.getBoundingClientRect().width)))].length),
      privacy: (await offline.getByText(/此本地 HTML 文件可直接读取/).textContent())?.trim(),
    }, null, 2) + '\n').toMatchSnapshot('snapshot-stopped-offline.json');
  } finally {
    await context.close();
  }
});
