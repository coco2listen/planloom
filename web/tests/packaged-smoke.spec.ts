import { expect, type Page, type Response } from '@playwright/test'
import { prepareWorkspace, test } from './isolated-server'

function pageTitle(page: Page, title: string) {
  return title === '规则与决策'
    ? page.getByRole('main', { name: title, exact: true })
    : page.getByRole('heading', { level: 1, name: title, exact: true })
}

async function observeDocument(page: Page, response: Response | null, heading: string) {
  const title = pageTitle(page, heading)
  await title.waitFor()
  const { pathname, search } = new URL(page.url())
  const contentType = response?.headers()['content-type']?.split(';')[0]
  const titleText = (await title.getAttribute('aria-label') ?? await title.innerText()).replace(/\s+/g, ' ').trim()
  return `${pathname}${search} | ${response?.status()} ${contentType} | ${titleText} | ${await page.title()}`
}

test.describe('空规划空间的打包版首页', () => {
  test.use({ initialClock: '2026-11-18T17:00:00Z' })

  test('按自动建库的业务时区和日界打开日计划', { tag: '@packaged-smoke' }, async ({ page, service }) => {
    const response = await page.goto(service.url)
    const heading = page.getByRole('heading', { level: 1 })
    await heading.waitFor()
    const observed = {
      status: response?.status(),
      path: new URL(page.url()).pathname,
      heading: (await heading.innerText()).replace(/\s+/g, ' ').trim(),
      scheduleNotice: await page.getByText('作息未配置。配置作息后，Plan Tomorrow 才能排程。', { exact: true }).isVisible(),
      scheduleLink: await page.getByRole('link', { name: '前往作息配置', exact: true }).getAttribute('href', { timeout: 1000 }).catch(() => null),
    }
    expect(JSON.stringify(observed, null, 2) + '\n').toMatchSnapshot('packaged-empty-home.json')
  })
})

test('新会话可直达并刷新业务页，也可从主导航切换页面', { tag: '@packaged-smoke' }, async ({ page, service }) => {
  const documents: string[] = []
  async function openAndReload(path: string, title: string) {
    documents.push(await observeDocument(page, await page.goto(service.url + path), title))
    documents.push(await observeDocument(page, await page.reload(), title))
  }

  const routes = [
    ['/day/2026-11-18', '18日 星期三', '日计划'],
    ['/schedule', '作息', '作息'],
    ['/settings?category=data-snapshot', '设置', '设置'],
    ['/goals', '目标', '目标'],
    ['/tasks', '任务', '任务'],
    ['/rules', '规则与决策', '规则与决策'],
    ['/stats', '统计', '统计'],
  ]
  for (const [path, title] of routes) await openAndReload(path, title)

  const navigation = []
  for (const [, title, link] of routes) {
    const scope = link === '设置' ? page.locator('.topbar-actions') : page.getByRole('navigation', { name: '主导航', exact: true })
    await scope.getByRole('link', { name: link, exact: true }).click()
    const heading = pageTitle(page, link === '日计划' ? '19日 星期四' : title)
    await heading.waitFor()
    navigation.push(link + ' | ' + new URL(page.url()).pathname)
  }

  expect([...documents, ...navigation].join('\n') + '\n').toMatchSnapshot('packaged-navigation.txt')
})

test('冷启动复用刚核实的健康状态，历史返回重新确认同一进程', { tag: '@packaged-smoke' }, async ({ page, browser, service }) => {
  await prepareWorkspace(page, service.url)
  const cold = await browser.newPage()
  try {
    const healthPath = service.url + '/api/health'
    let checks = 0
    cold.on('request', request => { if (request.url() === healthPath) checks += 1 })
    await cold.goto(service.url + '/day/2026-11-19')
    await cold.getByRole('heading', { name: '19日 星期四', exact: true }).waitFor()
    await cold.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    const coldStart = checks
    const tasksCheck = cold.waitForResponse(healthPath)
    await cold.getByRole('link', { name: '任务', exact: true }).click()
    const tasksPid = (await (await tasksCheck).json()).data.pid
    const historyCheck = cold.waitForResponse(healthPath)
    await cold.goBack()
    const historyPid = (await (await historyCheck).json()).data.pid
    await cold.getByRole('heading', { name: '19日 星期四', exact: true }).waitFor()
    const observed = { coldStart, tasksVerified: tasksPid === service.pid, historyVerified: historyPid === service.pid }
    expect(JSON.stringify(observed, null, 2) + '\n').toMatchSnapshot('packaged-health-confirmation.json')
  } finally {
    await cold.close()
  }
})

test('打包 JAR 提供浏览器标签页图标', { tag: '@packaged-smoke' }, async ({ page, service }) => {
  await page.goto(service.url + '/')
  const icons = await page.locator('link[rel="icon"]').evaluateAll(links => Promise.all(links.map(async element => {
    const link = element as HTMLLinkElement
    const response = await fetch(link.href)
    const { width, height } = await createImageBitmap(await response.blob())
    return `${link.sizes} | ${response.status} ${response.headers.get('content-type')} | ${width}×${height}`
  })))
  expect(icons.join('\n') + '\n').toMatchSnapshot('packaged-favicon.txt')
})

test('隔离夹具在写入前报告测试时钟回拨', { tag: '@packaged-smoke' }, async ({ request, service }) => {
  await service.setClock('2026-11-20T04:00:00Z')
  const rejected = await service.setClock('2026-11-19T04:00:00Z')
    .then(() => '已写入', (error: Error) => error.message)
  const response = await request.get(service.url + '/api/app-shell', { headers: { 'Sec-Fetch-Site': 'same-origin' } })
  const body = await response.json()

  const observed = { rejected, status: response.status(), businessDate: body.data?.currentBusinessDate }
  expect(JSON.stringify(observed, null, 2) + '\n').toMatchSnapshot('test-clock-rollback.json')
})

test('日计划不再提供草稿入口，旧书签可以返回日计划', async ({ page, service }) => {
  const date = '2026-11-19'
  await page.goto(service.url + '/day/' + date)
  await page.getByRole('heading', { name: '19日 星期四', exact: true }).waitFor()
  const draftLinks = await page.locator('a[href$="/draft"]').count()
  await page.goto(service.url + '/day/' + date + '/draft')
  const returnLink = page.getByRole('link', { name: '返回日计划', exact: true })
  const returnPath = await returnLink.getAttribute('href', { timeout: 1000 }).catch(() => null)
  const title = await page.title()
  let reached: string | null = null
  if (returnPath) {
    await returnLink.click()
    await page.getByRole('heading', { name: '19日 星期四', exact: true }).waitFor()
    reached = new URL(page.url()).pathname
  }
  expect(JSON.stringify({ draftLinks, title, returnPath, reached }, null, 2) + '\n').toMatchSnapshot('retired-draft-navigation.json')
})

test('源码服务在 AI 集成设置中提供客户端配置步骤', { tag: '@packaged-smoke' }, async ({ page, service }) => {
  await page.goto(service.url + '/settings?category=ai')
  await expect(page.getByText('local/dist/planloom-mcp.js', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '编辑项目目录' })).toBeDisabled()
  await expect(page.getByRole('button', { name: '重新检查安装来源' })).toHaveCount(0)
  await page.setViewportSize({ width: 320, height: 844 })
  await expect(page.getByText('local/dist/planloom-mcp.js', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})
