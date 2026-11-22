import { expect } from '@playwright/test';
import { test } from './isolated-server';
import { observePage } from './trim-observation';

test('首次引导保存每一步，重新打开恢复进度，完成后进入目标', async ({ page, service }) => {
  await page.setViewportSize({ width: 900, height: 800 });
  await page.goto(service.url + '/tasks');
  await page.getByRole('heading', { name: '欢迎使用 Planloom' }).waitFor();
  const overview = await observePage(page);
  const navDuringWelcome = await page.getByRole('navigation', { name: '主导航' }).count();
  await page.getByRole('button', { name: '开始', exact: true }).click();
  await page.getByRole('heading', { name: '业务日期', exact: true }).waitFor();
  const defaults = await Promise.all([page.getByLabel('业务时区').inputValue(), page.getByLabel('日界', { exact: true }).inputValue()]);
  await page.getByRole('button', { name: '下一步', exact: true }).click();
  await page.getByRole('heading', { name: '作息', exact: true }).waitFor();
  await page.goto(service.url + '/settings');
  await page.getByRole('heading', { name: '作息', exact: true }).waitFor();
  const resumed = new URL(page.url()).pathname;
  const schedule = {
    aria: await page.getByRole('table', { name: '基础模板时段' }).ariaSnapshot(),
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  };
  await page.getByRole('button', { name: '保存并下一步' }).click();
  const emptyRejected = await page.getByText('请至少保存一个作息时段。').isVisible();
  await page.getByLabel('基础模板时段 1 开始', { exact: true }).fill('14:00');
  await page.getByLabel('基础模板时段 1 结束', { exact: true }).fill('15:00');
  await page.getByLabel('基础模板时段 1 活动标签', { exact: true }).selectOption({ label: '学习' });
  await page.getByRole('button', { name: '保存并下一步' }).click();
  await page.getByRole('button', { name: '确认保存' }).click();
  await page.getByRole('button', { name: '跳过 AI 集成' }).click();
  await page.getByRole('heading', { name: '完成', exact: true }).waitFor();
  await page.getByText('基础模板已保存', { exact: true }).waitFor();
  const finish = await observePage(page);
  await page.getByRole('button', { name: '去建立第一个目标' }).click();
  await page.waitForURL('**/goals');
  await page.goto(service.url);
  await page.waitForURL('**/day/2026-11-19');
  await page.goto(service.url + '/settings');
  await page.getByRole('button', { name: '重新查看首次引导' }).click();
  await page.getByRole('heading', { name: '欢迎使用 Planloom' }).waitFor();
  const replay = new URL(page.url()).search;
  await page.getByRole('link', { name: '返回设置' }).click();
  await page.waitForURL('**/settings');
  const end = new URL(page.url()).pathname;
  expect(JSON.stringify({ overview, navDuringWelcome, defaults, resumed, schedule, emptyRejected, finish, replay, end }, null, 2) + '\n')
    .toMatchSnapshot('welcome-progression.json');
});

test('首次引导的日界修改响应丢失时，读回已生效设置再继续', async ({ page, service }) => {
  await page.goto(service.url + '/welcome');
  await page.getByRole('button', { name: '开始', exact: true }).click();
  await page.getByRole('heading', { name: '业务日期', exact: true }).waitFor();
  await page.getByLabel('日界', { exact: true }).selectOption('04:00');
  let writtenStatus: number | undefined;
  await page.route('**/api/settings/business-day', async route => {
    if (route.request().method() !== 'PUT') {
      await route.continue();
      return;
    }
    const response = await route.fetch();
    writtenStatus = response.status();
    await route.abort('failed');
  });
  await page.getByRole('button', { name: '下一步', exact: true }).click();
  const readBack = page.getByRole('button', { name: '读回业务日期', exact: true });
  await readBack.waitFor();
  const beforeRead = await page.getByRole('button', { name: '按原请求重试', exact: true }).isDisabled();
  await readBack.click();
  const next = page.getByRole('button', { name: '下一步', exact: true });
  await next.waitFor();
  const confirmed = await page.getByLabel('日界', { exact: true }).inputValue();
  await next.click();
  await page.getByRole('heading', { name: '作息', exact: true }).waitFor();
  expect(JSON.stringify({ writtenStatus, beforeRead, confirmed,
    nextStep: await page.getByRole('heading', { name: '作息', exact: true }).textContent() }, null, 2) + '\n')
    .toMatchSnapshot('welcome-boundary-readback.json');
});
