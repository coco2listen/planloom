import { expect, type Page, type Response } from '@playwright/test'
import { prepareWorkspace, test } from './isolated-server'

async function observeDocument(page: Page, response: Response | null, heading: string) {
  const title = page.getByRole('heading', { level: 1, name: heading, exact: true })
  await title.waitFor()
  const { pathname, search } = new URL(page.url())
  const contentType = response?.headers()['content-type']?.split(';')[0]
  const titleText = (await title.innerText()).replace(/\s+/g, ' ').trim()
  return `${pathname}${search} | ${response?.status()} ${contentType} | ${titleText}`
}

test('打包 JAR 支持首次引导和业务页面的直达与刷新', { tag: '@packaged-smoke' }, async ({ page, service }) => {
  const documents: string[] = []
  async function openAndReload(path: string, title: string) {
    documents.push(await observeDocument(page, await page.goto(service.url + path), title))
    documents.push(await observeDocument(page, await page.reload(), title))
  }

  await openAndReload('/welcome', '欢迎使用 Planloom')
  await prepareWorkspace(page, service.url)
  for (const [path, title] of [
    ['/day/2026-11-19', '19日 星期四'],
    ['/schedule', '作息'],
    ['/settings?category=data-snapshot', '设置'],
    ['/goals', '目标'],
    ['/tasks', '任务'],
    ['/rules', '规则与决策'],
    ['/stats', '统计'],
  ]) {
    await openAndReload(path, title)
  }

  expect(documents.join('\n') + '\n').toMatchSnapshot('packaged-navigation.txt')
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
  await page.goto(service.url + '/welcome')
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
