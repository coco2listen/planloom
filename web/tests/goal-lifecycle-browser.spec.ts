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
      const dialog = page.getByRole('dialog')
      const bounds = await dialog.boundingBox()
      if (!bounds) throw new Error('未打开预览弹窗')
      const overflow = await page.evaluate(() => [document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ...Array.from(document.querySelectorAll('[role="dialog"]')).map(node => node.scrollWidth - node.clientWidth)])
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
  await dialog.getByText('将不可排程 7', { exact: true }).waitFor()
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
  await dialog.getByRole('button', { name: '查看另外 4 个任务' }).click()
  const additional = await dialog.getByText('练习接口测试', { exact: true }).textContent()
  await dialog.getByRole('button', { name: '收起', exact: true }).click()
  await add('实现订单取消接口')
  await dialog.getByRole('button', { name: '确认暂停' }).click()
  await dialog.getByText('将不可排程 8', { exact: true }).waitFor()
  const refreshed = await dialog.getByRole('alert').textContent()
  await measure('暂停目标_预览已过期')
  await dialog.getByRole('button', { name: '确认暂停' }).click()
  await header.getByText('已暂停', { exact: true }).waitFor()
  const paused = await header.getByText('已暂停', { exact: true }).textContent()
  await header.getByRole('button', { name: '恢复目标' }).click()
  dialog = page.getByRole('dialog', { name: '恢复目标「Java 后端」？' })
  await dialog.getByRole('button', { name: '确认恢复' }).click()
  await header.getByText('进行中', { exact: true }).waitFor()
  await openAction('取消目标')
  dialog = page.getByRole('dialog', { name: '取消目标「Java 后端」？' })
  await dialog.locator('.goal-lifecycle-summary').getByText('待确认变更 1', { exact: true }).waitFor()
  const announced = await dialog.getByText(/确认取消时转为已失效/).textContent()
  await measure('取消目标确认')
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

  await expect(JSON.stringify({ layout, focusAfterEscape, additional, refreshed, announced, paused, cancelled, archived, hidden, listed,
    navPending: await navBadge.count() }, null, 2)).toMatchSnapshot('goal-lifecycle-browser.json')
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    await expect(JSON.stringify(formal, null, 2)).toMatchSnapshot('goal-lifecycle-formal.json')
  }
})
