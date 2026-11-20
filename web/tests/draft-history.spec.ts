import { randomUUID } from 'node:crypto'
import { expect, type APIResponse } from '@playwright/test'
import type { DraftHistoryPageVO, DraftVO } from '../src/features/dayplan/types/dayplan'
import type { ActivityTagListVO } from '../src/features/schedule/types/schedule'
import type { SetupStateVO } from '../src/features/setup/types/setup'
import { test } from './isolated-server'

async function readData<T>(response: APIResponse): Promise<T> {
  const payload = await response.json()
  if (!response.ok()) throw new Error('HTTP ' + response.status() + ' ' + JSON.stringify(payload))
  return payload.data
}

test('打包服务读回多次草稿保存的全部修订', async ({ request, service }, info) => {
  const headers = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin' }
  await readData<SetupStateVO>(await request.get(service.url + '/api/setup', { headers }))
  const state = await request.storageState()
  const token = state.cookies.find(cookie => cookie.name === 'XSRF-TOKEN')?.value
  if (!token) throw new Error('缺少 Web CSRF Cookie')
  const web = () => ({ ...headers, 'X-XSRF-TOKEN': decodeURIComponent(token), 'Idempotency-Key': randomUUID() })

  await readData<SetupStateVO>(await request.post(service.url + '/api/setup', {
    headers: web(),
    data: { name: '草稿历史联验', location: service.workspace, zoneId: 'UTC', boundaryTime: '04:00' },
  }))
  const deadline = Date.now() + 10_000
  while (!(await service.health()).initialized) {
    if (Date.now() >= deadline) throw new Error('隔离服务初始化超时')
    await new Promise(resolve => setTimeout(resolve, 100))
  }

  const tags = await readData<ActivityTagListVO>(await request.get(service.url + '/api/activity-tags', { headers }))
  const meal = tags.items.find(tag => tag.builtinCode === 'MEAL')
  if (!meal) throw new Error('隔离内置标签中缺少用餐')
  await readData(await request.patch(service.url + '/api/activity-tags/' + meal.activityTagId, {
    headers: web(), data: { baseVersion: meal.version, includeInPlan: true },
  }))

  const datePath = '/api/days/2026-11-20'
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const draft = await readData<DraftVO>(await request.put(service.url + datePath + '/draft', {
    headers: { ...mcp, 'Idempotency-Key': randomUUID() },
    data: { draftId: null, baseDraftVersion: null, aiSummary: null, items: [], unscheduledTasks: [] },
  }))
  const itemsPath = '/api/drafts/' + draft.draftId + '/items'
  const range = (end: string) => ({ start: { local: '2026-11-20T08:00' }, end: { local: '2026-11-20T' + end } })
  let current = await readData<DraftVO>(await request.post(service.url + itemsPath, {
    headers: web(),
    data: { baseDraftVersion: draft.draftVersion, kind: 'LIFE', activityTagId: meal.activityTagId, timeRange: range('08:30') },
  }))
  const itemPath = itemsPath + '/' + current.items[0].planItemId
  const edits = 40
  for (let index = 0; index < edits; index++) {
    current = await readData<DraftVO>(await request.patch(service.url + itemPath, {
      headers: web(),
      data: { baseDraftVersion: current.draftVersion, timeRange: range(index % 2 === 0 ? '08:45' : '08:30') },
    }))
  }

  const start = performance.now()
  const response = await request.get(service.url + datePath + '/draft-revisions?limit=3', { headers: mcp })
  const raw = await response.body()
  const elapsedMs = performance.now() - start
  const history = await readData<DraftHistoryPageVO>(response)
  const revisions = history.items[0].revisions
  await info.attach('草稿历史响应实测', {
    body: JSON.stringify({ status: response.status(), bytes: raw.length, elapsedMs, revisions: revisions.length }),
    contentType: 'application/json',
  })
  expect(JSON.stringify({
    status: response.status(),
    draftCount: history.total,
    nextCursor: history.nextCursor,
    revisionNumbers: revisions.map(revision => revision.revisionNo),
    oldest: revisions.at(-1)?.kind,
    latest: revisions[0].kind,
    sourceChannels: [...new Set(revisions.map(revision => revision.change.channel))],
  }, null, 2) + '\n').toMatchSnapshot('draft-history.json')
})
