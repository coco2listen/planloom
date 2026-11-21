import { readFile } from 'node:fs/promises'
import { expect } from '@playwright/test'
import { test } from './isolated-server'
import { variantEvidence } from './visual-evidence'

test.use({ initialClock: '2026-11-15T13:40:00Z' })

test('目标详情就地审核并显示实际结果，导航在待确认清空后隐藏徽标', async ({ page, request, service }, info) => {
  await page.goto(service.url + '/setup')
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai')
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByRole('button', { name: '确认创建' }).click()
  await page.waitForURL(/\/day\/2026-11-15$/)

  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const call = async (method: string, path: string, key: string, data: object) => {
    const response = await request.fetch(service.url + '/api' + path, { method, data, headers: { ...mcp, 'Idempotency-Key': key } })
    if (!response.ok()) throw new Error(await response.text())
    return (await response.json()).data
  }
  const created = await call('POST', '/goals', 'preview-goal', {
    name: 'Java 后端', priority: 'HIGH', deadlineDate: '2027-03-31',
    phases: [{ clientRef: 'foundation', name: '基础' }, { clientRef: 'practice', name: '项目实践', predecessorRefs: ['foundation'] }],
    milestones: [{ clientRef: 'service', name: '完成订单服务', phaseRef: 'practice', expectedDate: '2026-11-30' }],
  })
  const goalId = created.goal.goal.goalId
  const milestoneId = created.idMappings[2].id
  const milestonePath = '/milestones/' + milestoneId
  const explanation = '单元测试进度落后约一周，按当前每周投入估算需要多两周。'
  const propose = (key: string, baseVersion: number) => call('PATCH', milestonePath, key,
    { baseVersion, expectedDate: '2026-12-15', aiNote: explanation })
  const first = await propose('first', 0)
  await page.goto(service.url + '/goals/' + goalId)
  const card = page.getByRole('region', { name: '待确认变更' })
  const badge = page.getByRole('navigation', { name: '主导航' }).locator('.pending-change-nav-badge')
  const confirm = card.getByRole('button', { name: '确认执行' })
  const reject = card.getByRole('button', { name: '拒绝', exact: true })
  await confirm.waitFor()
  await badge.waitFor()

  const overflow: Record<string, number> = {}
  const pixels: { label: string; differingPixels: number }[] = []
  async function capture(label: string, file: string, width: number, region: { left: number; right: number; top: number; bottom: number }) {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 768 })
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    overflow[label] = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    const folder = width === 1366 && file.includes('变体') ? 'narrow-candidate' : 'ticket57'
    const reference = await readFile(new URL('../../.scratch/planloom-figma-ia/assets/review/' + folder + '/' + file + '.png', import.meta.url))
    const measurement = await variantEvidence(info, label, await page.screenshot({ animations: 'disabled' }), reference, region)
    pixels.push({ label, differingPixels: measurement.differingPixels })
  }

  await capture('待确认-1440', 'goal-detail_1440×900', 1440, { left: 32, right: 944, top: 176, bottom: 408 })
  await capture('待确认-1366', 'goal-detail_1366×768', 1366, { left: 32, right: 880, top: 176, bottom: 408 })
  const before = { badge: await badge.allTextContents(), value: await card.locator('time').allTextContents(), note: await card.locator('.pending-change-note p').textContent() }

  const edit = page.getByRole('button', { name: '编辑里程碑「完成订单服务」' })
  await edit.click()
  await page.getByLabel('说明', { exact: true }).fill('准备压测')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await card.getByText(/可能已失效/).waitFor()
  const stale = await card.getByText(/可能已失效/).textContent()
  await reject.click()
  await card.getByLabel('拒绝理由（选填）').fill('正文保留在表单')
  const rejectForm = await card.getByLabel('拒绝理由（选填）').inputValue()
  await card.getByRole('button', { name: '返回' }).click()

  let release!: () => void
  const gate = new Promise<void>(done => { release = done })
  const confirmUrl = '**/api/pending-changes/' + first.pendingChange.pendingChangeId + '/confirm'
  await page.route(confirmUrl, async handler => { await gate; await handler.continue() })
  await confirm.click()
  await card.getByRole('button', { name: '执行中' }).waitFor()
  const inFlight = await card.getByRole('button', { name: '执行中' }).isDisabled()
  release()
  await card.getByRole('alert').waitFor()
  await badge.waitFor({ state: 'hidden' })
  const invalidated = {
    text: await card.getByRole('alert').textContent(),
    badge: await badge.allTextContents(),
    success: await page.getByText('已确认执行', { exact: true }).allTextContents(),
    actions: await card.getByRole('button').allTextContents(),
  }
  await capture('确认后已失效-1366', 'goal-detail_变体_确认后已失效', 1366, { left: 32, right: 880, top: 176, bottom: 451 })
  await capture('确认后已失效-1440', 'goal-detail_变体_确认后已失效', 1440, { left: 32, right: 944, top: 176, bottom: 451 })
  await card.getByRole('button', { name: '知道了' }).click()

  const second = await propose('second', 1)
  await page.reload()
  await confirm.waitFor()
  await page.route('**/api/pending-changes/' + second.pendingChange.pendingChangeId + '/revalidate', handler => handler.abort())
  await card.getByRole('button', { name: '重新校验' }).click()
  await card.getByRole('alert').waitFor()
  const uncertain = await card.getByRole('alert').innerText()
  await card.getByRole('button', { name: '重新读取' }).click()
  await card.getByRole('alert').waitFor({ state: 'hidden' })
  await confirm.click()
  await page.getByText('已确认执行', { exact: true }).waitFor()
  await page.getByText('项目实践 · 预计 2026-12-15', { exact: true }).waitFor()
  await badge.waitFor({ state: 'hidden' })
  const success = {
    notice: await page.getByText('已确认执行', { exact: true }).textContent(),
    badge: await badge.allTextContents(), pendingCards: await card.count(),
  }
  expect(JSON.stringify({ before, stale, rejectForm, inFlight, invalidated, uncertain, success, overflow }, null, 2) + '\n')
    .toMatchSnapshot('pending-change-browser.json')
  await info.attach('审核卡片像素差异', { body: JSON.stringify(pixels), contentType: 'application/json' })
})
