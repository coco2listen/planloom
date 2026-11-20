import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import type { DraftVO, ReplaceDraftDTO } from '../src/features/dayplan/types/dayplan'
import type { EffectiveScheduleVO } from '../src/features/schedule/types/schedule'
import { expect, type Locator } from '@playwright/test'
import { test } from './isolated-server'
import { designEvidence, pixelCalibration, variantEvidence } from './visual-evidence'

const toleratedPixels = 5_200;

test.use({ initialClock: '2026-11-10T04:00:00Z' })

async function rectangle(locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('设置画板对应区域未显示')
  return [box.x, box.y, box.width, box.height].map(Math.round)
}

test('业务日期设置用画板日期和双视口核验内容区布局', async ({ page, service }, info) => {
  await page.goto(service.url + '/setup')
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByRole('button', { name: '确认创建', exact: true }).click()
  await page.waitForURL(/\/day\/2026-11-10$/)
  await service.setClock('2026-11-16T04:00:00Z')
  await page.goto(service.url + '/settings')
  const category = page.getByRole('region', { name: '业务日期', exact: true })
  await category.getByText('11月10日', { exact: true }).waitFor()
  await category.getByText(/11月16日 04:00.*11月17日 04:00/).waitFor()
  const samples = [];

  for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(viewport)
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    const screen = await page.screenshot({ animations: 'disabled' })
    // 正式顶栏含后续切片入口，当前仅比较 S1 的设置工作区。
    const repeat = await page.screenshot({ animations: 'disabled' });
    const comparison = await designEvidence(info, 'settings', viewport.width, screen, 56);
    samples.push({
      viewport,
      navigation: await rectangle(page.getByRole('navigation', { name: '设置分类', exact: true })),
      settings: await rectangle(category.locator('.settings-panel')),
      horizontalOverflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      ...await pixelCalibration(info, screen, repeat, { board: 'settings', width: viewport.width, toleratedPixels, shiftPixels: 4, top: 56 }),
      withinBoardTolerance: comparison.differingPixels <= toleratedPixels,
    })
  }
  expect(JSON.stringify(samples, null, 2) + '\n').toMatchSnapshot('settings-visual.json')
})

test('数据与快照的规划空间区域以正式双视口对照，分类键盘与路径入口可操作', async ({ page, service }, info) => {
  await page.goto(service.url + '/setup')
  await page.getByRole('button', { name: '确认创建', exact: true }).click()
  await page.waitForURL(/\/day\/2026-11-10$/)
  await service.setClock('2026-11-16T04:00:00Z')
  await page.goto(service.url + '/settings')
  const category = page.getByRole('region', { name: '数据与快照', exact: true })
  const trigger = page.getByRole('link', { name: '数据与快照', exact: true })
  await trigger.focus()
  await page.keyboard.press('Enter')
  await category.getByText('~/Planloom', { exact: true }).waitFor()
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === '数据与快照')
  const categoryFocus = await category.evaluate(element => document.activeElement === element)
  const samples = []
  const openPaths = category.getByText('查看本地路径', { exact: true })
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(viewport)
    await trigger.focus()
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    const screen = await page.screenshot({ animations: 'disabled' })
    const suffix = viewport.width === 1440 ? '' : '_1366×768'
    // HTML 快照板在 y=330 后，归 S5。键盘焦点独立对照其正式变体。
    await variantEvidence(info, '设置分类键盘焦点-' + viewport.width, screen,
      await settingsBoard('分类键盘焦点' + suffix), { top: 56, bottom: 330 })
    await category.getByRole('heading', { name: '规划空间', exact: true }).click()
    const clean = await page.screenshot({ animations: 'disabled' })
    const left = (viewport.width - 1120) / 2 + 248
    const reference = await settingsBoard('数据与快照' + suffix)
    const region = { top: 140, bottom: 330, left, right: left + 872 }
    const comparison = await variantEvidence(info, '规划空间-' + viewport.width, clean, reference, region)
    const calibration = await pixelCalibration(info, clean, await page.screenshot({ animations: 'disabled' }), {
      board: 'settings-space', width: viewport.width, toleratedPixels: 3_000, shiftPixels: 4, reference, region,
    })
    const copy = category.getByRole('button', { name: '复制规划空间位置', exact: true })
    samples.push({
      viewport,
      categoryFocus,
      overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      pathsDisclosure: await rectangle(openPaths),
      copyAvailable: await copy.isEnabled(),
      ...calibration,
      withinBoardTolerance: comparison.differingPixels <= 3_000,
    })
  }
  await openPaths.click()
  const expanded = category.getByText('收起本地路径', { exact: true })
  await expanded.waitFor()
  samples.push({
    details: await category.locator('details[open] dt').allTextContents(),
    cloud: await category.getByText('未检测到已知同步目录').count(),
  })
  expect(JSON.stringify(samples, null, 2) + '\n').toMatchSnapshot('settings-space-visual.json')
})

test('同一业务日期设置在真实业务钟下对照配置历史、修改预览和待生效变体', async ({ page, request, service }, info) => {
  await page.goto(service.url + '/setup')
  await page.getByRole('button', { name: '确认创建', exact: true }).click()
  await page.waitForURL(/\/day\/2026-11-10$/)
  // 03:30 是历史兼容输入。冻结契约对新配置只允许整点。
  const db = new DatabaseSync((await service.readWorkspace()).database.path)
  try {
    const legacy = db.prepare(`INSERT INTO day_boundary_setting
      (id, effective_from_date, boundary_time, zone_id, operation_id, created_at)
      SELECT ?, ?, ?, zone_id, operation_id, created_at FROM day_boundary_setting WHERE effective_from_date = '2026-11-10'`)
    legacy.run(100, '2026-09-20', '04:00')
    legacy.run(101, '2026-10-01', '03:30')
  } finally {
    db.close()
  }

  await page.goto(service.url + '/schedule')
  await page.getByRole('button', { name: '编辑周模板', exact: true }).click()
  await page.getByRole('button', { name: '预览生效', exact: true }).click()
  await page.getByRole('button', { name: '确认保存', exact: true }).click()
  await page.getByRole('button', { name: '管理标签', exact: true }).click()
  await page.getByRole('checkbox', { name: /用餐.*纳入计划与记录/ }).click()
  await page.getByRole('button', { name: '关闭', exact: true }).click()
  await service.setClock('2026-11-16T04:00:00Z')
  const target = '2026-11-17'
  const authorization = { Authorization: 'Bearer ' + await service.mcpToken() }
  const response = await request.get(service.url + '/api/schedule/effective?from=' + target + '&to=' + target, { headers: authorization })
  const { data: schedule } = await response.json() as { data: EffectiveScheduleVO }
  const slot = schedule.days[0]?.slots.find(item => item.activityTag.name === '用餐')
  if (!slot) throw new Error('隔离作息缺少已配置的用餐时段')
  const draft: ReplaceDraftDTO = {
    draftId: null, baseDraftVersion: null, aiSummary: '安排用餐', unscheduledTasks: [],
    items: [{ kind: 'LIFE', activityTagId: slot.activityTag.activityTagId, aiReason: '按作息安排',
      timeRange: { start: { local: slot.startLocal.slice(0, 16) }, end: { local: slot.endLocal.slice(0, 16) } } }],
  }
  const created = await request.put(service.url + '/api/days/' + target + '/draft', {
    data: draft, headers: { ...authorization, 'Idempotency-Key': randomUUID() },
  })
  if (created.status() !== 201) throw new Error('MCP 未能创建对照草稿，HTTP ' + created.status() + ' ' + await created.text())
  const draftIdentity = (await created.json()).data as DraftVO
  if (draftIdentity.businessDate !== target) throw new Error('草稿业务日期与画板不一致')
  await page.goto(service.url + '/day/' + target + '/draft')
  await page.getByRole('button', { name: '发布草稿', exact: true }).click()
  await page.getByRole('button', { name: '确认发布', exact: true }).click()
  await page.waitForURL(new RegExp('/day/' + target + '$'))
  await page.goto(service.url + '/settings')
  const samples = []
  await page.getByText('查看配置历史', { exact: true }).click()
  await page.getByText('当前', { exact: true }).waitFor()
  samples.push(await capture('配置历史已展开', { top: 56 }))
  await page.getByText('收起配置历史', { exact: true }).click()
  const open = page.getByRole('button', { name: '修改日界与时区' })
  await open.click()
  const dialog = page.getByRole('dialog', { name: '修改业务日界与业务时区' })
  await dialog.getByLabel('日界', { exact: true }).selectOption('02:00')
  await dialog.getByRole('button', { name: '预览生效' }).click()
  await dialog.getByRole('heading', { name: '生效预览', exact: true }).waitFor()
  await dialog.getByText('11月18日（周三）', { exact: true }).waitFor()
  await dialog.getByText(/11月18日 04:00.*11月19日 02:00.*22 小时/).waitFor()
  samples.push(await capture('业务日界修改预览', { top: 56 }))
  await dialog.getByRole('button', { name: '确认安排修改' }).click()
  await page.getByText('11月18日起改为 02:00 · Asia/Shanghai', { exact: true }).waitFor()
  await page.getByText('查看配置历史', { exact: true }).click()
  await page.getByText('待生效', { exact: true }).waitFor()
  samples.push(await capture('业务日界已安排修改', { top: 56 }))
  expect(JSON.stringify(samples, null, 2) + '\n').toMatchSnapshot('settings-change-visual-observations.json')

  async function capture(state: string, region: { top: number }) {
    const result = []
    for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
      await page.setViewportSize(viewport)
      await page.evaluate(() => document.fonts.ready.then(() => undefined))
      const suffix = viewport.width === 1440 ? '' : '_1366×768'
      const reference = await settingsBoard(state + suffix)
      await variantEvidence(info, 'settings-' + state + '-' + viewport.width,
        await page.screenshot({ animations: 'disabled' }), reference, region)
      result.push({ width: viewport.width, overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) })
    }
    return { state, result }
  }
})

function settingsBoard(variant: string) {
  return readFile(new URL('../../.scratch/planloom-figma-ia/assets/review/candidate/settings_变体_' + variant + '.png', import.meta.url))
}
