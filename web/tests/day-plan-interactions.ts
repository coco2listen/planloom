import type { Page } from '@playwright/test';

export async function openDayExecution(page: Page) {
  await page.getByRole('button', { name: '更多操作', exact: true }).click();
  await page.getByRole('menuitem', { name: '查看执行记录', exact: true }).click();
  await page.getByRole('region', { name: '执行记录', exact: true }).waitFor();
}
