import { expect } from '@playwright/test'
import { test } from './isolated-server'

test('目标普通修改按字段合并并返回冲突来源', async ({ page, request, service }) => {
  await page.goto(service.url + '/setup')
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai')
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByRole('button', { name: '确认创建' }).click()
  await page.waitForURL(/\/day\/2026-11-19$/)
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')!
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) }
  const create = await request.post(service.url + '/api/goals', {
    headers: { ...mcp, 'Idempotency-Key': 'create' }, data: { name: 'Java 后端' },
  })
  const id = (await create.json()).data.goal.goal.goalId
  const url = service.url + '/api/goals/' + id
  const patch = (key: string, data: object, headers: Record<string, string> = mcp) =>
    page.request.patch(url, { headers: { ...headers, 'Idempotency-Key': key }, data })
  const first = await patch('rename', { baseVersion: 0, name: 'Java 基础' })
  const second = await patch('description', { baseVersion: 0, description: '每周三次' }, web)
  const third = await patch('conflict', { baseVersion: 0, name: 'Java 项目' }, web)
  const replay = await patch('rename', { baseVersion: 0, name: 'Java 基础' })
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
  expect(JSON.stringify(await Promise.all([first, second, third, replay, read].map(summarize)), null, 2) + '\n').toMatchSnapshot('goal-edit-http.json')
})
