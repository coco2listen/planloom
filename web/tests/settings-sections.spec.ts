import { readFile } from 'node:fs/promises'
import { expect, type Page } from '@playwright/test'
import { test } from './isolated-server'
import { variantEvidence } from './visual-evidence'

const sections = [
  {
    category: '业务日期', endpoint: '/api/settings/business-day',
    loading: '正在读取业务日期', failure: '无法读取业务日期设置。',
    loadingBoard: '加载中', failureBoard: '业务日期读取失败', ready: '修改日界与时区',
  },
  {
    category: '数据与快照', endpoint: '/api/planning-space',
    loading: '正在读取规划空间', failure: '无法读取规划空间。',
    loadingBoard: '规划空间加载中', failureBoard: '规划空间读取失败', ready: '复制规划空间位置',
  },
  {
    category: 'AI 集成', endpoint: '/api/integrations',
    loading: '正在读取客户端安装状态', failure: '无法读取客户端安装状态。',
    loadingBoard: 'AI 集成加载中', failureBoard: 'AI 集成读取失败', ready: '安装全部',
  },
] as const

const viewports = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]

test('设置读取分别显示加载、失败和重试恢复，AI 刷新失败保留上次读取结果', async ({ page, service }, info) => {
  await page.goto(service.url + '/setup')
  await page.getByRole('button', { name: '确认创建', exact: true }).click()
  await page.waitForURL(/\/day\/2026-11-19$/)
  const navigation = page.getByRole('navigation', { name: '设置分类' })
  const observations = []
  for (const section of sections) {
    let rejectRead = () => {}
    const failure = new Promise<void>(resolve => { rejectRead = resolve })
    let captured = 0
    await page.route('**' + section.endpoint, async route => {
      if (++captured > 1) return route.continue()
      await failure
      await route.fulfill({ status: 500, contentType: 'application/problem+json', body: JSON.stringify({
        code: 'INTERNAL_ERROR', detail: '测试读取失败',
      }) })
    })
    if (section === sections[0]) await page.goto(service.url + '/settings')
    else await navigation.getByRole('link', { name: section.category, exact: true }).click()
    const panel = page.getByRole('region', { name: section.category, exact: true })
    const ready = panel.getByRole('button', { name: section.ready, exact: true })
    const retry = panel.getByRole('button', { name: '重试', exact: true })
    try {
      await panel.getByLabel(section.loading, { exact: true }).waitFor()
      const loading = await capture(section.loadingBoard, section.category === 'AI 集成')
      const controlsWhileLoading = await ready.count()
      rejectRead()
      await panel.getByRole('alert').filter({ hasText: section.failure }).waitFor()
      const failed = await capture(section.failureBoard, section.category === 'AI 集成')
      const read = page.waitForResponse(response => new URL(response.url()).pathname === section.endpoint)
      await retry.click()
      await ready.waitFor()
      observations.push({ category: section.category, loading, controlsWhileLoading, failed, recovered: (await read).status(),
        retryAfterRecovery: await retry.count() })
    } finally {
      rejectRead()
      await page.unroute('**' + section.endpoint)
    }
  }
  await page.route('**/api/integrations', route => route.abort(), { times: 1 })
  await page.getByRole('button', { name: '已连接，刷新状态' }).click()
  const ai = page.getByRole('region', { name: 'AI 集成', exact: true })
  await ai.getByRole('alert').filter({ hasText: '无法读取客户端安装状态。' }).waitFor()
  const stale = {
    clients: await ai.getByRole('heading', { level: 3 }).allTextContents(),
    previouslyRead: await ai.getByText('保留上次读取的客户端安装状态。', { exact: true }).count(),
    availableActions: await ai.getByRole('button', { name: '安装全部', exact: true }).count(),
    installEnabled: await ai.getByRole('button', { name: '安装全部', exact: true }).evaluateAll(
      buttons => buttons.some(button => !(button as HTMLButtonElement).disabled)),
  }
  expect(JSON.stringify({ observations, stale }, null, 2) + '\n').toMatchSnapshot('settings-sections.json')

  async function capture(board: string, projectInstaller: boolean) {
    const samples = []
    for (const viewport of viewports) {
      await page.setViewportSize(viewport)
      await page.evaluate(() => document.fonts.ready.then(() => undefined))
      if (projectInstaller) {
        samples.push({ width: viewport.width, overflow: await horizontalOverflow(page) })
        continue
      }
      const suffix = viewport.width === 1440 ? '' : '_1366×768'
      const reference = await readFile(new URL(
        '../../.scratch/planloom-figma-ia/assets/review/candidate/settings_变体_' + board.replaceAll(' ', '_') + suffix + '.png', import.meta.url))
      // 快照卡从 y=330 开始，留给快照工单用真实快照数据验收。
      const comparison = await variantEvidence(info, board + '-' + viewport.width,
        await page.screenshot({ animations: 'disabled' }), reference, { top: 56, ...(board.startsWith('规划空间') && { bottom: 330 }) })
      samples.push({
        width: viewport.width,
        overflow: await horizontalOverflow(page),
        withinBoardTolerance: comparison.differingPixels <= 3_000,
      })
    }
    return samples
  }
})

function horizontalOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
}

test('四类设置按键盘顺序移焦和激活，短侧栏在整页滚动中吸顶', async ({ page, service }) => {
  await page.goto(service.url + '/setup')
  await page.getByRole('button', { name: '确认创建', exact: true }).click()
  await page.waitForURL(/\/day\/2026-11-19$/)
  await page.goto(service.url + '/settings')
  const nav = page.getByRole('navigation', { name: '设置分类' })
  const categories = ['业务日期', '本地服务', '数据与快照', 'AI 集成']
  const keyboard = []
  await nav.getByRole('link', { name: categories[0], exact: true }).focus()
  for (const [index, category] of categories.entries()) {
    if (index > 0) {
      await nav.getByRole('link', { name: categories[index - 1], exact: true }).focus()
      await page.keyboard.press('Tab')
    }
    const focusedLink = await nav.locator(':focus').textContent()
    await page.keyboard.press('Enter')
    const panel = page.getByRole('region', { name: category, exact: true })
    await panel.waitFor()
    await page.waitForFunction(name => document.activeElement?.getAttribute('aria-label') === name, category)
    keyboard.push({ focusedLink, selected: await nav.locator('[aria-current="page"]').textContent() })
  }

  const integration = page.getByRole('region', { name: 'AI 集成', exact: true })
  for (const client of ['Codex', 'Claude Code']) {
    await integration.getByRole('region', { name: client, exact: true }).getByRole('button', { name: '查看详情' }).click()
  }

  const scroll = []
  for (const viewport of viewports) {
    await page.setViewportSize(viewport)
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.mouse.move(viewport.width / 2, viewport.height / 2)
    const samples = [await inspectLayout()]
    const maxScroll = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)
    const lastStep = Math.min(maxScroll, 200)
    for (let distance = 100; distance <= lastStep; distance += 100) {
      await page.mouse.wheel(0, 100)
      await page.waitForFunction(y => window.scrollY === y, distance)
      samples.push(await inspectLayout())
    }
    scroll.push({ viewport, horizontalOverflow: await horizontalOverflow(page), samples })
  }
  expect(JSON.stringify({ keyboard, scroll }, null, 2) + '\n').toMatchSnapshot('settings-navigation.json')

  async function inspectLayout() {
    return nav.evaluate(element => {
      const panel = element.nextElementSibling
      const topbar = document.querySelector('.topbar')
      if (!panel || !topbar) throw new Error('设置页面缺少分类内容或顶栏')
      return {
        pageY: window.scrollY,
        navigationTop: Math.round(element.getBoundingClientRect().top),
        categoryTop: Math.round(panel.getBoundingClientRect().top),
        topbarTop: Math.round(topbar.getBoundingClientRect().top),
        navigationInternalScroll: element.scrollHeight - element.clientHeight,
      }
    })
  }
})
