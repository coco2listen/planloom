import { expect, type Page } from '@playwright/test';
import { prepareWorkspace, test } from './isolated-server';

async function settle(page: Page) {
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
}

test('从详情返回、浏览器后退和刷新都恢复原列表的查询、滚动和目标焦点', async ({ page, request, service }) => {
  await prepareWorkspace(page, service.url);
  const bearer = { Authorization: 'Bearer ' + await service.mcpToken() };
  const create = async (key: string, data: object) => {
    const response = await request.post(service.url + '/api/goals', { headers: { ...bearer, 'Idempotency-Key': key }, data });
    if (!response.ok()) throw new Error(await response.text());
    return (await response.json()).data.goal.goal.goalId as string;
  };
  const selected = await create('selected', { name: 'Java 目标 99', priority: 'HIGH', deadlineDate: '2026-12-24' });
  for (let index = 1; index <= 22; index++) {
    const day = String(index).padStart(2, '0');
    await create('row-' + index, { name: 'Java 目标 ' + day, priority: 'HIGH', deadlineDate: '2026-12-' + day });
  }
  await create('other', { name: 'Java 补充资料', priority: 'LOW' });
  await create('not-java', { name: '数据库专项', priority: 'HIGH' });

  await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '目标', exact: true }).click();
  const searchbox = page.getByRole('searchbox', { name: '搜索名称' });
  await searchbox.fill('找不到的目标');
  const list = page.getByRole('region', { name: '目标列表' });
  await list.getByRole('heading', { name: '没有匹配的目标' }).waitFor();
  await list.getByRole('button', { name: '清除搜索' }).click();
  const searchFocus = await searchbox.evaluate(input => input === document.activeElement);
  await searchbox.fill('java');
  await page.getByRole('button', { name: '筛选目标', exact: true }).click();
  const filters = page.getByRole('dialog', { name: '筛选目标' });
  await filters.getByRole('button', { name: '高', exact: true }).click();
  await filters.getByRole('button', { name: '应用筛选' }).click();
  await filters.waitFor({ state: 'hidden' });
  await settle(page);
  const filterFocus = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));

  await page.getByRole('button', { name: /排序/ }).click();
  await page.getByRole('menuitemradio', { name: '截止（近到远）', exact: true }).click();
  await list.getByText('共 23 个', { exact: true }).waitFor();
  const listPath = new URL(page.url()).pathname + new URL(page.url()).search;
  const target = list.getByRole('link', { name: 'Java 目标 99', exact: true });
  const first = await list.getByRole('heading', { level: 2 }).first().innerText();
  await target.scrollIntoViewIfNeeded();
  const scroll = await page.evaluate(() => window.scrollY);
  const detail = page.getByRole('heading', { name: 'Java 目标 99', exact: true });

  async function restored() {
    await target.waitFor();
    await settle(page);
    const view = await page.evaluate(() => ({
      url: location.pathname + location.search, scroll: window.scrollY, focus: document.activeElement?.id,
    }));
    return { sameUrl: view.url === listPath, scrollDelta: view.scroll - scroll, selected: view.focus === 'goal-' + selected };
  }

  await target.click();
  await detail.waitFor();
  await page.getByRole('navigation', { name: '当前位置' }).getByRole('link', { name: '目标' }).click();
  const returned = await restored();
  await page.reload();
  const refreshed = await restored();
  await target.press('Enter');
  await detail.waitFor();
  await page.goBack();
  const backed = await restored();

  expect(JSON.stringify({
    list: { path: listPath, first, searchFocus, filterFocus, scrolled: scroll > 0 },
    return: returned, refresh: refreshed, back: backed,
  }, null, 2) + '\n').toMatchSnapshot('goals-visual.json');
});
