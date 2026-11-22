import { expect } from '@playwright/test';
import { prepareWorkspace, test } from './isolated-server';

test('保存基础模板时选择保留今天作息，保存后展示新模板和缺口', async ({ page, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '00:00');
  await page.goto(service.url + '/schedule');
  await page.getByRole('button', { name: '编辑基础模板' }).click();
  const preview = page.getByRole('complementary', { name: '模板预览' });
  const previews = await preview.locator('summary').allTextContents();
  const editorTable = await page.getByRole('table', { name: '基础模板时段' }).ariaSnapshot();
  const editorOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const initial = await page.getByLabel('基础模板时段 1 开始', { exact: true }).evaluate((input: HTMLInputElement) =>
    [input.value, input.placeholder]);
  await page.getByLabel('基础模板时段 1 开始', { exact: true }).fill('14:00');
  await page.getByLabel('基础模板时段 1 结束', { exact: true }).fill('15:00');
  await page.getByLabel('基础模板时段 1 活动标签', { exact: true }).selectOption({ label: '学习' });
  await page.getByRole('button', { name: '保存作息' }).click();
  const prompt = page.getByRole('dialog', { name: '今天剩余时间' });
  await prompt.waitFor();
  const defaultChoice = await prompt.getByRole('radio', { name: '改用新模板' }).isChecked();
  const promptAria = await prompt.ariaSnapshot();
  await prompt.getByRole('radio', { name: '保持旧作息、明天起用新模板' }).check();
  await prompt.getByRole('button', { name: '确认保存' }).click();
  const hint = page.getByText('今天剩余时间仍按旧作息，明天起按此模板。');
  await hint.waitFor();
  const template = page.getByRole('heading', { name: '基础模板', exact: true }).locator('..').locator('..');
  const result = {
    previews, initial, editorTable, editorOverflow, defaultChoice, promptAria, hint: await hint.textContent(),
    template: await template.ariaSnapshot(),
    effective: await page.getByRole('list', { name: '有效作息时段' }).ariaSnapshot(),
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  };
  expect(JSON.stringify(result, null, 2) + '\n').toMatchSnapshot('schedule-template-save-moment.json');
});
