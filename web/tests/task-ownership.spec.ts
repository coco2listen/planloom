import { expect } from '@playwright/test'
import { goalTestSession, withGoalMcpClient } from './goal-detail-fixture'
import { test } from './isolated-server'

test('Web 拒绝无归属的根任务，并保留有效创建的历史', async ({ page, service }) => {
  const { createGoal, data, request } = await goalTestSession(page, service)
  const missing = await request('POST', '/tasks/root', { name: '无归属任务', attributions: [] })
  const list = await data('GET', '/tasks?q=无归属任务')
  const { goalId } = (await createGoal({ name: '任务所属目标' })).goal.goal
  const created = await data('POST', '/tasks/root', {
    name: '已有归属的任务', attributions: [{ goalId }],
  })
  const history = await data('GET', '/history/TASK/' + created.taskId)
  expect(JSON.stringify({
    history: history.items.map(({ operationType, channel }: { operationType: string; channel: string }) =>
      [operationType, channel]),
    rejected: [missing.status, missing.body.code],
    taskCount: list.total,
  }, null, 2) + '\n').toMatchSnapshot('task-ownership-web.json')
})

test('MCP 单条和批量创建拒绝无归属的根，批量失败后可用同一键重试', async ({ page, service }) => {
  const { request, data, mcp } = await goalTestSession(page, service)
  const tasks = [
    { clientRef: 'child', parentRef: 'root', name: '批次子任务' },
    { clientRef: 'root', name: '批次根任务', attribution: {} },
  ]
  const missing = await withGoalMcpClient(service.home, client =>
    client.callTool({ name: 'create_task', arguments: { name: '单条无归属任务' } }))
  const rejected = await request('POST', '/goals', {
    name: '批次回滚目标', tasks: [...tasks, { clientRef: 'invalid', name: '批次无归属任务' }],
  }, mcp, 'ownership-batch')
  const beforeRetry = await data('GET', '/goals?q=批次回滚目标', undefined, mcp)
  const retried = await request('POST', '/goals', { name: '批次回滚目标', tasks }, mcp, 'ownership-batch')
  const child = retried.body.data?.idMappings.find(({ clientRef }: { clientRef: string }) => clientRef === 'child')
  const detail = child ? await data('GET', '/tasks/' + child.id, undefined, mcp) : undefined
  expect(JSON.stringify({
    missing: [missing.isError, missing.structuredContent?.code],
    rejected: [rejected.status, rejected.body.code, beforeRetry.total],
    retried: [retried.status, detail?.inheritedFromRoot, detail?.attributions[0]?.goal.name],
  }, null, 2) + '\n').toMatchSnapshot('task-ownership-batch.json')
})

test('移父成功后继承目标，解除父关系或最后一个目标会回滚', async ({ page, service }) => {
  const { createGoal, createTask, request, data, mcp } = await goalTestSession(page, service)
  const first = (await createGoal({ name: '原归属' })).goal.goal.goalId
  const second = (await createGoal({ name: '新归属' })).goal.goal.goalId
  const root = await createTask({ name: '目标树', attributions: [{ goalId: second }] })
  const moving = await createTask({ name: '移动的任务', attributions: [{ goalId: first }] })
  const clearing = await request('PUT', '/tasks/' + moving + '/attributions', { baseVersion: 0, attributions: [] }, mcp)
  const beforeMove = await data('GET', '/tasks/' + moving, undefined, mcp)
  const move = await request('PATCH', '/tasks/' + moving, { baseVersion: beforeMove.task.version, parentTaskId: root, clearOwnAttributions: true }, mcp)
  const moved = await data('GET', '/tasks/' + moving, undefined, mcp)
  const detach = await request('PATCH', '/tasks/' + moving, { baseVersion: moved.task.version, parentTaskId: null,
    name: '失败时不能改名' }, mcp)
  const final = await data('GET', '/tasks/' + moving, undefined, mcp)
  expect(JSON.stringify({
    clearing: [clearing.status, clearing.body.code, beforeMove.attributions[0]?.goal.name],
    move: move.status,
    detach: [detach.status, detach.body.code],
    final: [final.task.name, final.task.parent?.name, final.inheritedFromRoot, final.attributions[0]?.goal.name],
  }, null, 2) + '\n').toMatchSnapshot('task-ownership-relations.json')
})
