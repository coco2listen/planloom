import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from '/Users/silas/workspace/planloom-site-experience-integration/node_modules/playwright/index.mjs';

const [base, evidence] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' });
  await page.goto(base + '/settings?category=data');
  const connection = page.getByRole('button', { name: '已连接，刷新状态', exact: true });
  await page.getByRole('heading', { level: 1, name: '设置', exact: true }).waitFor();
  await page.getByRole('button', { name: '复制规划空间位置', exact: true }).waitFor();
  await page.getByRole('region', { name: 'AI 集成', exact: true }).getByRole('heading', { name: 'Codex', exact: true }).waitFor();
  const result = { browser: browser.version(), settings: true, navigation: {} };
  const welcome = await page.request.get(base + '/api/welcome', { headers: { 'Sec-Fetch-Site': 'same-origin' } });
  const { data } = await welcome.json();
  if (welcome.ok() && data.completedAt) {
    await connection.waitFor();
    const nav = page.getByRole('navigation', { name: '主导航' });
    for (const [label, path, heading] of [
      ['日计划', /^\/day\//, /^\d{1,2}日/],
      ['目标', /^\/goals\/?$/, '目标'],
      ['任务', /^\/tasks\/?$/, '任务'],
      ['统计', /^\/stats\/?$/, '统计'],
    ]) {
      await nav.getByRole('link', { name: new RegExp('^' + label) }).click();
      await page.waitForURL(url => path.test(url.pathname));
      await page.getByRole('heading', { level: 1, name: heading, exact: true }).waitFor();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      result.navigation[label] = { visible: true, overflow };
      console.log(label + '页面已渲染。');
    }
  } else if (welcome.ok()) {
    result.navigation = { welcomeCompleted: false };
  } else {
    throw new Error('读取正式版首次引导状态失败，HTTP ' + welcome.status());
  }
  await writeFile(join(evidence, 'production-browser.json'), JSON.stringify(result, null, 2) + '\n');
} finally {
  await browser.close();
}
