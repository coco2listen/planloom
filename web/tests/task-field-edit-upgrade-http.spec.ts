import { expect } from '@playwright/test'
import { goalTestSession } from './goal-detail-fixture'
import { test } from './isolated-server'

test.use({ initialJar: process.env.PLANLOOM_TEST_PRE_TASK_FIELD_EDIT_JAR })

test('版本化旧任务请求在重启后复用原操作，保留较新的 Web 写入', async ({ page, service }) => {
  const { createTask, mcp, web, data } = await goalTestSession(page, service)
  const taskId = await createTask({ name: '阅读规格', estimatedMinutes: 50 })
  const path = '/tasks/' + taskId
  const originalBody = { baseVersion: 0, estimatedMinutes: 60 }
  const send = (token: Record<string, string>, payload: object) => page.request.patch(service.url + '/api' + path, {
    headers: { ...token, 'Idempotency-Key': 'legacy-update-task' }, data: payload,
  })
  const applied = await send(mcp, originalBody)
  const original = (await data('GET', '/history/TASK/' + taskId)).items[0]
  await service.restartInitialized()
  const updated = await data('PATCH', path + '/details', { estimatedMinutes: 80 }, web)
  const newMcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const replay = await send(newMcp, originalBody)
  const different = await send(newMcp, { ...originalBody, estimatedMinutes: 100 })
  const history = await data('GET', '/history/TASK/' + taskId)
  const current = await data('GET', path)
  expect(JSON.stringify({
    original: [applied.status(), (await applied.json()).data?.estimatedMinutes, original.channel],
    web: updated.estimatedMinutes,
    replay: [replay.status(), (await replay.json()).data?.estimatedMinutes,
      replay.headers()['operation-id'] === original.operationId],
    different: [different.status(), (await different.json()).code],
    current: [current.task.estimatedMinutes, current.task.version],
    history: history.items.map((entry: { channel: string; operationType: string }) => [entry.channel, entry.operationType]),
  }, null, 2) + '\n').toMatchSnapshot('task-field-edit-upgrade.json')
})
