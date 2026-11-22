import { expect, type Page } from '@playwright/test';
import { test } from './isolated-server';
import { observePage } from './trim-observation';

const path = (page: Page) => {
  const { pathname, search } = new URL(page.url());
  return pathname + search;
};
const mainNav = (page: Page) => page.getByRole('navigation', { name: '主导航' });
const returnBar = (page: Page) => page.getByRole('banner').filter({ hasText: '首次引导' });
const returnLink = (page: Page) => returnBar(page).getByRole('link', { name: '返回引导', exact: true });

async function observeDestination(page: Page) {
  return {
    path: path(page), bar: await returnBar(page).ariaSnapshot(), nav: await mainNav(page).count(),
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  };
}

test('首次引导允许从焦点卡到作息页保存并返回，然后进入正常规划', async ({ page, service }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto(service.url + '/tasks');
  await page.waitForURL('**/welcome');
  const scheduleLink = page.getByRole('region', { name: '作息', exact: true }).getByRole('link', { name: '去设置', exact: true });
  await scheduleLink.waitFor();
  const initial = await observePage(page);
  const entry = path(page);
  const navDuringWelcome = await mainNav(page).count();
  const taskDescriptions = await page.getByRole('list', { name: '引导任务' }).getByRole('group')
    .evaluateAll(groups => groups.map(group => group.getAttribute('aria-description')));

  await scheduleLink.click();
  await page.waitForURL('**/schedule', { timeout: 5_000 });
  await returnLink(page).waitFor();
  const editTemplate = page.getByRole('button', { name: '编辑基础模板' });
  await editTemplate.waitFor();
  const readReturnBackground = () => returnLink(page).evaluate(link => getComputedStyle(link).backgroundColor);
  const schedule = { ...await observeDestination(page), returnBackground: await readReturnBackground() };
  await editTemplate.click();
  await page.getByLabel('基础模板时段 1 开始', { exact: true }).fill('14:00');
  await page.getByLabel('基础模板时段 1 结束', { exact: true }).fill('15:00');
  await page.getByLabel('基础模板时段 1 活动标签', { exact: true }).selectOption({ label: '学习' });
  await page.getByRole('button', { name: '保存作息' }).click();
  await page.getByRole('dialog', { name: '今天剩余时间' }).getByRole('button', { name: '确认保存' }).click();
  await page.getByText('已保存', { exact: true }).waitFor();
  const afterSave = await readReturnBackground();

  const readback = Promise.all(['/api/schedule', '/api/settings/business-day', '/api/integrations'].map(async endpoint => {
    const response = await page.waitForResponse(candidate => candidate.request().method() === 'GET'
      && new URL(candidate.url()).pathname === endpoint);
    return [endpoint, response.status()] as const;
  }));
  await returnLink(page).click();
  await page.waitForURL('**/welcome');
  const start = page.getByRole('button', { name: '开始规划', exact: true });
  await start.waitFor();
  const readsOnReturn = Object.fromEntries(await readback);
  const ready = await observePage(page);
  const readMotion = () => start.evaluate(button => getComputedStyle(button.parentElement!).animationDuration);
  const duration = await readMotion();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const reducedDuration = await readMotion();
  await start.click();
  await page.waitForURL('**/goals');
  const destination = path(page);
  const headers = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin' };
  const progress = await page.request.get(service.url + '/api/welcome', { headers });
  if (!progress.ok()) throw new Error(await progress.text());
  const completed = (await progress.json()).data;
  await page.goto(service.url + '/welcome');
  await page.waitForURL('**/goals');
  const reopened = path(page);
  await page.goto(service.url + '/schedule');
  await editTemplate.waitFor();
  const normalSchedule = { path: path(page), bar: await returnBar(page).count(), nav: await mainNav(page).count() };
  await page.goto(service.url + '/settings?category=ai');
  await page.getByRole('heading', { name: 'AI 集成', exact: true }).waitFor();
  const normalSettings = { path: path(page), bar: await returnBar(page).count(), nav: await mainNav(page).count() };

  expect(JSON.stringify({ entry, navDuringWelcome, initial, taskDescriptions, schedule, afterSave, readsOnReturn,
    ready, duration, reducedDuration, destination, completed, reopened, normalSchedule, normalSettings }, null, 2) + '\n')
    .toMatchSnapshot('welcome-progression.json');
});

test('引导期间设置只放行明确访问的业务日期与 AI 集成', async ({ page, service }) => {
  await page.goto(service.url + '/welcome');
  const businessLink = page.getByRole('group', { name: '业务日期' }).getByRole('link', { name: '修改', exact: true });
  await businessLink.click();
  await page.getByRole('heading', { name: '业务日界与业务时区' }).waitFor();
  const businessDay = await observeDestination(page);
  const settingsNav = page.getByRole('navigation', { name: '设置分类' });
  await settingsNav.getByRole('link', { name: 'AI 集成', exact: true }).click();
  await page.getByRole('heading', { name: 'AI 集成', exact: true }).waitFor();
  const ai = await observeDestination(page);
  await settingsNav.getByRole('link', { name: '本地服务', exact: true }).click();
  await page.waitForURL('**/welcome');
  const blockedInPage = path(page);

  const blockedDirect = [];
  for (const destination of ['/settings', '/settings?category=data-snapshot', '/settings?category=invalid',
    '/settings?category=business-day&category=ai']) {
    await page.goto(service.url + destination);
    await page.waitForURL('**/welcome');
    blockedDirect.push({ destination, redirected: path(page) });
  }
  expect(JSON.stringify({ businessDay, ai, blockedInPage, blockedDirect }, null, 2) + '\n')
    .toMatchSnapshot('welcome-settings-allowance.json');
});
