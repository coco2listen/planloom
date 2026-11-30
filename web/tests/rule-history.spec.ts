import { DatabaseSync } from 'node:sqlite'
import { expect } from '@playwright/test'
import type { HistoryEntry, HistoryPage } from '../src/features/audit/types/history'
import { goalTestSession } from './goal-detail-fixture'
import { test } from './isolated-server'

test.use({ initialClock: '2026-11-09T00:30:00Z' })

function project(entries: HistoryEntry[]) {
  return entries.map(entry => [
    entry.operationType, entry.channel, entry.proposal?.status ?? null,
    entry.viaPendingChange?.proposedChannel ?? null, entry.contentVersion,
    entry.changes.map(change => change.field),
  ])
}

test('规则内容版本按完整操作历史计算，提议和无关状态写入不移动', async ({ page, service }) => {
  await service.setClock('2026-11-19T04:00:00Z')
  const { data, mcp, createGoal } = await goalTestSession(page, service)
  const goalId = (await createGoal({ name: '应用范围' })).goal.goal.goalId
  const confirm = (id: string) => data('POST', '/pending-changes/' + id + '/confirm')
  const proposed = await data('POST', '/rules', { body: '先回顾已有内容', goalIds: [], dateFrom: null, dateTo: null }, mcp)
  const pendingCreate = proposed.pendingChange
  const created = await confirm(pendingCreate.pendingChangeId)
  const path = '/rules/' + created.target.id
  const read = async (query = '', channel?: Record<string, string>): Promise<HistoryPage> =>
    data('GET', '/history/RULE/' + created.target.id + query, undefined, channel)
  const creation = await read()
  await data('PATCH', path, { baseVersion: 0, body: '每天先回顾已有内容' })
  const scope = await data('PUT', path + '/scope', { baseVersion: 1, goalIds: [goalId], dateFrom: null, dateTo: null }, mcp)
  const first = await read('?limit=1')
  const beforeApproval = await read('?limit=1&before=' + first.nextCursor)
  const scopeResult = await confirm(scope.pendingChange.pendingChangeId)
  const afterApproval = await read()
  const disabled = await data('POST', path + '/disable', { baseVersion: 2 }, mcp)
  await confirm(disabled.pendingChange.pendingChangeId)
  const enabled = await data('POST', path + '/enable', { baseVersion: 3 }, mcp)
  await confirm(enabled.pendingChange.pendingChangeId)
  const afterPlainTransitions = await read()
  const stale = await data('PUT', path + '/scope', { baseVersion: 4, goalIds: [], dateFrom: null, dateTo: null }, mcp)
  await data('PATCH', path, { baseVersion: 4, body: '每天先回顾并做一次练习' })
  const invalid = await confirm(stale.pendingChange.pendingChangeId)
  const newest = await read()
  const groups = await Promise.all([read('', mcp), read()])
  expect(JSON.stringify({
    creationWithoutId: pendingCreate.target.id,
    creation: project(creation.items),
    first: project(first.items),
    following: project(beforeApproval.items),
    approved: project(afterApproval.items),
    merged: {
      unique: new Set(afterApproval.items.map(entry => entry.operationId)).size,
      total: afterApproval.total,
      linked: afterApproval.items[0].viaPendingChange?.pendingChangeId === scopeResult.pendingChangeId,
    },
    stateOnly: project(afterPlainTransitions.items.slice(0, 5)),
    invalidated: [invalid.status, ...project(newest.items.slice(0, 2))],
    channelsEqual: JSON.stringify(groups[0]) === JSON.stringify(groups[1]),
  }, null, 2) + '\n').toMatchSnapshot('rule-history-content.json')
})

test('清空范围后的规则恢复写入新生效版本，并保留目标提议的原始来源', async ({ page, service }) => {
  await service.setClock('2026-11-19T04:00:00Z')
  const { data, mcp, createGoal } = await goalTestSession(page, service)
  const oldGoal = (await createGoal({ name: '原目标' })).goal.goal.goalId
  const nextGoal = (await createGoal({ name: '新目标' })).goal.goal.goalId
  const confirm = (id: string) => data('POST', '/pending-changes/' + id + '/confirm')
  const created = await data('POST', '/rules', { body: '仅针对当前目标', goalIds: [oldGoal],
    dateFrom: '2026-11-19', dateTo: '2026-11-24' }, mcp)
  const ruleId = created.rule.ruleId
  const path = '/rules/' + ruleId
  // 用 S2 已定的删除后状态验证正式恢复入口。S5 才提供永久删除目标。
  const db = new DatabaseSync((await service.readWorkspace()).database.path)
  try {
    db.exec('BEGIN IMMEDIATE')
    db.prepare('DELETE FROM rule_goal WHERE rule_id = ?').run(ruleId)
    db.prepare("UPDATE rule SET status = 'DISABLED', disabled_reason = 'GOAL_SCOPE_EMPTIED', version = 1 WHERE id = ?").run(ruleId)
    db.exec('COMMIT')
  } finally {
    db.close()
  }
  const restore = await data('POST', path + '/enable', { baseVersion: 1, goalIds: [nextGoal] }, mcp)
  const before = await data('GET', '/history/RULE/' + ruleId) as HistoryPage
  await confirm(restore.pendingChange.pendingChangeId)
  const after = await data('GET', '/history/RULE/' + ruleId) as HistoryPage
  const selected = after.items[0]?.changes.find(change => change.field === 'SCOPE')?.newValue
  const scope = selected?.type === 'RULE_SCOPE' ? selected.ruleScope.goals.map(goal => goal.name) : []

  const goalPath = '/goals/' + nextGoal
  const history = '/history/GOAL/' + nextGoal
  const pause = await data('POST', goalPath + '/pause', { baseVersion: 0 }, mcp)
  const paused = await data('GET', history) as HistoryPage
  await confirm(pause.pendingChangeId ?? pause.pendingChange?.pendingChangeId)
  const applied = await data('GET', history) as HistoryPage
  const resume = await data('POST', goalPath + '/resume', { baseVersion: 1 }, mcp)
  await data('PATCH', goalPath, { baseVersion: 1, description: '使恢复提议的版本过期' })
  const resolution = await confirm(resume.pendingChangeId ?? resume.pendingChange?.pendingChangeId)
  const invalidated = await data('GET', history) as HistoryPage
  await page.goto(service.url + '/rules')
  await page.getByRole('button', { name: '仅针对当前目标', exact: true }).click()
  await page.getByRole('dialog', { name: '规则详情' }).getByRole('button', { name: '变更历史', exact: true }).click()
  const scopeLabel = await page.getByRole('dialog', { name: '变更历史' }).getByText(/^目标范围已清空/).textContent()
  expect(JSON.stringify({
    before: project(before.items),
    restored: project(after.items),
    scope,
    scopeLabel,
    phases: [project(paused.items), project(applied.items), project(invalidated.items)],
    resolved: resolution.status,
    detailMatches: JSON.stringify((await data('GET', goalPath)).recentHistory) === JSON.stringify(invalidated.items.slice(0, 2)),
  }, null, 2) + '\n').toMatchSnapshot('rule-history-sources.json')
})

test('规则历史浮层标记当前范围并保留较新的已拒绝提议', async ({ page, service }) => {
  const { data, mcp, createGoal } = await goalTestSession(page, service, '2026-11-09')
  const target = (await createGoal({ name: '数据库专项' })).goal.goal.goalId
  const create = await data('POST', '/rules', { body: '本月先集中复习', goalIds: [target],
    dateFrom: '2026-11-09', dateTo: '2026-11-15' }, mcp)
  const path = '/rules/' + create.rule.ruleId
  await service.setClock('2026-11-10T01:12:00Z')
  const latestBody = '数据库专项在本周不安排新任务，只复习已完成内容。'
  await data('PATCH', path, { baseVersion: 0, body: latestBody })
  await service.setClock('2026-11-14T12:05:00Z')
  const scope = { baseVersion: 1, goalIds: [target], dateFrom: '2026-11-16', dateTo: '2026-11-22' }
  const preview = await data('POST', path + '/scope/preview', scope)
  await data('PUT', path + '/scope', { ...scope, previewBasis: preview.previewBasis })
  await service.setClock('2026-11-15T14:10:00Z')
  const rejected = await data('PUT', path + '/scope', { baseVersion: 2, goalIds: [target], dateFrom: null, dateTo: null }, mcp)
  await service.setClock('2026-11-16T00:05:00Z')
  await data('POST', '/pending-changes/' + rejected.pendingChange.pendingChangeId + '/reject', { reason: null })
  await service.setClock('2026-11-19T04:00:00Z')
  await page.goto(service.url + '/rules')
  const ruleRow = page.locator('#rule-' + create.rule.ruleId).locator('button[aria-haspopup="dialog"]')
  const details = page.getByRole('dialog', { name: '规则详情' })
  const historyButton = details.getByRole('button', { name: '变更历史', exact: true })
  await ruleRow.click()
  await historyButton.click()
  const dialog = page.getByRole('dialog', { name: '变更历史' })
  await dialog.getByText('当前', { exact: true }).waitFor()
  const rows = dialog.locator('.entity-history-list > li')
  const current = await rows.filter({ has: page.getByText('当前', { exact: true }) }).locator('p').first().textContent()
  const rowSources = await rows.locator('.entity-history-source').allTextContents()
  const defaultStatuses = await rows.locator('.entity-history-proposal').allTextContents()
  const overflow = []
  for (const size of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    await page.setViewportSize(size)
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    overflow.push([size.width, ...await dialog.evaluate(node => [
      document.documentElement.scrollWidth - document.documentElement.clientWidth, node.scrollWidth - node.clientWidth,
    ])])
    if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
      await expect(dialog).toHaveScreenshot('rule-history-' + size.width + '.png', { maxDiffPixels: 24 })
    }
  }
  await dialog.getByRole('button', { name: '返回规则详情' }).click()
  await historyButton.waitFor()
  const focusOnReturn = await historyButton.and(page.locator(':focus')).count()
  await details.getByRole('button', { name: '关闭' }).click()
  const focusOnClose = await ruleRow.and(page.locator(':focus')).count()
  const updatedBody = '复习后记录仍有疑问的内容。'
  await data('PATCH', path, { baseVersion: 2, body: updatedBody })
  await ruleRow.click()
  await historyButton.click()
  const updated = rows.filter({ has: page.getByText('当前', { exact: true }) })
    .getByText('修改正文', { exact: true })
  await updated.waitFor()
  expect(JSON.stringify({ current, rowSources, defaultStatuses, overflow, focusOnReturn, focusOnClose, afterReopen: await updated.textContent() }, null, 2) + '\n').toMatchSnapshot('rule-history-browser.json')
})
