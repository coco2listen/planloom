import { expect } from '@playwright/test'
import { goalTestSession } from './goal-detail-fixture'
import { test } from './isolated-server'

test('阶段中的成果证明保持草稿、选区与原面板直到同一规划空间重新连接', async ({ page, service }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { createGoal, data, mcp } = await goalTestSession(page, service)
  const { goal } = await createGoal({ name: '成果证明重启核验', phases: [
    { clientRef: 'practice', name: '项目实践', exitConditions: [{ content: '提交项目文档' }] },
  ] })
  const path = '/goals/' + goal.goal.goalId
  const proposal = await data('POST', path + '/phase-switches', {
    baseVersion: goal.goal.version, completePhaseIds: [], startPhaseIds: [goal.phases[0].phaseId],
  }, mcp)
  await data('POST', '/pending-changes/' + proposal.pendingChangeId + '/confirm')
  await page.goto(service.url + path)
  const connection = page.locator('.connection')
  const phase = page.getByRole('button', { name: /^项目实践，/ })
  const form = page.getByRole('dialog', { name: '记录成果证明', exact: true })
  async function openEvidence() {
    await phase.click()
    await page.getByRole('dialog', { name: '项目实践', exact: true }).getByRole('button', { name: '记录成果证明' }).click()
  }
  const writes: string[] = []
  page.on('request', request => {
    if (request.method() === 'PUT' && /\/api\/outcome-conditions\/\d+\/evidence$/.test(request.url())) writes.push(request.method())
  })
  await openEvidence()
  const notes = form.getByLabel('说明', { exact: true })
  const attachment = form.getByLabel('链接', { exact: true })
  await notes.fill('保留阶段证明草稿')
  await form.getByRole('button', { name: '添加佐证' }).click()
  await attachment.fill('https://example.test/proof')
  await notes.press('End')
  await notes.press('Shift+ArrowLeft')
  await notes.press('Shift+ArrowLeft')
  const snapshotDraft = async () => ({
    notes: await notes.inputValue(), link: await attachment.count() ? await attachment.inputValue() : null,
    focus: await notes.evaluate((node: HTMLTextAreaElement) => ({ active: node === document.activeElement,
      selection: [node.selectionStart, node.selectionEnd] })),
  })
  const original = await form.elementHandle()
  const first = await snapshotDraft()
  const pid = (await service.health()).pid
  const workspace = (await service.readWorkspace()).database.path
  await page.context().setOffline(true)
  await connection.filter({ hasText: '服务不可用' }).waitFor({ timeout: 24000 })
  const offline = { draft: await snapshotDraft(), blocked: await form.getByRole('button', { name: '保存证明' }).isDisabled() }
  await page.context().setOffline(false)
  await connection.filter({ hasText: '已连接' }).waitFor({ timeout: 24000 })
  const firstReturn = { sameProcess: (await service.health()).pid === pid, draft: await snapshotDraft() }

  const degraded = await service.withoutDatabase(async () => {
    await connection.getByText('服务异常', { exact: true }).waitFor({ timeout: 15000 })
    const inPlace = await original.evaluate(node => node.isConnected)
    return { inPlace, samePath: new URL(page.url()).pathname === path,
      draft: inPlace ? await snapshotDraft() : null,
      blocked: inPlace && await form.getByRole('button', { name: '保存证明' }).isDisabled() }
  })
  if (new URL(page.url()).pathname !== path) {
    await page.goto(service.url + path)
    await openEvidence()
    await notes.fill(first.notes)
    await form.getByRole('button', { name: '添加佐证' }).click()
    await attachment.fill(first.link!)
    await notes.press('End')
    await notes.press('Shift+ArrowLeft')
    await notes.press('Shift+ArrowLeft')
  }
  await connection.getByText('已连接', { exact: true }).waitFor({ timeout: 24000 })
  const beforeRestart = await form.elementHandle()
  await service.stopProcess()
  await connection.filter({ hasText: '服务不可用' }).waitFor({ timeout: 24000 })
  const arrival = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  await page.route(service.url + '/api/welcome', async route => {
    arrival.resolve()
    await release.promise
    await route.continue()
  }, { times: 1 })
  await service.restartInitialized()
  await arrival.promise
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  const duringAdmission = {
    samePath: new URL(page.url()).pathname === path,
    readingScreen: await page.getByText('正在读取规划空间…', { exact: true }).isVisible(),
    originalMounted: await beforeRestart.evaluate(node => node.isConnected),
    blocked: await form.isVisible() && await form.getByRole('button', { name: '保存证明' }).isDisabled(),
  }
  release.resolve()
  await connection.getByText('已连接', { exact: true }).waitFor({ timeout: 24000 })
  await page.locator('h1').filter({ hasText: '成果证明重启核验' }).waitFor()
  const openAfterRestart = await form.isVisible()
  if (!openAfterRestart) await openEvidence()
  const afterRestart = { openAfterRestart, draft: await snapshotDraft(),
    canSave: await form.getByRole('button', { name: '保存证明' }).isEnabled(),
    overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  }
  expect(JSON.stringify({ first, offline, firstReturn, degraded, duringAdmission,
    changedProcess: (await service.health()).pid !== pid, sameWorkspace: (await service.readWorkspace()).database.path === workspace,
    afterRestart, writes }, null, 2) + '\n').toMatchSnapshot('workspace-evidence-recovery.json')
})
