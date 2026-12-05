import { expect, type Page } from '@playwright/test'
import { prepareWorkspace, test } from './isolated-server'

test('从当前源码服务读取运行状态', async ({ request, service }) => {
  const response = await request.get(service.url + '/api/settings/runtime', {
    headers: { 'Sec-Fetch-Site': 'same-origin' },
  })
  const { data } = await response.json()
  expect(JSON.stringify({
    status: response.status(),
    processKind: data?.processKind,
    sameProcess: data?.pid === service.pid,
    launchMode: data?.launchMode,
    launchModeIssue: data?.launchModeIssue,
    lastExit: data?.lastExit,
  }, null, 2) + '\n').toMatchSnapshot('runtime-settings-before-setup.json')
})

test('本地服务分别显示加载、读取失败和重试恢复', async ({ page, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  let rejectRead = () => {}
  const failure = new Promise<void>(resolve => { rejectRead = resolve })
  await page.route('**/api/settings/runtime', async route => {
    await failure
    await route.fulfill({ status: 500, contentType: 'application/problem+json', json: {
      type: 'urn:planloom:problem:internal-error', status: 500, title: '内部错误', code: 'INTERNAL_ERROR', detail: '测试读取失败',
    } })
  }, { times: 1 })
  await page.goto(service.url + '/settings?category=local-service')
  const panel = runtimePanel(page)
  const manual = panel.getByRole('radio', { name: '手动启动', exact: true })
  const captures = []
  try {
    await panel.getByLabel('正在读取运行配置', { exact: true }).waitFor()
    await capture('本地服务加载中')
    rejectRead()
    await panel.getByRole('alert').filter({ hasText: '无法读取运行配置。' }).waitFor()
    await capture('本地服务读取失败')
    await panel.getByRole('button', { name: '重试', exact: true }).click()
    await manual.and(page.locator('[aria-checked=true]')).waitFor()
    await capture('本地服务')
  } finally {
    rejectRead()
  }
  expect(JSON.stringify(captures, null, 2) + '\n').toMatchSnapshot('runtime-settings-sections.json')

  async function capture(board: string) {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
      await page.setViewportSize(viewport)
      await page.evaluate(() => document.fonts.ready.then(() => undefined))
      captures.push({
        board, width: viewport.width, manualOptions: await manual.count(),
        aria: (await panel.ariaSnapshot()).replaceAll(String(service.pid), '<PID>'),
        overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      });
    }
  }
})

test('用键盘打开和关闭服务诊断，复制日志目录的绝对路径', async ({ page, service }) => {
  await openRuntime(page, service.url)
  const panel = runtimePanel(page)
  const trigger = panel.getByRole('button', { name: '服务诊断', exact: true })
  const details = page.getByRole('dialog', { name: '服务诊断', exact: true })
  const log = (await service.readWorkspace()).logDirectory
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: service.url })
  const entry = await trigger.ariaSnapshot()
  await trigger.press('Enter')
  const copy = details.getByRole('button', { name: '复制日志目录' })
  await copy.waitFor()
  const expanded = (await details.ariaSnapshot())
    .replaceAll(/\d{1,2}月\d{1,2}日\s+\d{2}:\d{2}/g, '<时间>')
    .replaceAll(service.url, '<服务地址>')
  await copy.press('Enter')
  await details.getByText('已复制', { exact: true }).waitFor()
  const clipboard = await page.evaluate(() => navigator.clipboard.readText())
  const sizes = []
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(viewport)
    sizes.push({
      width: viewport.width,
      overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    })
  }
  await page.keyboard.press('Escape')
  await details.waitFor({ state: 'hidden' })
  await trigger.and(page.locator(':focus')).waitFor()
  expect(JSON.stringify({ entry, expanded, copiedAbsolutePath: clipboard === log.path, sizes,
    dialogAfterClose: await details.count(), restoredFocus: await trigger.evaluate(
      element => element === document.activeElement) }, null, 2) + '\n')
    .toMatchSnapshot('runtime-settings-details.json')
})

function runtimePanel(page: Page) {
  return page.getByRole('region', { name: '本地服务', exact: true, includeHidden: true })
}

async function openRuntime(page: Page, url: string) {
  await prepareWorkspace(page, url, 'Asia/Shanghai', '04:00')
  await page.goto(url + '/settings?category=local-service')
}
