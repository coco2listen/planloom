import type { Page } from '@playwright/test';

export async function observePage(page: Page, selector = 'main') {
  const region = page.locator(selector);
  const aria = await region.ariaSnapshot();
  return {
    aria,
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  };
}
