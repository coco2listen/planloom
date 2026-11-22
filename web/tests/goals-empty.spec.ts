import { expect } from '@playwright/test';
import { prepareWorkspace, test } from './isolated-server';

test('没有任何目标时按 AI 集成状态给出不同的下一步', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  const statuses = ['NOT_INSTALLED', 'INSTALLED'] as const;
  const observed = [];
  for (const state of statuses) {
    await page.route('**/api/integrations', route => route.fulfill({ json: {
      code: 'SUCCESS', message: '操作成功', data: { clients: [{ client: 'CODEX', mcp: { state }, skills: { state } }] },
    } }));
    await page.goto(service.url + '/goals');
    const guide = page.getByRole('region', { name: '建立第一个目标' });
    await guide.getByText(state === 'INSTALLED' ? /帮我规划一个目标/ : /先为 Claude 或 Codex 安装/).waitFor();
    observed.push({ state, aria: await guide.ariaSnapshot(),
      overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) });
    await page.unroute('**/api/integrations');
  }
  expect(JSON.stringify(observed, null, 2) + '\n').toMatchSnapshot('goals-empty-ai.json');
});
