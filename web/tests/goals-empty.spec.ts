import { expect } from '@playwright/test';
import { codexInstall, stageCodex } from './integration-fixture';
import { prepareWorkspace, test } from './isolated-server';

test('首次空列表显示安装入口，安装 AI 集成后可以复制规划指令', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  await page.goto(service.url + '/goals');
  const guide = page.getByRole('region', { name: '建立第一个目标' });
  const installLink = guide.getByRole('link', { name: '去设置页安装' });
  await installLink.waitFor();
  const beforeInstall = await guide.ariaSnapshot();

  const codex = await stageCodex(service);
  await codex.trust();
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN');
  if (!csrf) throw new Error('缺少安装所需的 CSRF Cookie');
  const response = await page.request.post(service.url + '/api/integrations/install', {
    headers: { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) },
    data: codexInstall(codex.project),
  });
  if (!response.ok()) throw new Error(await response.text());
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.reload();
  const copy = guide.getByRole('button', { name: '复制规划指令' });
  await copy.click();
  await guide.getByRole('status').filter({ hasText: '已复制规划指令' }).waitFor();

  const observed = {
    beforeInstall,
    afterInstall: await guide.ariaSnapshot(),
    clipboard: await page.evaluate(() => navigator.clipboard.readText()),
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  };
  expect(JSON.stringify(observed, null, 2) + '\n').toMatchSnapshot('goals-empty-ai.json');
});
