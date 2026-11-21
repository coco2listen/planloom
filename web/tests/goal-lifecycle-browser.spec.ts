import { readFile } from 'node:fs/promises'
import { expect } from '@playwright/test'
import { test } from './isolated-server'
import { variantEvidence } from './visual-evidence'

const viewports = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]
const formalPixelLimit = 7_000

test('目标详情预览暂停和取消，过期后重新核对，归档列表和导航读回', async ({ page, service }, info) => {
  await page.goto(service.url + '/setup')
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai')
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByRole('button', { name: '确认创建' }).click()
  await page.waitForURL(/\/day\/2026-11-19$/)
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')!
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) }
  let key = 0
  async function write(path: string, data?: object, headers: Record<string, string> = mcp, method = 'POST') {
    const response = await page.request.fetch(service.url + '/api/' + path, { method,
      headers: { ...headers, 'Idempotency-Key': 'browser-' + (++key) }, data })
    if (!response.ok()) throw new Error(await response.text())
    return (await response.json()).data
  }
  const created = await write('goals', {
    name: 'Java 后端', description: '转向 Java 后端开发岗位', priority: 'HIGH', deadlineDate: '2027-03-31',
    expectedOutcome: '能独立完成中等规模的 Spring Boot 服务', completionCriteria: '拿到至少一个 Java 后端岗位录用通知',
    phases: [{ clientRef: 'project', name: '项目实践' }, { clientRef: 'interview', name: '面试准备' }],
    milestones: [
      { clientRef: 'order', name: '完成订单服务', phaseRef: 'project', expectedDate: '2026-11-30' },
      { clientRef: 'mysql', name: '完成 50 道 MySQL 面试题', expectedDate: '2026-12-10' },
    ],
  })
  const goalId: string = created.goal.goal.goalId
  const goalPath = 'goals/' + goalId
  const phaseIds = created.idMappings.filter((row: { type: string }) => row.type === 'PHASE').map((row: { id: string }) => row.id)
  const start = await write(goalPath + '/phase-switches', { baseVersion: 0, completePhaseIds: [], startPhaseIds: phaseIds })
  await write('pending-changes/' + start.pendingChangeId + '/confirm', undefined, web)
  const otherId = (await write('goals', { name: '数据库专项' })).goal.goal.goalId
  const add = (name: string, shared = false) => write('tasks', {
    name, attributions: [{ goalId }, ...(shared ? [{ goalId: otherId }] : [])],
  })
  for (const name of ['编写订单服务单元测试', '订单服务接口文档', '整理面试笔记', '补充异常场景',
    '编写数据库迁移', '制定复习计划', '练习接口测试']) await add(name)
  await add('MySQL 分析', true)
  await add('数据库专项笔记', true)
  const order = created.idMappings.find((row: { clientRef: string }) => row.clientRef === 'order').id
  await write('milestones/' + order, { baseVersion: 0, expectedDate: '2026-12-15',
    aiNote: '单元测试进度落后一周，按当前每周投入估算需要多两周。' }, mcp, 'PATCH')

  await page.goto(service.url + '/' + goalPath)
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
    }
  }
  const header = page.locator('.goal-detail-heading')
  await header.getByRole('button', { name: '暂停目标' }).click()
  let dialog = page.getByRole('dialog', { name: '暂停目标「Java 后端」？' })
  await dialog.getByText('将不可排程 7', { exact: true }).waitFor()
  await measure('暂停目标预览')
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  const focusAfterEscape = await page.evaluate(async () => {
    // Radix 在弹窗隐藏后的任务中归还焦点。
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    return document.activeElement?.textContent
  })
  await header.getByRole('button', { name: '暂停目标' }).click()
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
  await header.getByRole('button', { name: '取消目标' }).click()
  dialog = page.getByRole('dialog', { name: '取消目标「Java 后端」？' })
  await dialog.locator('.goal-lifecycle-summary').getByText('待确认变更 1', { exact: true }).waitFor()
  const announced = await dialog.getByText(/确认取消时转为已失效/).textContent()
  await measure('取消目标确认')
  await dialog.getByRole('button', { name: '确认取消' }).click()
  await header.getByText('已取消', { exact: true }).waitFor()
  await navBadge.waitFor({ state: 'hidden' })
  const cancelled = await header.getByText('已取消', { exact: true }).textContent()
  await header.getByRole('button', { name: '归档目标' }).click()
  await page.getByRole('dialog', { name: '归档目标「Java 后端」？' }).getByRole('button', { name: '确认归档' }).click()
  await header.getByText('已归档', { exact: true }).waitFor()
  const archived = await header.getByText('已归档', { exact: true }).textContent()
  await page.goto(service.url + '/goals?status=all')
  await page.getByText('数据库专项', { exact: true }).waitFor()
  const row = page.getByRole('link', { name: /Java 后端/ })
  const hidden = await row.count()
  await page.getByRole('switch', { name: '包含已归档' }).check()
  await row.waitFor()
  const listed = await row.getByText('已归档', { exact: true }).textContent()

  await expect(JSON.stringify({ layout, focusAfterEscape, additional, refreshed, announced, paused, cancelled, archived, hidden, listed,
    navPending: await navBadge.count() }, null, 2)).toMatchSnapshot('goal-lifecycle-browser.json')
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    await expect(JSON.stringify(formal, null, 2)).toMatchSnapshot('goal-lifecycle-formal.json')
  }
})
