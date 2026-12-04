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

  const sort = page.getByRole('button', { name: /^排序字段/ });
  await sort.click();
  await page.getByRole('menuitemradio', { name: '优先级', exact: true }).click();
  await sort.click();
  await page.getByRole('menuitemradio', { name: '截止日期', exact: true }).click();
  await list.getByText('共 23 个', { exact: true }).waitFor();
  const listPath = new URL(page.url()).pathname + new URL(page.url()).search;
  const target = list.getByRole('link', { name: 'Java 目标 99', exact: true });
  const first = await list.getByRole('heading', { level: 2 }).first().innerText();
  await target.scrollIntoViewIfNeeded();
  // 点击可能再将链接滚入视口。以导航发生时的页面位置作为返回基准。
  await target.evaluate(link => link.addEventListener('click', () => {
    sessionStorage.setItem('test:goal-list-open-scroll', String(window.scrollY));
  }, { capture: true, once: true }));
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
  const scroll = await page.evaluate(() => Number(sessionStorage.getItem('test:goal-list-open-scroll')));
  await page.getByRole('navigation', { name: '当前位置' }).getByRole('link', { name: '返回目标列表', exact: true }).click();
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

test('目标改名后焦点回退到相邻目标或列表标题，保留已经移到筛选框的焦点', async ({ page, request, service }) => {
  await prepareWorkspace(page, service.url);
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() };
  async function create(name: string, due: string) {
    const response = await request.post(service.url + '/api/goals', {
      headers: { ...mcp, 'Idempotency-Key': due }, data: { name, deadlineDate: due, priority: 'HIGH' },
    });
    if (!response.ok()) throw new Error(await response.text());
    return (await response.json()).data.goal.goal.goalId as string;
  }
  async function rename(id: string, name: string) {
    const response = await request.patch(service.url + '/api/goals/' + id, {
      headers: { ...mcp, 'Idempotency-Key': 'rename-' + id }, data: { baseVersion: 0, name },
    });
    if (!response.ok()) throw new Error(await response.text());
  }
  const goalName = (index: number) => '连续演练 ' + String(index).padStart(2, '0');
  const ids = [];
  for (let index = 1; index <= 24; index++) {
    ids[index] = await create(goalName(index), '2026-12-' + String(index).padStart(2, '0'));
  }
  const onlyId = await create('单条核验', '2026-12-31');
  const query = new URLSearchParams({ q: '连续演练', priority: 'high', sort: 'DEADLINE' });
  await page.goto(service.url + '/goals?' + query);
  const list = page.getByRole('region', { name: '目标列表' });
  const link = (index: number) => list.getByRole('link', { name: goalName(index), exact: true });
  await link(17).scrollIntoViewIfNeeded();
  await link(17).focus();
  const previousRow = link(17).locator('xpath=ancestor::li');
  await page.keyboard.press('Tab');
  await previousRow.getByRole('button', { name: /^优先级/ }).and(page.locator(':focus')).waitFor();
  await page.keyboard.press('Tab');
  await previousRow.getByRole('button', { name: /^完成计数/ }).and(page.locator(':focus')).waitFor();
  await page.keyboard.press('Tab');
  await previousRow.getByRole('button', { name: /^截止日期/ }).and(page.locator(':focus')).waitFor();
  await page.keyboard.press('Tab');
  await link(18).and(page.locator(':focus')).waitFor();
  const before = await link(18).evaluate(node => ({ focused: node === document.activeElement, scrolled: window.scrollY > 0 }));
  const path = page.url();
  await rename(ids[18], '已改名的第十八个目标');
  await list.getByText('共 23 个', { exact: true }).waitFor();
  await settle(page);
  const neighbor = await page.evaluate(() => {
    const active = document.activeElement;
    const bounds = active?.getBoundingClientRect();
    return { name: active?.matches('.goal-card-link') ? active.textContent : active?.tagName,
      visible: Boolean(bounds && bounds.top >= 0 && bounds.bottom <= window.innerHeight), scrolled: window.scrollY > 0 };
  });
  const sameQuery = page.url() === path;

  const searchbox = page.getByRole('searchbox', { name: '搜索名称' });
  await link(19).focus();
  await searchbox.focus();
  await rename(ids[19], '已改名的第十九个目标');
  await list.getByText('共 22 个', { exact: true }).waitFor();
  await settle(page);
  const searchKeptFocus = await searchbox.evaluate(node => node === document.activeElement);

  await searchbox.fill('单条核验');
  const onlyLink = list.getByRole('link', { name: '单条核验', exact: true });
  await onlyLink.focus();
  await onlyLink.and(page.locator(':focus')).waitFor();
  await rename(onlyId, '最后一个也已改名');
  await list.getByRole('heading', { name: '没有匹配的目标' }).waitFor();
  await settle(page);
  const heading = page.getByRole('heading', { name: '目标', exact: true, level: 1 });
  await heading.and(page.locator(':focus')).waitFor();
  const fellBack = await heading.evaluate(node => node === document.activeElement);
  expect(JSON.stringify({ before, neighbor, sameQuery, searchKeptFocus, fellBack }, null, 2) + '\n')
    .toMatchSnapshot('goal-list-live-rename-focus.json');
});
