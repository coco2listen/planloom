import { readFile } from 'node:fs/promises'
import { expect } from '@playwright/test'
import { test } from './isolated-server'
import { seedGoalDetailBoard } from './goal-detail-fixture'
import { variantEvidence } from './visual-evidence'

const viewports = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]
const formalPixelLimit = 7_000

test.use({ initialClock: '2026-10-29T13:30:00Z' })

test('目标详情预览暂停和取消，过期后重新核对，归档列表和导航读回', async ({ page, service }, info) => {
  const { goalPath, createTask, goalId } = await seedGoalDetailBoard(page, service, true)
  const add = (name: string) => createTask({ name, attributions: [{ goalId }] })
  await page.goto(service.url + goalPath)
  const navigation = page.getByRole('navigation', { name: '主导航' })
  const navBadge = navigation.locator('.pending-change-nav-badge')
  await navBadge.getByText('1', { exact: true }).waitFor()
  const layout = []
  const formal = []
  async function measure(variant: string) {
    for (const size of viewports) {
      await page.setViewportSize(size)
      await page.evaluate(async () => { await document.fonts.ready })
      const dialog = page.getByRole('dialog').or(page.getByRole('alertdialog'))
      const bounds = await dialog.boundingBox()
      if (!bounds) throw new Error('未打开预览弹窗')
      const overflow = await page.evaluate(() => [document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ...Array.from(document.querySelectorAll('[role="dialog"], [role="alertdialog"]')).map(node => node.scrollWidth - node.clientWidth)])
      layout.push({ variant, viewport: size.width, overflow, dialogWidth: Math.round(bounds.width) })
      const folder = size.width === 1440 ? 'formal' : 'narrow-formal'
      const path = new URL('../../.scratch/planloom-figma-ia/assets/review/' + folder + '/goal-detail_变体_' + variant + '.png', import.meta.url)
      const full = await variantEvidence(info, variant + '-' + size.width, await page.screenshot({ animations: 'disabled' }),
        await readFile(path), { top: 56 })
      formal.push({ variant, viewport: size.width, withinTolerance: full.differingPixels <= formalPixelLimit })
      if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
        const milestones = page.locator('.goal-milestone-section')
        await milestones.evaluate(node => node.style.order = '1')
        try {
          await variantEvidence(info, variant + '-' + size.width + '-按画板顺序',
            await page.screenshot({ animations: 'disabled' }), await readFile(path), { top: 56 })
        } finally {
          await milestones.evaluate(node => node.style.removeProperty('order'))
        }
      }
    }
  }
  const header = page.locator('.goal-detail-heading')
  const openAction = async (name: string) => {
    await header.getByRole('button', { name: '目标更多操作' }).click()
    await page.getByRole('menuitem', { name, exact: true }).click()
  }
  await openAction('暂停目标')
  let dialog = page.getByRole('dialog', { name: '暂停目标「Java 后端」？' })
  await dialog.getByRole('button', { name: '不可排程的任务 7 项' }).waitFor()
  await measure('暂停目标预览')
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  const focusAfterEscape = await page.evaluate(async () => {
    // Radix 在弹窗隐藏后的任务中归还焦点。
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    return document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent
  })
  await openAction('暂停目标')
  const losing = dialog.getByRole('button', { name: '不可排程的任务 7 项' })
  await losing.click()
  const additional = await dialog.getByText('练习接口测试', { exact: true }).textContent()
  await losing.click()
  const collapsed = await dialog.getByText('练习接口测试', { exact: true }).isVisible()
  await dialog.getByRole('button', { name: '仍可排程的共享任务 2 项' }).click()
  const shared = await dialog.getByText('数据库专项笔记', { exact: true }).textContent()
  await add('实现订单取消接口')
  await dialog.getByRole('button', { name: '确认暂停' }).click()
  const refreshPreview = dialog.getByRole('button', { name: '刷新预览' })
  await refreshPreview.waitFor()
  const stale = await dialog.getByRole('alert').textContent()
  await measure('暂停目标_预览已过期')
  await refreshPreview.click()
  await dialog.getByRole('button', { name: '不可排程的任务 8 项' }).waitFor()
  const refreshed = await dialog.getByRole('alert').textContent()
  await dialog.getByRole('button', { name: '确认暂停' }).click()
  await header.getByText('已暂停', { exact: true }).waitFor()
  const paused = await header.getByText('已暂停', { exact: true }).textContent()
  const goalFeedback = await page.getByRole('status').getByText('已暂停目标「Java 后端」', { exact: true }).textContent()
  await header.getByRole('button', { name: '恢复目标' }).click()
  dialog = page.getByRole('dialog', { name: '恢复目标「Java 后端」？' })
  await dialog.getByRole('button', { name: '确认恢复' }).click()
  await header.getByText('进行中', { exact: true }).waitFor()
  const milestone = page.locator('details.goal-milestone').filter({ hasText: '完成订单服务' })
  const milestoneMenu = milestone.getByRole('button', { name: '里程碑「完成订单服务」更多操作' })
  await milestoneMenu.click()
  await page.getByRole('menuitem', { name: '暂停里程碑' }).click()
  const milestoneDialog = page.getByRole('dialog', { name: '暂停里程碑「完成订单服务」？' })
  await milestoneDialog.getByRole('button', { name: /^不可排程的任务/ }).click()
  const milestoneTask = await milestoneDialog.getByText('编写订单服务单元测试', { exact: true }).textContent()
  await milestoneDialog.getByRole('button', { name: '确认暂停' }).click()
  const milestonePaused = await milestone.getByText('已暂停', { exact: true }).textContent()
  const milestoneFeedback = await page.getByRole('status').getByText('已暂停里程碑「完成订单服务」', { exact: true }).textContent()
  // 分别读取真实预览和重复主目标引用的兼容载荷。SQLite 中同时只允许一个主目标持有待确认提议。
  const cancelPreviewPath = '**/api' + goalPath + '/cancel/preview'
  await page.route(cancelPreviewPath, async route => {
    const response = await route.fetch()
    const payload = await response.json()
    const change = payload.data.pendingChangeInvalidations[0]
    payload.data.pendingChangeInvalidations.push({
      pendingChangeId: '1', changeType: 'MILESTONE_PAUSE', target: change.target,
    })
    await route.fulfill({ response, json: payload })
  }, { times: 1 })
  await openAction('取消目标')
  dialog = page.getByRole('alertdialog', { name: '取消目标「Java 后端」？' })
  await dialog.getByRole('button', { name: '将失效的待确认变更 2 项' }).click()
  const duplicateTarget = await dialog.getByRole('listitem').allTextContents()
  await dialog.getByRole('button', { name: '返回', exact: true }).click()

  await openAction('取消目标')
  await dialog.getByRole('button', { name: /^阶段、里程碑与成果证明转为只读/ }).click()
  const readOnlyEvidence = await dialog.getByText('订单创建、查询、取消接口全部实现并通过接口测试', { exact: true }).textContent()
  await dialog.getByRole('button', { name: '将失效的待确认变更 1 项' }).click()
  const announced = await dialog.getByText('完成订单服务 · 里程碑延期', { exact: true }).textContent()
  await measure('取消目标确认')
  await page.setViewportSize({ width: 390, height: 844 })
  const compactDialogOverflow = await dialog.evaluate(node => node.scrollWidth - node.clientWidth)
  await page.setViewportSize(viewports[1])
  await dialog.getByRole('button', { name: '确认取消' }).click()
  await header.getByText('已取消', { exact: true }).waitFor()
  await navBadge.waitFor({ state: 'hidden' })
  const cancelled = await header.getByText('已取消', { exact: true }).textContent()
  await openAction('归档目标')
  await page.getByRole('dialog', { name: '归档目标「Java 后端」？' }).getByRole('button', { name: '确认归档' }).click()
  await header.getByText('已归档', { exact: true }).waitFor()
  const archived = await header.getByText('已归档', { exact: true }).textContent()
  await page.goto(service.url + '/goals?status=all')
  await page.getByText('数据库专项', { exact: true }).waitFor()
  const list = page.getByRole('region', { name: '目标列表' })
  const row = list.getByRole('listitem').filter({ has: page.getByRole('link', { name: 'Java 后端', exact: true }) })
  const hidden = await row.count()
  await page.getByRole('button', { name: '筛选目标', exact: true }).click()
  const filters = page.getByRole('dialog', { name: '筛选目标' })
  await filters.getByRole('checkbox', { name: '包含已归档' }).check()
  await filters.getByRole('button', { name: '应用筛选' }).click()
  await row.waitFor()
  const listed = await row.getByText('已归档', { exact: true }).textContent()

  await expect(JSON.stringify({ layout, focusAfterEscape, additional, collapsed, shared, stale, refreshed, duplicateTarget, readOnlyEvidence, announced, compactDialogOverflow, paused, goalFeedback, milestoneTask,
    milestonePaused, milestoneFeedback, cancelled, archived, hidden, listed,
    navPending: await navBadge.count() }, null, 2)).toMatchSnapshot('goal-lifecycle-browser.json')
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    await expect(JSON.stringify(formal, null, 2)).toMatchSnapshot('goal-lifecycle-formal.json')
  }
})
