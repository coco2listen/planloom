import { DatabaseSync } from 'node:sqlite'
import { expect, type APIResponse } from '@playwright/test'
import { prepareWorkspace, test } from './isolated-server'

test('MCP 创建目标路线、原子拒绝无效关系并按渠道读回', async ({ page, request, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const bearer = { Authorization: 'Bearer ' + await service.mcpToken() }
  const web = { 'Sec-Fetch-Site': 'same-origin' }
  const create = (key: string, data: object, headers: Record<string, string> = bearer) =>
    request.post(service.url + '/api/goals', { headers: { ...headers, 'Idempotency-Key': key }, data })
  const list = (query = '', headers: Record<string, string> = bearer) =>
    request.get(service.url + '/api/goals' + query, { headers })
  const input = {
    name: 'Java 后端', priority: 'HIGH', deadlineDate: '2026-11-22',
    phases: [
      { clientRef: 'base', name: '基础学习', exitConditions: [{ content: '完成基础题', referencedMilestoneRef: 'quiz' }] },
      { clientRef: 'project', name: '项目实践', predecessorRefs: ['base'] },
      { clientRef: 'interview', name: '面试准备', predecessorRefs: ['base'] },
    ],
    milestones: [
      { clientRef: 'quiz', phaseRef: 'base', name: '基础测验', conditions: [{ content: '独立完成 20 道题' }] },
      { clientRef: 'notes', name: '整理笔记' },
    ],
  }
  const result = await create('create-route', input)
  const payload = (await result.json()).data
  if (!payload) throw new Error('创建目标路线失败，HTTP ' + result.status())
  const ids = new Map<string, string>(payload.idMappings.map(({ id, clientRef }: { id: string; clientRef: string }) => [id, clientRef]))
  const refs = (idsToNormalize: string[]) => idsToNormalize.map(id => ids.get(id) ?? '未知')
  const detail = (headers: Record<string, string> = bearer) =>
    request.get(service.url + '/api/goals/' + payload.goal.goal.goalId, { headers })
  const read = await detail()
  const webRead = await detail(web)
  const replay = (await (await create('create-route', input)).json()).data
  const self = await create('self', { name: '不应写入', phases: [{ clientRef: 'a', name: 'a', predecessorRefs: ['a'] }] })
  const cycle = await create('cycle', { name: '不应写入', phases: [
    { clientRef: 'a', name: 'a', predecessorRefs: ['c'] },
    { clientRef: 'b', name: 'b', predecessorRefs: ['a'] },
    { clientRef: 'c', name: 'c', predecessorRefs: ['b'] },
  ] })
  const observedProblem = async (response: APIResponse) => {
    const problem = await response.json()
    return { status: response.status(), code: problem.code, authenticate: response.headers()['www-authenticate'] ?? null }
  }
  await create('low', { name: 'Java 练习', priority: 'LOW', deadlineDate: '2026-11-20' })
  await create('medium', { name: '数据库专项', priority: 'MEDIUM' })
  await create('completed', { name: 'Java 已完成' })
  await create('archived', { name: 'Java 已归档' })
  // 本票不包含目标状态写入，在隔离数据库预置已完成与已归档的读取数据。
  const database = new DatabaseSync((await service.readWorkspace()).database.path)
  try {
    database.prepare("UPDATE goal SET status = 'COMPLETED' WHERE name = ?").run('Java 已完成')
    database.prepare("UPDATE goal SET status = 'CANCELLED', archived_at = updated_at WHERE name = ?").run('Java 已归档')
  } finally {
    database.close()
  }
  const queries = ['', '?q=jAvA', '?status=ALL', '?includeArchived=true', '?status=ALL&includeArchived=true', '?status=CANCELLED&includeArchived=true', '?q=JAVA&sort=DEADLINE', '?priority=LOW&deadline=DUE_WITHIN_7_DAYS&sort=PRIORITY']
  const lists = await Promise.all(queries.map(async query => {
    const { data } = await (await list(query)).json()
    return { query, items: data.items.map(({ name, milestones, tasks }: { name: string; milestones: object; tasks: object }) => ({ name, milestones, tasks })), total: data.total }
  }))
  const readBack = (await read.json()).data
  const route = readBack.phases.map((phase: { phaseId: string; name: string; predecessorPhaseIds: string[]; successorPhaseIds: string[]; milestoneIds: string[]; exitConditions: { content: string; referencedMilestone: { id: string } }[] }) => ({
    ref: ids.get(phase.phaseId),
    name: phase.name,
    predecessors: refs(phase.predecessorPhaseIds),
    successors: refs(phase.successorPhaseIds),
    milestones: refs(phase.milestoneIds),
    conditions: phase.exitConditions.map(condition => [condition.content, ids.get(condition.referencedMilestone.id)]),
  }))
  const mcpBad = { Authorization: 'Bearer invalid' }
  const observed = {
    create: result.status(),
    replaySameMapping: JSON.stringify(replay.idMappings) === JSON.stringify(payload.idMappings),
    mapping: payload.idMappings.map(({ clientRef, type }: {clientRef: string; type: string}) => ({ clientRef, type })),
    reads: { mcp: read.status(), web: webRead.status(), webList: (await list('', web)).status(),
      mcpActions: readBack.goal.allowedActions, webActions: (await webRead.json()).data.goal.allowedActions,
      versions: [payload.goal.goal.version, readBack.goal.version] },
    route,
    milestones: readBack.milestones.map(({ name, phaseId, conditions }: {name: string; phaseId: string | null; conditions: {content: string}[]}) => ({
      name, phase: phaseId === null ? null : ids.get(phaseId),
      conditions: conditions.map(({ content }) => content),
    })),
    progress: readBack.progress,
    graphs: await Promise.all([self, cycle].map(observedProblem)),
    rollback: (await (await list('?q=不应写入&status=ALL')).json()).data,
    lists,
    channelErrors: await Promise.all([
      await create('invalid', input, mcpBad), await list('', mcpBad), await detail(mcpBad),
      await page.request.post(service.url + '/api/goals', { headers: {
        ...web, Origin: service.url, 'Idempotency-Key': 'web-write',
        'X-XSRF-TOKEN': decodeURIComponent((await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')!.value),
      }, data: input }),
    ].map(observedProblem)),
  }
  expect(JSON.stringify(observed, null, 2) + '\n').toMatchSnapshot('goals-http.json')
})

test('无键目标写入与旧键重放可在同一规划空间并存', async ({ page, request, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const bearer = { Authorization: 'Bearer ' + await service.mcpToken() }
  const write = (name: string, legacyKey?: string) => request.post(service.url + '/api/goals', {
    headers: legacyKey ? { ...bearer, 'Idempotency-Key': legacyKey } : bearer,
    data: { name },
  })
  const keyless = await write('无键建立目标')
  const keyed = await write('旧客户端目标', 'existing-client-key')
  const replay = await write('旧客户端目标', 'existing-client-key')
  const mismatch = await write('不同内容', 'existing-client-key')
  const web = await page.request.get(service.url + '/api/goals?status=ALL', {
    headers: { 'Sec-Fetch-Site': 'same-origin' },
  })
  const { data } = await web.json()
  const database = new DatabaseSync((await service.readWorkspace()).database.path, { readOnly: true })
  const audit = database.prepare(`
    SELECT COUNT(*) AS operations, COUNT(i.idempotency_key) AS legacy
    FROM operation_record AS o
    LEFT JOIN idempotency_record AS i ON i.operation_id = o.id
    WHERE o.operation_type = 'CREATE_GOAL'
  `).get()
  database.close()
  const observed = {
    keyless: keyless.status(),
    keyed: keyed.status(),
    replay: replay.status(),
    sameGoal: (await keyed.json()).data?.goal.goal.goalId === (await replay.json()).data?.goal.goal.goalId,
    mismatch: [mismatch.status(), (await mismatch.json()).code],
    audit,
    web: data?.items.map(({ name }: { name: string }) => name).sort(),
  }
  expect(JSON.stringify(observed, null, 2) + '\n').toMatchSnapshot('goal-keyless-and-legacy.json')
})
