import { expect } from '@playwright/test'
import { goalTestSession } from './goal-detail-fixture'
import { test } from './isolated-server'

test.use({ initialJar: process.env.PLANLOOM_TEST_PRE_TASK_FIELD_EDIT_JAR })

test('旧任务操作保留历史，后续 Web 编辑继续写入', async ({ page, service }) => {
  const { createTask, mcp, web, data } = await goalTestSession(page, service)
  const taskId = await createTask({ name: '阅读规格', estimatedMinutes: 50 })
  const path = '/tasks/' + taskId
  const originalBody = { baseVersion: 0, estimatedMinutes: 60 }
  const applied = await page.request.patch(service.url + '/api' + path, {
    headers: service.usesLegacyServer() ? { ...mcp, 'Idempotency-Key': 'legacy-update-task' } : mcp,
    data: originalBody,
  })
  const original = (await data('GET', '/history/TASK/' + taskId)).items[0]
  await service.restartInitialized()
  const updated = await data('PATCH', path + '/details', { estimatedMinutes: 80 }, web)
  const history = await data('GET', '/history/TASK/' + taskId)
  const current = await data('GET', path)
  expect(JSON.stringify({
    original: [applied.status(), (await applied.json()).data?.estimatedMinutes, original.channel],
    web: updated.estimatedMinutes,
    originalInHistory: history.items.some((entry: { operationId: string }) => entry.operationId === original.operationId),
    current: [current.task.estimatedMinutes, current.task.version],
    history: history.items.map((entry: { channel: string; operationType: string }) => [entry.channel, entry.operationType]),
  }, null, 2) + '\n').toMatchSnapshot('task-field-edit-upgrade.json')
})
