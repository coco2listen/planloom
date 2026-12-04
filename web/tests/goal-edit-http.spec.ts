import { expect } from '@playwright/test'
import { goalTestSession, withGoalMcp } from './goal-detail-fixture'
import { prepareWorkspace, test } from './isolated-server'

test('MCP 创建目标可显式将目标性质和实际进展留空', async ({ page, service }) => {
  await goalTestSession(page, service)
  const created = await withGoalMcp(service.home, call => call('create_goal', {
    name: '待细化目标', nature: null, progressNote: null,
  }))
  const { nature, progressNote, recentFocus } = created.data.goal.goal
  expect(JSON.stringify({ outcome: created.outcome, nature, progressNote, recentFocus }) + '\n')
    .toMatchSnapshot('goal-create-nullable-mcp.json')
})

test('目标普通修改按提交顺序写入并记录操作来源', async ({ page, request, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')!
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) }
  const create = await request.post(service.url + '/api/goals', {
    headers: mcp, data: { name: 'Java 后端' },
  })
  const id = (await create.json()).data.goal.goal.goalId
  const url = service.url + '/api/goals/' + id
  const patch = (data: object, headers: Record<string, string> = mcp) =>
    page.request.patch(url, { headers, data })
  const first = await patch({ baseVersion: 0, name: 'Java 基础' })
  const second = await patch({ description: '每周三次' }, web)
  const third = await patch({ name: 'Java 项目' }, web)
  const clear = await patch({ description: null })
  expect(JSON.stringify({
    operationsMatchHistory: (await request.get(service.url + '/api/history/GOAL/' + id, { headers: mcp }).then(r => r.json()))
      .data.items.slice(0, 4).map((item: { operationId: string }, index: number) =>
        item.operationId === [clear, third, second, first][index].headers()['operation-id']),
    clearStatus: clear.status(),
  }) + '\n').toMatchSnapshot('goal-edit-receipt.json')
  const read = await request.get(url, { headers: mcp })
  const summarize = async (response: typeof first) => {
    const body = await response.json()
    const goal = body.data?.goal
    if (!goal) return { status: response.status(), code: body.code, conflict: body.versionConflict }
    const history = body.data.recentHistory?.map((entry: {
      operationType: string; channel: string; changes: { field: string; oldValue: unknown; newValue: unknown }[]
    }) => ({
      operation: entry.operationType, channel: entry.channel, changes: entry.changes.map(
        ({ field, oldValue, newValue }) => [field, oldValue, newValue]),
    }))
    return { status: response.status(), name: goal.name, version: goal.version, description: goal.description, history }
  }
  expect(JSON.stringify(await Promise.all([first, second, third, read].map(summarize)), null, 2) + '\n').toMatchSnapshot('goal-edit-http.json')
})

test.describe('兼容含版本的请求', () => {
  test.use({ initialJar: process.env.PLANLOOM_TEST_PRE_GOAL_FIELD_EDIT_JAR })

  test('升级前目标和规则正文的操作历史在后续写入后仍可读', async ({ page, service }) => {
    const { createGoal, data, mcp, web } = await goalTestSession(page, service)
    const created = await createGoal({ name: '原目标', description: '原说明' })
    const dated = await createGoal({ name: '已有约束', deadlineDate: '2026-11-27', completionCriteria: '提交报告' })
    const { rule } = await data('POST', '/rules', {
      body: '原规则', dateFrom: '2026-11-19', dateTo: '2026-11-24', goalIds: [],
    }, mcp)
    const goalId = created.goal.goal.goalId
    const ruleId = rule.ruleId
    const goal = '/goals/' + goalId
    const rulePath = '/rules/' + ruleId
    const goalEdit = { baseVersion: 0, description: '早先保存的说明' }
    const ruleEdit = { baseVersion: 0, body: '早先保存的正文' }
    await data('PATCH', goal, goalEdit, mcp, 'legacy-goal')
    await data('PATCH', rulePath, ruleEdit, mcp, 'legacy-rule')
    const originalGoal = (await data('GET', '/history/GOAL/' + goalId)).items[0].operationId
    const originalRule = (await data('GET', '/history/RULE/' + ruleId)).items[0].operationId
    await service.restartInitialized()
    await data('PATCH', goal, { description: '新说明' }, web)
    await data('PATCH', rulePath, { body: '新正文' }, web)

    const goalHistory = await data('GET', '/history/GOAL/' + goalId)
    const oldGoalProperties = async (id: string) => {
      const { goal: { nature, progressNote, recentFocus, deadlineDate, completionCriteria } } = await data('GET', '/goals/' + id)
      return { nature, progressNote, recentFocus, deadlineDate, completionCriteria }
    }
    const ruleHistory = await data('GET', '/history/RULE/' + ruleId)
    expect(JSON.stringify({
      goal: [goalHistory.items.some((item: { operationId: string }) => item.operationId === originalGoal),
        (await data('GET', goal)).goal.description, goalHistory.items.length],
      upgradedGoals: await Promise.all([oldGoalProperties(goalId), oldGoalProperties(dated.goal.goal.goalId)]),
      rule: [ruleHistory.items.some((item: { operationId: string }) => item.operationId === originalRule),
        (await data('GET', '/rules')).items.find((item: { ruleId: string }) => item.ruleId === ruleId)?.body, ruleHistory.items.length],
    }, null, 2) + '\n').toMatchSnapshot('goal-rule-edit-upgrade.json')
  })
})
