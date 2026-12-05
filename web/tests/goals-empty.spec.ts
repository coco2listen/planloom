import { expect } from '@playwright/test';
import { prepareWorkspace, test } from './isolated-server';

test('首次空列表提供源码集成提示和可复制的规划指令', async ({ page, service }) => {
  await prepareWorkspace(page, service.url);
  await page.goto(service.url + '/goals');
  const guide = page.getByRole('region', { name: '建立第一个目标' });
  await expect(guide.getByText('在客户端配置 Planloom MCP 和 Skill 后，可以在对话中建立目标。')).toBeVisible();
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await guide.getByRole('button', { name: '复制规划指令' }).click();
  await expect(guide.getByRole('status')).toHaveText('已复制规划指令');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('帮我规划一个目标');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});
