import { expect, type Page } from '@playwright/test'
import { stageCodex } from './integration-fixture'
import { prepareWorkspace, test } from './isolated-server'

const sections = [
  {
    category: '数据存储', endpoint: '/api/settings/planning-space',
    loading: '正在读取规划空间', failure: '无法读取规划空间',
    loadingBoard: '规划空间加载中', failureBoard: '规划空间读取失败', ready: '复制规划空间位置',
  },
  {
    category: '业务日期', endpoint: '/api/settings/business-day',
    loading: '正在读取业务日期', failure: '无法读取业务日期设置。',
    loadingBoard: '加载中', failureBoard: '业务日期读取失败', ready: /^日界/,
  },
  {
    category: 'AI 集成', endpoint: '/api/integrations',
    loading: '正在读取客户端安装状态', failure: '无法读取客户端安装状态。',
    loadingBoard: 'AI 集成加载中', failureBoard: 'AI 集成读取失败', ready: '查看 Codex 集成诊断',
  },
  {
    category: '本地服务', endpoint: '/api/settings/runtime',
    loading: '正在读取运行配置', failure: '无法读取运行配置。',
    loadingBoard: '本地服务加载中', failureBoard: '本地服务读取失败', ready: '手动启动', role: 'radio',
  },
] as const

const viewports = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]

test('设置读取分别显示加载、失败和重试恢复，AI 刷新失败保留上次读取结果', async ({ page, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const observations = []
  const release = new Map<string, () => void>()
  for (const section of sections) {
    const failure = new Promise<void>(resolve => { release.set(section.endpoint, resolve) })
    await page.route('**' + section.endpoint, async route => {
      await failure
      try {
        await route.fulfill({ status: 500, contentType: 'application/problem+json', json: {
          code: 'INTERNAL_ERROR', detail: '测试读取失败',
        } })
      } catch (error) {
        if (!(error instanceof Error) || !error.message.includes('Route is already handled')) throw error
      }
    })
  }
  await page.goto(service.url + '/settings')
  try {
    // 先恢复规划空间核验，再观察依赖数据库的业务日期设置。
    for (const section of sections) {
      const panel = page.getByRole('region', { name: section.category, exact: true })
      const ready = panel.getByRole('role' in section ? section.role : 'button', { name: section.ready, exact: true })
      const retry = panel.getByRole('button', { name: '重试', exact: true })
      await panel.getByLabel(section.loading, { exact: true }).waitFor()
      const loading = await capture(section.loadingBoard, panel)
      const controlsWhileLoading = await ready.count()
      release.get(section.endpoint)!()
      await panel.getByRole('alert').filter({ hasText: section.failure }).waitFor()
      const failed = await capture(section.failureBoard, panel)
      await page.unroute('**' + section.endpoint)
      const read = page.waitForResponse(response => new URL(response.url()).pathname === section.endpoint)
      await retry.click()
      await ready.waitFor()
      observations.push({ category: section.category, loading, controlsWhileLoading, failed, recovered: (await read).status(),
        retryAfterRecovery: await retry.count() })
    }
  } finally {
    for (const done of release.values()) done()
  }
  const actions = page.locator('.topbar-actions')
  const connection = actions.getByRole('button', { name: '已连接，刷新状态', exact: true })
  await connection.waitFor()
  const connectionStatus = {
    aria: await connection.ariaSnapshot(),
    sizes: await actions.evaluate(element => Array.from(element.children, action => ({
      fontSize: getComputedStyle(action).fontSize,
      height: action.getBoundingClientRect().height,
    }))),
  }
  await expect.soft(actions).toHaveScreenshot('topbar-connection-connected.png', { maxDiffPixels: 8 })
  const ai = page.getByRole('region', { name: 'AI 集成', exact: true })
  const { project } = await stageCodex(service)
  await ai.getByRole('button', { name: '编辑项目目录', exact: true }).click()
  const directory = ai.getByRole('textbox', { name: '项目目录', exact: true })
  await directory.fill(project)
  await directory.press('Enter')
  await ai.getByRole('button', { name: '安装 Codex 集成', exact: true, disabled: false }).waitFor()
  const installActions = ai.getByRole('button', { name: /^(?:重新)?安装 .* 集成$/ })
  const beforeRefresh = await installActions.count()
  await page.route(url => url.pathname === '/api/integrations' && url.searchParams.get('directory') === project,
    route => route.abort(), { times: 1 })
  await connection.click()
  await ai.getByRole('alert').filter({ hasText: '无法读取客户端安装状态。' }).waitFor()
  const stale = {
    clients: await ai.getByRole('heading', { level: 3 }).allTextContents(),
    previouslyRead: await ai.getByText('缓存数据', { exact: true }).count(),
    beforeRefresh,
    availableActions: await installActions.count(),
    installEnabled: await installActions.evaluateAll(
      buttons => buttons.some(button => !(button as HTMLButtonElement).disabled)),
  }
  expect(JSON.stringify({ observations, connectionStatus, stale }, null, 2) + '\n').toMatchSnapshot('settings-sections.json')

  async function capture(state: string, panel: import('@playwright/test').Locator) {
    const samples = [];
    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      samples.push({ state, width: viewport.width, overflow: await horizontalOverflow(page) });
    }
    return { samples, aria: await panel.ariaSnapshot() };
  }
})

test('设置在核对当前进程的规划空间后才读取和修改业务日期', async ({ page, service }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const planning = Promise.withResolvers<number>()
  const release = Promise.withResolvers<void>()
  await page.route('**/api/settings/planning-space', async route => {
    const pid = Number(route.request().headers()['x-planloom-service-pid'])
    if (pid) {
      planning.resolve(pid)
      await release.promise
    }
    await route.continue()
  })
  const businessPath = '/api/settings/business-day'
  let businessReads = 0
  page.on('request', request => {
    if (request.method() === 'GET' && new URL(request.url()).pathname === businessPath) businessReads++
  })
  await page.goto(service.url + '/settings')
  const region = (name: string) => page.getByRole('region', { name, exact: true })
  const modify = region('业务日期').getByRole('button', { name: /^日界/ })
  const nav = page.getByRole('navigation', { name: '主导航', exact: true })
  const runtime = region('本地服务').getByRole('radio', { name: '手动启动', exact: true })
  const currentPid = await planning.promise
  await runtime.waitFor()
  const before = {
    pidVerified: currentPid === service.pid,
    businessReads,
    canModify: await modify.isVisible() && await modify.isEnabled(),
    localService: await runtime.isVisible(),
    mainNavigation: await nav.count(),
  }
  release.resolve()

  await nav.waitFor()
  await modify.click()
  const editor = page.getByRole('dialog', { name: '编辑业务日期' })
  await editor.getByRole('combobox', { name: '业务时区', exact: true, disabled: false }).waitFor()
  await editor.getByRole('combobox', { name: '日界（整点）', exact: true }).selectOption('06:00')
  const writing = page.waitForResponse(response => response.request().method() === 'PUT' &&
    new URL(response.url()).pathname === businessPath)
  await editor.getByRole('button', { name: '保存', exact: true }).click()
  const response = await writing
  const savedBoundary = region('业务日期').getByRole('button', { name: '日界 06:00', exact: true })
  await savedBoundary.waitFor()
  const range = region('业务日期').getByRole('group', { name: '当前业务日', exact: true })
  const after = {
    path: new URL(page.url()).pathname,
    sections: await page.getByRole('navigation', { name: '设置分类' }).getByRole('link').allTextContents(),
    guideControls: await page.getByText(/首次引导|设置完成，返回引导/).count(),
    status: response.status(),
    matchedPid: response.request().headers()['x-planloom-service-pid'] === String(service.pid),
    boundary: await savedBoundary.getByText('06:00', { exact: true }).textContent(),
    currentBusinessDay: await range.locator('time').evaluateAll(endpoints => endpoints.map(endpoint => ({
      instant: endpoint.getAttribute('datetime'),
      text: endpoint.textContent,
    }))),
    overflow: await horizontalOverflow(page),
  }
  expect(JSON.stringify({ before, after }, null, 2) + '\n').toMatchSnapshot('settings-workspace-admission.json')
})

function horizontalOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
}

test('四类设置按键盘顺序移焦和激活，短侧栏在整页滚动中吸顶', async ({ page, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  await page.goto(service.url + '/settings')
  const nav = page.getByRole('navigation', { name: '设置分类' })
  await page.getByRole('navigation', { name: '主导航' }).waitFor()
  await Promise.all(sections.map(section => page.getByRole('region', { name: section.category, exact: true })
    .getByRole('role' in section ? section.role : 'button', { name: section.ready, exact: true }).waitFor()))
  const aria = await page.getByRole('main').getByRole('region').evaluateAll(items =>
    items.filter(item => item.parentElement?.classList.contains('settings-sections')).map(item => item.getAttribute('aria-label')))
  const categories = ['业务日期', 'AI 集成', '本地服务', '数据存储']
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
    keyboard.push({ focusedLink, selected: await nav.locator('[aria-current="location"]').textContent() })
  }

  const scroll = []
  for (const viewport of viewports) {
    await page.setViewportSize(viewport)
    await page.goto(service.url + '/settings')
    await Promise.all(sections.map(section => page.getByRole('region', { name: section.category, exact: true })
      .getByRole('role' in section ? section.role : 'button', { name: section.ready, exact: true }).waitFor()))
    await page.mouse.move(viewport.width / 2, viewport.height / 2)
    const samples = [await inspectLayout()]
    const maxScroll = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)
    for (let position = 0; position < maxScroll;) {
      const step = Math.min(100, maxScroll - position)
      position += step
      await page.mouse.wheel(0, step)
      await page.waitForFunction(y => Math.abs(window.scrollY - y) <= 1, position)
      samples.push(await inspectLayout())
    }
    if (maxScroll > 0) {
      await nav.getByRole('link', { name: '数据存储', exact: true }).and(nav.locator('[aria-current="location"]')).waitFor()
    }
    const bottom = await nav.locator('[aria-current="location"]').textContent()
    await page.keyboard.press('Home')
    await page.waitForFunction(() => scrollY === 0)
    await nav.getByRole('link', { name: '业务日期', exact: true }).and(nav.locator('[aria-current="location"]')).waitFor()
    scroll.push({ viewport, maxScroll, horizontalOverflow: await horizontalOverflow(page), samples, bottom })
  }
  const entries = []
  for (const [category, label] of [
    ['business-day', '业务日期'], ['ai', 'AI 集成'], ['local-service', '本地服务'], ['data', '数据存储'], ['data-snapshot', '数据存储'],
  ]) {
    await page.goto(service.url + '/settings?category=' + category)
    await Promise.all(sections.map(section => page.getByRole('region', { name: section.category, exact: true })
      .getByRole('role' in section ? section.role : 'button', { name: section.ready, exact: true }).waitFor()))
    const target = page.getByRole('region', { name: label, exact: true })
    const position = await target.evaluate(element => {
      const { top, bottom } = element.getBoundingClientRect()
      return { scrolled: window.scrollY > 0, inViewport: top < window.innerHeight && bottom > 0 }
    })
    entries.push({ category, selected: await nav.locator('[aria-current="location"]').textContent(), position })
  }
  const responsive = []
  const storage = nav.getByRole('link', { name: '数据存储', exact: true })
  for (const width of [320, 390, 700, 701, 1024, 1280]) {
    await page.setViewportSize({ width, height: 844 })
    await storage.press('Enter')
    responsive.push(await storage.evaluate(element => {
      const nav = element.closest('nav')!
      const content = nav.nextElementSibling!
      const path = document.querySelector('[aria-label="数据存储"] .settings-space-location')!
      return {
        width: innerWidth,
        navigation: nav.getBoundingClientRect().right <= content.getBoundingClientRect().left ? '侧栏' : '顶部',
        selected: element.getAttribute('aria-current'),
        color: getComputedStyle(element).backgroundColor,
        rowOverflow: path.scrollWidth - path.clientWidth,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      }
    }))
  }
  expect(JSON.stringify({ aria, keyboard, scroll, entries, responsive }, null, 2) + '\n').toMatchSnapshot('settings-navigation.json')

  async function inspectLayout() {
    return nav.evaluate(element => {
      const panel = element.nextElementSibling
      const topbar = document.querySelector('.topbar')
      if (!panel || !topbar) throw new Error('设置页面缺少分类内容或顶栏')
      const navigation = element.getBoundingClientRect()
      const content = panel.getBoundingClientRect()
      return {
        pageY: window.scrollY,
        navigationTop: Math.round(navigation.top),
        categoryTop: Math.round(content.top),
        navigationWithinWorkspace: navigation.top >= content.top - 1 && navigation.bottom <= content.bottom + 1,
        topbarTop: Math.round(topbar.getBoundingClientRect().top),
        navigationInternalScroll: element.scrollHeight - element.clientHeight,
        navigationLeft: Math.round(navigation.left),
        navigationWidth: Math.round(navigation.width),
        contentLeft: Math.round(content.left),
        contentWidth: Math.round(content.width),
        columnGap: Math.round(content.left - navigation.right),
      }
    })
  }
})

test('数据锚点穿过窄屏断点和上方读回，仍可用滚轮、键盘、指针接管', async ({ page, service }) => {
  await prepareWorkspace(page, service.url)
  await page.setViewportSize({ width: 1024, height: 900 })
  const received = Promise.withResolvers<void>()
  const resume = Promise.withResolvers<void>()
  await page.route('**/api/integrations', async route => {
    received.resolve()
    await resume.promise
    await route.continue()
  }, { times: 1 })
  await page.goto(service.url + '/settings?category=data')
  await received.promise
  await page.getByRole('button', { name: '复制规划空间位置', exact: true }).waitFor()
  const nav = page.getByRole('navigation', { name: '设置分类' })
  const data = page.getByRole('region', { name: '数据存储', exact: true })
  const selected = nav.locator('[aria-current="location"]')
  const sample = () => data.evaluate(async element => {
    await new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done())))
    const top = Math.round(element.getBoundingClientRect().top)
    const active = document.querySelector('.settings-nav [aria-current="location"] > span')
    return { top, y: Math.round(scrollY), inView: top >= 0 && top < innerHeight, selected: active?.textContent,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }
  })
  const wide = await sample()
  await page.setViewportSize({ width: 390, height: 844 })
  const waiting = await sample()
  resume.resolve()
  await page.getByRole('region', { name: 'AI 集成', exact: true }).getByRole('heading', { name: 'Codex', exact: true }).waitFor()
  const ready = await sample()
  await page.mouse.move(200, 650)
  await page.mouse.wheel(0, -240)
  await page.waitForFunction(y => scrollY < y, ready.y)
  const wheel = await sample()
  await page.keyboard.press('Home')
  await page.waitForFunction(() => scrollY === 0)
  await selected.filter({ hasText: '业务日期' }).waitFor()
  const keyboard = await sample()
  await nav.getByRole('link', { name: '数据存储', exact: true }).click()
  await selected.filter({ hasText: '数据存储' }).waitFor()
  const pointer = { ...await sample(), focus: await data.evaluate(element => element === document.activeElement) }
  expect(JSON.stringify({
    wide: { visible: wide.inView, category: wide.selected, overflow: wide.overflow },
    narrow: { visible: waiting.inView && ready.inView, category: ready.selected, delta: ready.top - waiting.top, overflow: [waiting.overflow, ready.overflow] },
    wheel: { movedUp: wheel.y < ready.y, overflow: wheel.overflow },
    keyboard: { scrollTop: keyboard.y, category: keyboard.selected, overflow: keyboard.overflow },
    pointer: { restored: pointer.inView, category: pointer.selected, focus: pointer.focus, overflow: pointer.overflow },
  }, null, 2) + '\n').toMatchSnapshot('settings-async-anchor-controls.json')
})

test('设置断线与换进程时原区块位置不跳动，缓存状态只提示一次', async ({ page, service }) => {
  await prepareWorkspace(page, service.url)
  const observations = []
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport)
    await page.goto(service.url + '/settings?category=data')
    for (const section of sections) {
      await page.getByRole('region', { name: section.category, exact: true })
        .getByRole('role' in section ? section.role : 'button', { name: section.ready, exact: true }).waitFor()
    }
    const data = page.getByRole('region', { name: '数据存储', exact: true })
    const change = data.getByRole('button', { name: '更换位置', exact: true })
    await change.waitFor()
    await data.focus()
    const position = () => data.evaluate(async element => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      return Math.round(element.getBoundingClientRect().top)
    })
    const before = await position()
    await service.stopProcess()
    await page.getByRole('button', { name: '服务不可用，刷新状态', exact: true }).waitFor()
    const offline = {
      offset: await position() - before,
      focused: await data.evaluate(element => document.activeElement === element),
      cacheMessages: await page.getByRole('main').getByText(/^缓存数据(?:可能已过期。)?$/).count(),
      moveDisabled: await change.isDisabled(),
      status: await data.getByText('状态待核实', { exact: true }).allTextContents(),
      overflow: await horizontalOverflow(page),
    }
    await service.restartInitialized()
    await page.getByRole('button', { name: '已连接，刷新状态', exact: true }).waitFor()
    await change.and(data.locator(':enabled')).waitFor()
    const recovered = {
      offset: await position() - before,
      focused: await data.evaluate(element => document.activeElement === element),
      cacheMessages: await page.getByRole('main').getByText(/^缓存数据(?:可能已过期。)?$/).count(),
      status: await data.getByText('状态待核实', { exact: true }).allTextContents(),
      overflow: await horizontalOverflow(page),
    }
    observations.push({ width: viewport.width, offline, recovered })
  }
  expect(JSON.stringify(observations, null, 2) + '\n').toMatchSnapshot('settings-disconnected-position.json')
})
