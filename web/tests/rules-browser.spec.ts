import { DatabaseSync } from 'node:sqlite'
import { expect } from '@playwright/test'
import { test } from './isolated-server'

test('规则页就地审核新规则，确认后显示规则与正文编辑', async ({ page, service }) => {
  await page.goto(service.url + '/setup')
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai')
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByRole('button', { name: '确认创建' }).click()
  await page.waitForURL(/\/day\/2026-11-19$/)
  const response = await page.request.post(service.url + '/api/rules', {
    headers: { Authorization: 'Bearer ' + await service.mcpToken(), 'Idempotency-Key': 'proposal' },
    data: { body: '每周完成一次模拟面试。', goalIds: [], dateFrom: null, dateTo: null },
  })
  if (response.status() !== 202) throw new Error(await response.text())
  await page.goto(service.url + '/rules')
  const nav = page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '规则与决策' })
  await page.getByRole('heading', { name: '新规则提议', exact: true }).waitFor()
  const pending = await nav.innerText()
  await page.getByRole('button', { name: '确认执行' }).click()
  const group = page.getByRole('region', { name: '长期规则', exact: true })
  await group.getByText('每周完成一次模拟面试。', { exact: true }).waitFor()
  await nav.getByText('1', { exact: true }).waitFor({ state: 'detached' })
  const toast = await page.getByText('新规则已生效', { exact: true }).innerText()
  await group.getByRole('button', { name: '编辑正文' }).click()
  const dialog = page.getByRole('dialog', { name: '编辑规则正文' })
  await dialog.getByLabel('新正文').fill('   ')
  const inputFailure = await dialog.getByText('请输入规则正文。').innerText()
  const invalidSaveBlocked = await dialog.getByRole('button', { name: '保存新版本' }).isDisabled()
  await dialog.getByLabel('新正文').fill('每周完成两次模拟面试。')
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  const focus = await group.getByRole('button', { name: '编辑正文' }).and(page.locator(':focus')).innerText()
  await group.getByRole('button', { name: '编辑正文' }).click()
  const restored = await dialog.getByLabel('新正文').inputValue()
  await dialog.getByRole('button', { name: '保存新版本' }).click()
  const updated = await group.getByText('每周完成两次模拟面试。', { exact: true }).innerText()
  expect(JSON.stringify({ pending, after: await nav.innerText(), toast, focus, restored, updated, inputFailure, invalidSaveBlocked }, null, 2))
    .toMatchSnapshot('rules-browser.json')
})

test('规则页核对适用范围并恢复目标范围已清空的规则', async ({ page, service }) => {
  await page.goto(service.url + '/setup')
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai')
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByRole('button', { name: '确认创建' }).click()
  await page.waitForURL(/\/day\/2026-11-19$/)
  const headers = { Authorization: 'Bearer ' + await service.mcpToken() }
  const send = async (path: string, key: string, data: object) => {
    const response = await page.request.post(service.url + '/api' + path, { headers: { ...headers, 'Idempotency-Key': key }, data })
    if (!response.ok()) throw new Error(await response.text())
    return (await response.json()).data
  }
  const goal = (await send('/goals', 'goal', { name: '数据库专项' })).goal.goal.goalId as string
  const create = (key: string, body: string, goalIds: string[]) => send('/rules', key, {
    body, goalIds, dateFrom: '2026-11-19', dateTo: '2026-11-21',
  })
  const primary = await create('primary', '练习事务与索引。', [])
  const seeded = await create('seeded', '继续实践。', [goal])
  // 目标永久删除由 S5 提供。此处让规则恢复表单读取已经清空的范围。
  const db = new DatabaseSync((await service.readWorkspace()).database.path)
  db.exec('BEGIN IMMEDIATE')
  db.prepare('DELETE FROM rule_goal WHERE rule_id = ?').run(seeded.rule.ruleId)
  db.prepare("UPDATE rule SET status = 'DISABLED', disabled_reason = 'GOAL_SCOPE_EMPTIED', version = 1 WHERE id = ?")
    .run(seeded.rule.ruleId)
  db.exec('COMMIT')
  db.close()

  await page.goto(service.url + '/rules')
  const current = page.getByRole('article', { name: primary.rule.body, exact: true })
  await current.getByRole('button', { name: '更多操作' }).click()
  await page.getByRole('button', { name: '调整适用范围', exact: true }).click()
  const scope = page.getByRole('dialog', { name: '调整适用范围' })
  await scope.getByRole('checkbox', { name: /数据库专项/ }).check()
  await scope.getByLabel('开始日期').fill('')
  await scope.getByLabel('结束日期').fill('')
  await scope.getByRole('button', { name: '预览影响' }).click()
  const impacts = await scope.getByRole('region', { name: '影响预览' }).innerText()
  await scope.getByRole('button', { name: '确认调整' }).click()
  await scope.waitFor({ state: 'hidden' })
  const moved = page.getByRole('region', { name: '长期规则', exact: true }).getByRole('article', { name: primary.rule.body })
  await moved.getByRole('button', { name: '更多操作' }).click()
  await page.getByRole('button', { name: '停用', exact: true }).click()
  const disable = page.getByRole('dialog', { name: '停用规则' })
  const disablePreview = await disable.getByRole('region', { name: '影响预览' }).innerText()
  await disable.getByRole('button', { name: '停用规则' }).click()
  await disable.waitFor({ state: 'hidden' })
  const count = await page.getByText('0 条生效中 · 0 条已过期 · 2 条已停用', { exact: true }).innerText()
  await page.getByRole('switch', { name: '显示已停用' }).check()
  const cleared = page.getByRole('article', { name: seeded.rule.body, exact: true })
  await cleared.getByRole('button', { name: '恢复', exact: true }).click()
  const enable = page.getByRole('dialog', { name: '恢复规则' })
  const mustSelect = await enable.getByText('请至少选择一个目标', { exact: true }).innerText()
  const previewState = await enable.getByRole('button', { name: '预览影响' }).isDisabled()
  await enable.getByRole('checkbox', { name: /数据库专项/ }).check()
  await enable.getByRole('button', { name: '预览影响' }).click()
  await enable.getByRole('button', { name: '恢复规则' }).click()
  await enable.waitFor({ state: 'hidden' })
  const restored = page.getByRole('region', { name: '临时规则', exact: true }).getByRole('article', { name: seeded.rule.body })
  expect(JSON.stringify({ impacts, disablePreview, count, mustSelect, previewState,
    restored: await restored.getByText('数据库专项', { exact: true }).innerText(),
  }, null, 2)).toMatchSnapshot('rules-browser-scope.json')
})

test('确认已失效的规则提议时显示真实结果和导航计数', async ({ page, service }) => {
  await page.goto(service.url + '/setup')
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai')
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByRole('button', { name: '确认创建' }).click()
  await page.waitForURL(/\/day\/2026-11-19$/)
  const token = 'Bearer ' + await service.mcpToken()
  const write = async (method: string, path: string, key: string, data: object) => {
    const response = await page.request.fetch(service.url + '/api' + path, {
      method, headers: { Authorization: token, 'Idempotency-Key': key }, data,
    })
    if (!response.ok()) throw new Error(await response.text())
    return (await response.json()).data
  }
  const created = await write('POST', '/rules', 'temporary', {
    body: '每周练习两次。', goalIds: [], dateFrom: '2026-11-19', dateTo: '2026-11-24',
  })
  const path = '/rules/' + created.rule.ruleId
  await write('PUT', path + '/scope', 'proposal', { baseVersion: 0, goalIds: [], dateFrom: null, dateTo: null })
  await write('PATCH', path, 'edit', { baseVersion: 0, body: '每周练习三次。' })
  await page.goto(service.url + '/rules')
  const rule = page.getByRole('article', { name: '每周练习三次。', exact: true })
  await rule.getByRole('button', { name: '确认执行' }).click()
  const invalid = await rule.getByRole('alert').innerText()
  const nav = page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '规则与决策' })
  await nav.getByText('1', { exact: true }).waitFor({ state: 'detached' })
  expect(JSON.stringify({ invalid, alerts: await page.getByText('规则变更已生效', { exact: true }).count(),
    nav: await nav.innerText(), group: await page.getByRole('region', { name: '临时规则', exact: true }).count(),
  }, null, 2)).toMatchSnapshot('rules-browser-invalidated.json')
})

test('业务日切换后在原规则页刷新生效状态并保留显示选项', async ({ page, service }) => {
  await page.goto(service.url + '/setup')
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai')
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByRole('button', { name: '确认创建' }).click()
  await page.waitForURL(/\/day\/2026-11-19$/)
  const seeded = await page.request.post(service.url + '/api/rules', {
    headers: { Authorization: 'Bearer ' + await service.mcpToken(), 'Idempotency-Key': 'clock-rule' },
    data: { body: '仅本业务日复习。', goalIds: [], dateFrom: '2026-11-19', dateTo: '2026-11-19' },
  })
  if (seeded.status() !== 201) throw new Error(await seeded.text())
  await page.goto(service.url + '/rules')
  const active = page.getByRole('region', { name: '临时规则' }).getByRole('article', { name: '仅本业务日复习。' })
  await active.waitFor()
  const option = page.getByRole('switch', { name: '显示已停用' })
  await option.check()
  const before = await active.locator('.rule-badge').innerText()
  const location = page.url()
  await service.setClock('2026-11-20T04:00:00Z')
  const expired = page.getByRole('region', { name: '暂不适用的规则' }).getByRole('article', { name: '仅本业务日复习。' })
  await expired.waitFor()
  expect(JSON.stringify({ before, after: await expired.locator('.rule-badge').innerText(),
    sameLocation: page.url() === location, optionRetained: await option.isChecked() }, null, 2) + '\n')
    .toMatchSnapshot('rules-day-refresh.json')
})
