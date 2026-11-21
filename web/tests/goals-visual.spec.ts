import { readFile } from 'node:fs/promises'
import { expect, type Page, type TestInfo } from '@playwright/test'
import { test } from './isolated-server'
import { pixelCalibration, variantEvidence } from './visual-evidence'

const boardPixelLimit = 7_000
const viewports = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]

async function dimensions(page: Page) {
  return page.evaluate(() => {
    const root = document.documentElement
    return root.scrollWidth - root.clientWidth
  })
}

async function referenceBoard(pageName: string, variant: string, width: number) {
  const folder = width === 1440 ? 'candidate' : 'narrow-candidate'
  const path = new URL(`../../.scratch/planloom-figma-ia/assets/review/${folder}/${pageName}_变体_${variant}.png`, import.meta.url)
  return readFile(path)
}

async function frame(page: Page) {
  return page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
}

async function geometry(page: Page) {
  return page.evaluate(() => {
    const sidebar = document.querySelector<HTMLElement>('.goal-detail-sidebar')!
    const region = sidebar.parentElement!.getBoundingClientRect()
    const body = sidebar.getBoundingClientRect()
    return {
      pageY: Math.round(window.scrollY),
      sidebarTop: Math.round(body.top),
      sidebarBottom: Math.round(body.bottom),
      heightClass: body.height > window.innerHeight - 32 ? '长' : '短',
      bounded: body.top >= region.top && body.bottom <= region.bottom,
      internalScroll: sidebar.scrollHeight - sidebar.clientHeight,
    }
  })
}

test('目标列表恢复筛选、选中目标和滚动位置，并记录双视口的页面与侧栏', async ({ page, request, service }, info) => {
  await page.goto(service.url + '/setup')
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai')
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByRole('button', { name: '确认创建' }).click()
  await page.waitForURL(/\/day\/2026-11-19$/)
  await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '目标' }).click()
  await page.getByText('还没有目标', { exact: true }).waitFor()

  const overflow: Record<string, Record<string, number>> = { list: {}, detail: {} }
  const pixels: Record<string, { differingPixels: number; totalPixels: number }> = {}
  const listVisual = []
  const detailVisual = []
  const region = { top: 56 }
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  for (const viewport of viewports) {
    await page.setViewportSize(viewport)
    overflow.list[viewport.width] = await dimensions(page)
    const board = 'goal-list-没有任何目标'
    const reference = await referenceBoard('goal-list', '没有任何目标', viewport.width)
    const first = await page.screenshot({ animations: 'disabled' })
    const repeat = await page.screenshot({ animations: 'disabled' })
    const { differingPixels, totalPixels } = await variantEvidence(info, board + '-' + viewport.width, first, reference, region)
    pixels['goal-list-' + viewport.width] = { differingPixels, totalPixels }
    const calibration = await pixelCalibration(info, first, repeat, {
      board, width: viewport.width, toleratedPixels: boardPixelLimit, shiftPixels: 8, reference, region,
    })
    listVisual.push({ width: viewport.width, withinBoardTolerance: differingPixels <= boardPixelLimit, ...calibration })
  }

  const bearer = { Authorization: 'Bearer ' + await service.mcpToken() }
  const create = async (key: string, data: object) => {
    const response = await request.post(service.url + '/api/goals', { headers: { ...bearer, 'Idempotency-Key': key }, data })
    const body = await response.json()
    if (response.status() !== 201) throw new Error(JSON.stringify(body))
    return body.data.goal.goal.goalId as string
  }
  await service.setClock('2026-11-21T02:02:00Z')
  const emptyId = await create('empty', { name: '测试' })
  await page.goto(service.url + '/goals/' + emptyId)
  await page.getByRole('heading', { name: '测试', exact: true }).waitFor()
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  for (const viewport of viewports) {
    await page.setViewportSize(viewport)
    overflow.detail[viewport.width] = await dimensions(page)
    const board = 'goal-detail-空目标'
    const reference = await referenceBoard('goal-detail', '空目标', viewport.width)
    const first = await page.screenshot({ animations: 'disabled' })
    const repeat = await page.screenshot({ animations: 'disabled' })
    const { differingPixels, totalPixels } = await variantEvidence(info, board + '-' + viewport.width, first, reference, region)
    pixels['goal-detail-' + viewport.width] = { differingPixels, totalPixels }
    const calibration = await pixelCalibration(info, first, repeat, {
      board, width: viewport.width, toleratedPixels: boardPixelLimit, shiftPixels: 8, reference, region,
    })
    detailVisual.push({ width: viewport.width, withinBoardTolerance: differingPixels <= boardPixelLimit, ...calibration })
  }

  const emptyInvestment = await page.locator('.goal-investment-pair dd').allTextContents()

  const mainPhase = { clientRef: 'base', name: '共同基础', exitConditions: [{ content: '提交基础测验', referencedMilestoneRef: 'quiz' }] }
  const branchPhases = Array.from({ length: 20 }, (_, index) => ({
    clientRef: 'branch-' + index, name: '并行阶段 ' + index, predecessorRefs: ['base'],
  }))
  const selected = await create('selected', {
    name: 'Java 目标 99', priority: 'HIGH', deadlineDate: '2026-12-24', description: '用于核对筛选恢复。',
    resourceLimits: '用于验证长侧栏的资源限制。\n'.repeat(44),
    phases: [mainPhase, ...branchPhases],
    milestones: [{ clientRef: 'quiz', name: '基础测验', phaseRef: 'base', conditions: [{ content: '正确回答题目' }] }],
  })
  for (let index = 1; index <= 22; index++) {
    const day = String(index).padStart(2, '0')
    await create('row-' + index, { name: 'Java 目标 ' + day, priority: 'HIGH', deadlineDate: '2026-12-' + day })
  }
  await create('other', { name: 'Java 补充资料', priority: 'LOW' })
  await create('not-java', { name: '数据库专项', priority: 'HIGH' })

  await page.setViewportSize(viewports[0])
  await page.goto(service.url + '/goals')
  await page.getByRole('searchbox', { name: '搜索名称' }).or(page.getByRole('textbox', { name: '搜索名称' })).fill('java')
  await page.getByRole('button', { name: '优先级', exact: true }).click()
  await page.getByRole('menuitemcheckbox', { name: '高', exact: true }).click()
  await page.keyboard.press('Escape')
  await page.getByRole('menuitemcheckbox', { name: '高', exact: true }).waitFor({ state: 'hidden' })
  await frame(page)
  const filterFocus = await page.evaluate(() => document.activeElement?.matches('button') && document.activeElement.textContent?.trim())
  await page.getByRole('button', { name: /排序/ }).click()
  await page.getByRole('menuitemradio', { name: '截止（近到远）', exact: true }).click()
  await page.getByText('共 23 个', { exact: true }).waitFor()
  const listPath = new URL(page.url()).pathname + new URL(page.url()).search
  const target = page.getByRole('link', { name: /Java 目标 99/ })
  const first = await page.locator('.goal-table-link').first().locator('strong').innerText()
  await target.scrollIntoViewIfNeeded()
  const listScrollY = await page.evaluate(() => window.scrollY)
  await target.click()
  await page.waitForURL('**/goals/' + selected)
  await page.getByRole('heading', { name: 'Java 目标 99', exact: true }).waitFor()
  const phase = page.getByRole('button', { name: /共同基础/ })
  await phase.click()
  const panel = page.getByRole('dialog', { name: '共同基础' })
  await panel.waitFor()
  const phaseContent = {
    predecessor: await panel.getByRole('heading', { name: '前驱阶段' }).locator('..').innerText(),
    successors: (await panel.getByRole('heading', { name: '后继阶段' }).locator('..').innerText()).split('、').length,
    conditions: await panel.getByRole('heading', { name: '退出条件' }).locator('..').innerText(),
    milestones: await panel.getByRole('heading', { name: '归入本阶段的里程碑' }).locator('..').innerText(),
  }
  await page.keyboard.press('Escape')
  await panel.waitFor({ state: 'hidden' })
  await frame(page)
  const phaseFocus = await page.evaluate(() => document.activeElement?.classList.contains('goal-phase-trigger'))

  const sidebar: Record<string, Awaited<ReturnType<typeof geometry>>[]> = {}
  for (const viewport of viewports) {
    await page.setViewportSize(viewport)
    await page.evaluate(() => window.scrollTo(0, 0))
    await frame(page)
    const initial = await geometry(page)
    await page.evaluate(() => window.scrollTo(0, 420))
    await frame(page)
    const short = await geometry(page)
    await page.evaluate(() => window.scrollTo(0, 0))
    await frame(page)
    await page.getByRole('button', { name: '查看全部属性' }).click()
    await page.evaluate(() => window.scrollTo(0, 0))
    await frame(page)
    const expanded = await geometry(page)
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await frame(page)
    const down = await geometry(page)
    await page.evaluate(() => window.scrollBy(0, -100))
    await frame(page)
    const up = await geometry(page)
    sidebar[viewport.width] = [initial, short, expanded, down, up]
    await page.getByRole('button', { name: '收起属性' }).click()
  }

  await page.setViewportSize(viewports[0])
  await page.getByRole('navigation', { name: '当前位置' }).getByRole('link', { name: '目标' }).click()
  await page.getByText('共 23 个', { exact: true }).waitFor()
  await page.locator('.goal-table-link[data-selected="true"]').waitFor()
  await frame(page)
  const returned = await page.evaluate(() => ({ path: location.pathname + location.search, scroll: window.scrollY, focus: document.activeElement?.id }))
  await page.reload()
  await page.getByText('共 23 个', { exact: true }).waitFor()
  await frame(page)
  const refreshed = await page.evaluate(() => ({ path: location.pathname + location.search, scroll: window.scrollY, focus: document.activeElement?.id }))

  const observed = {
    overflow, listVisual, detailVisual, emptyInvestment, list: { path: listPath, first, filterFocus, scrolled: listScrollY > 0 },
    phase: { ...phaseContent, focusRestored: phaseFocus }, sidebar,
    return: { sameUrl: returned.path === listPath, scrollDelta: returned.scroll - listScrollY, selected: returned.focus === 'goal-' + selected },
    refresh: { sameUrl: refreshed.path === listPath, scrollDelta: refreshed.scroll - listScrollY, selected: refreshed.focus === 'goal-' + selected },
  }
  await info.attach('同数据画板对照', { body: JSON.stringify(pixels, null, 2), contentType: 'application/json' })
  expect(JSON.stringify(observed, null, 2) + '\n').toMatchSnapshot('goals-visual.json')
})
