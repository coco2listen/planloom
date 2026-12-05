import { expect } from '@playwright/test'
import { data, test } from './isolated-server'

test('决策依赖成环时保留原关系，Web 仍可定位有效依赖', async ({ page, request }) => {
  const first = '先决定学习资料'
  const second = '再决定练习顺序'
  const { decisionId: prerequisite } = await data<{ decisionId: string }>(await request.post('/api/decisions', {
    data: { question: first, status: 'PENDING' },
  }), 201)
  const { decisionId: dependent } = await data<{ decisionId: string }>(await request.post('/api/decisions', {
    data: { question: second, status: 'PENDING', dependsOnDecisionIds: [prerequisite] },
  }), 201)
  const cycle = await request.patch('/api/decisions/' + prerequisite, { data: { dependsOnDecisionIds: [dependent] } })
  expect(cycle.status(), await cycle.text()).toBe(422)
  expect(await cycle.json()).toMatchObject({ code: 'GRAPH_INVALID' })
  expect(cycle.headers()['content-type']).toContain('application/problem+json')
  const saved = await data<{ items: { decisionId: string; dependsOn: unknown[] }[] }>(await request.get('/api/decisions'))
  expect(saved.items.find(entry => entry.decisionId === prerequisite)?.dependsOn).toEqual([])

  await page.goto('/rules')
  await page.getByRole('link', { name: '决策', exact: true }).click()
  const decisions = page.getByRole('region', { name: '决策', exact: true })
  await decisions.getByRole('button', { name: second }).click()
  await page.getByRole('dialog').getByRole('link', { name: '依赖 ' + first }).click()
  await expect(decisions.getByRole('button', { name: first })).toBeFocused()
})

test('规则正文可从 Web 直接更新并保留目标范围', async ({ page, request }) => {
  const { goal: { goal: { goalId } } } = await data<{ goal: { goal: { goalId: string } } }>(
    await request.post('/api/goals', { data: { name: '规则适用目标' } }), 201,
  )
  const { rule: { ruleId } } = await data<{ rule: { ruleId: string } }>(await request.post('/api/rules', {
    data: { body: '每天练习一次', goalIds: [goalId], dateFrom: null, dateTo: null },
  }), 201)

  await page.goto('/rules')
  const rules = page.getByRole('region', { name: '规则列表' })
  await rules.getByRole('button', { name: '每天练习一次' }).click()
  await page.getByRole('button', { name: '编辑正文' }).click()
  const editor = page.getByRole('dialog', { name: '编辑规则' })
  await editor.getByRole('textbox', { name: '新正文' }).fill('每周安排一次完整练习')
  await editor.getByRole('button', { name: '保存修改' }).click()
  await expect(rules.getByRole('button', { name: '每周安排一次完整练习' })).toBeVisible()

  const { items } = await data<{ items: unknown[] }>(await request.get('/api/rules'))
  expect(items).toEqual([expect.objectContaining({
    ruleId, body: '每周安排一次完整练习',
    scope: expect.objectContaining({
      goals: [expect.objectContaining({ goal: expect.objectContaining({ id: goalId }) })],
    }),
  })])
})
