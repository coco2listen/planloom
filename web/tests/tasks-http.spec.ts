import { withFixtureGoal } from './goal-detail-fixture'
import { createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { expect, type APIResponse } from '@playwright/test'
import type { TaskList, TaskDetail as RelationDetail } from '../src/features/task/types/task'
import { prepareWorkspace, test } from './isolated-server'

type Created = {
  goal: { goal: { goalId: string; version: number } };
  idMappings: { clientRef: string; type: string; id: string }[];
}
type CreatedTask = { taskId: string; name: string; version: number; parent: { name: string } | null; root: { name: string } | null }

async function summary(response: APIResponse) {
  const body = await response.json()
  return [response.status(), body.code, response.headers()['www-authenticate'] ?? null]
}

async function data<T>(response: APIResponse): Promise<T> {
  const body = await response.json()
  if (!response.ok()) throw new Error(`HTTP ${response.status()} ${JSON.stringify(body)}`)
  return body.data as T
}

test('任务创建、原子图校验和列表筛选通过正式 HTTP 渠道', async ({ page, request, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const webRead = { 'Sec-Fetch-Site': 'same-origin' }
  const web = {
    ...webRead, Origin: service.url,
    'X-XSRF-TOKEN': decodeURIComponent((await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')!.value),
  }
  const invalid = { Authorization: 'Bearer invalid' }
  const post = (path: string, key: string, input: object, headers: Record<string, string> = mcp) =>
    page.request.post(service.url + '/api/' + path, { headers: { ...headers, 'Idempotency-Key': key }, data: input })
  const get = (query = '', headers: Record<string, string> = mcp) =>
    request.get(service.url + '/api/tasks' + query, { headers })
  const tags = await data<{ items: { name: string; activityTagId: string }[] }>(
    await request.get(service.url + '/api/activity-tags?category=TASK', { headers: webRead }))
  const activityTagId = tags.items.find(tag => tag.name === '学习')!.activityTagId

  const route = {
    name: 'Java 后端',
    phases: [{ clientRef: 'phase', name: '项目实践' }],
    milestones: [{ clientRef: 'milestone', phaseRef: 'phase', name: '完成订单服务' }],
    tasks: [
      { clientRef: 'child', name: 'Java 子任务', parentRef: 'parent', activityTagId, priority: 'HIGH', dueDate: '2026-11-23',
        dependencies: [{ taskRef: 'prerequisite', unmetReason: '待接口就绪' }] },
      { clientRef: 'parent', name: 'Java 父任务', activityTagId, attribution: { phaseRef: 'phase', milestoneRef: 'milestone' } },
      { clientRef: 'prerequisite', name: '前置接口', attribution: {} },
    ],
  }
  const createdGoal = await post('goals', 'create-java', route)
  const routeData = await data<Created>(createdGoal)
  const replay = await data<Created>(await post('goals', 'create-java', route))
  const java = routeData.goal.goal.goalId
  const refs = new Map(routeData.idMappings.map(item => [item.clientRef, item.id]))
  const databaseGoal = await data<Created>(await post('goals', 'create-db', { name: '数据库专项' }))
  const second = databaseGoal.goal.goal.goalId
  const repeatedGoal = await data<Created>(await post('goals', 'create-db', { name: '数据库专项', tasks: [] }))
  const goalTask = await post('tasks', 'existing-attribution', {
    name: 'Java 共享任务', activityTagId, priority: 'HIGH', dueDate: '2026-11-21',
    dependencies: [{ dependsOnTaskId: refs.get('prerequisite'), unmetReason: '共享任务需要可调用的接口' }],
    attributions: [{ goalId: java }, { goalId: second }],
  })
  const shared = await data<CreatedTask>(goalTask)
  const childResponse = await post('tasks', 'existing-parent', { name: '数据库子任务', parentTaskId: shared.taskId })
  const child = await data<CreatedTask>(childResponse)
  const independentResponse = await post('tasks/root', 'independent', { name: '整理电脑文件', attributions: [{ goalId: second }] }, web)
  const independent = await data<CreatedTask>(independentResponse)
  const repeated = await data<CreatedTask>(await post('tasks/root', 'independent', { name: '整理电脑文件', attributions: [{ goalId: second }] }, web))
  await data<CreatedTask>(await post('tasks', 'paused', { name: '暂缓整理', attributions: [{ goalId: second }] }))
  await data<CreatedTask>(await post('tasks', 'cancelled', { name: '可见的取消', attributions: [{ goalId: second }] }))
  await data<CreatedTask>(await post('tasks', 'archived', { name: '归档的取消', attributions: [{ goalId: second }] }))

  const graphCases = [
    { key: 'self', tasks: [{ clientRef: 'a', name: '回滚任务', attribution: {}, dependencies: [{ taskRef: 'a', unmetReason: '需要前置成果才能继续' }] }] },
    { key: 'ancestor', tasks: [{ clientRef: 'a', name: '回滚任务', attribution: {} },
      { clientRef: 'b', name: '回滚任务', parentRef: 'a', dependencies: [{ taskRef: 'a', unmetReason: '需要前置成果才能继续' }] }] },
    { key: 'descendant', tasks: [{ clientRef: 'a', name: '回滚任务', attribution: {}, dependencies: [{ taskRef: 'b', unmetReason: '需要前置成果才能继续' }] },
      { clientRef: 'b', name: '回滚任务', parentRef: 'a' }] },
    { key: 'parent-cycle', tasks: [{ clientRef: 'a', name: '回滚任务', parentRef: 'b' },
      { clientRef: 'b', name: '回滚任务', parentRef: 'a' }] },
    { key: 'dependency-cycle', tasks: [
      { clientRef: 'a', name: '回滚任务', attribution: {}, dependencies: [{ taskRef: 'b', unmetReason: '需要前置成果才能继续' }] },
      { clientRef: 'b', name: '回滚任务', attribution: {}, dependencies: [{ taskRef: 'c', unmetReason: '需要前置成果才能继续' }] },
      { clientRef: 'c', name: '回滚任务', attribution: {}, dependencies: [{ taskRef: 'a', unmetReason: '需要前置成果才能继续' }] },
    ] },
  ]
  const graphErrors = []
  for (const { key, tasks } of graphCases) {
    const rejected = await post('goals', key, { name: '回滚目标', tasks })
    const result = await rejected.json()
    graphErrors.push([key, rejected.status(), result.code, result.graphViolation?.relation,
      result.graphViolation?.kind, result.graphViolation?.path?.length])
  }
  const rollbackGoals = await data<{ total: number }>(await request.get(service.url + '/api/goals?q=回滚', { headers: mcp }))
  const rollbackTasks = await data<TaskList>(await get('?q=回滚&status=ALL'))
  const invalidAttribution = await post('tasks', 'invalid-attribution', {
    name: '回滚任务', attributions: [{ goalId: second, phaseId: refs.get('phase') }],
  })
  const forbiddenType = await post('tasks', 'invalid-ref-type', {
    name: '回滚任务', attributions: [{ goalId: second }], dependencies: [{ dependsOnTaskId: refs.get('phase'), unmetReason: '后续需要已交付的前置成果' }],
  })

  const db = new DatabaseSync((await service.readWorkspace()).database.path)
  let history: unknown
  try {
    // 状态写入属于 04。仅在隔离库准备读取状态，归属区间和依赖由正式 MCP 创建。
    db.exec(`UPDATE task SET status = 'PAUSED' WHERE name = '暂缓整理';
      UPDATE task SET status = 'CANCELLED' WHERE name IN ('可见的取消', '归档的取消');
      UPDATE task SET archived_at = updated_at WHERE name = '归档的取消';`)
    const legacyShape = ['createGoal', null, { name: '数据库专项', phases: [], milestones: [] }]
    const legacyFingerprint = createHash('sha256').update(JSON.stringify(legacyShape)).digest('hex')
    const saved = db.prepare("SELECT request_fingerprint FROM idempotency_record WHERE idempotency_key = 'create-db'").get()
    history = {
      existingGoalIdempotency: [saved?.request_fingerprint === legacyFingerprint, repeatedGoal.goal.goal.goalId === second],
      periods: db.prepare(`SELECT t.name AS task, g.name AS goal, p.valid_from_at = t.created_at AS fromCreation,
        p.valid_to_at IS NULL AS open FROM task_goal_period p
        JOIN task t ON t.id = p.task_id JOIN goal g ON g.id = p.goal_id ORDER BY t.name, g.name`).all(),
      dependencies: db.prepare(`SELECT d.unmet_reason AS reason, d.unmet_reason_at = t.created_at AS recordedAtCreation
        FROM task_dependency d JOIN task t ON t.id = d.task_id WHERE d.unmet_reason IS NOT NULL`).all(),
      invalidWrites: db.prepare(`SELECT COUNT(*) AS count FROM field_revision WHERE new_value LIKE '%回滚%'`).get(),
    }
  } finally {
    db.close()
  }

  const queries = {
    defaults: '',
    all: '?status=ALL',
    archivedDefaultStates: '?includeArchived=true',
    allAndArchived: '?status=ALL&includeArchived=true',
    cancelledAndArchived: '?status=CANCELLED&includeArchived=true',
    started: '?started=STARTED',
    notStartedCombined: `?q=jAvA&goalIds=${java}&goalIds=${second}&activityTagIds=${activityTagId}&priority=HIGH&priority=LOW&deadline=DUE_WITHIN_7_DAYS&status=TODO&status=PAUSED&started=NOT_STARTED`,
    goalOrIndependent: `?goalIds=${second}&includeIndependent=true&deadline=NONE&sort=NAME`,
    independent: '?includeIndependent=true',
    dueRange: '?deadline=RANGE&deadlineFrom=2026-11-21&deadlineTo=2026-11-23',
  }
  const lists = Object.fromEntries(await Promise.all(Object.entries(queries).map(async ([key, query]) => {
    const { items, total } = await data<TaskList>(await get(query))
    return [key, { total, items: items.map(item => item.name) }]
  })))
  const items = (await data<TaskList>(await get())).items
  const relationships = ['Java 子任务', 'Java 共享任务', '数据库子任务', '整理电脑文件'].map(name => {
    const task = items.find(item => item.name === name)!
    return { name, parent: task.parent?.name ?? null, started: task.started,
      attributions: task.attributions.map(value => [value.goal.name, value.phase?.name ?? null, value.milestone?.name ?? null]) }
  })
  const observed = {
    creation: [createdGoal.status(), goalTask.status(), childResponse.status(), independentResponse.status()],
    mappings: routeData.idMappings.map(({ clientRef, type }) => [clientRef, type]),
    versions: [routeData.goal.goal.version, shared.version, child.version, independent.version],
    replay: [JSON.stringify(replay.idMappings) === JSON.stringify(routeData.idMappings), repeated.taskId === independent.taskId],
    parentAndRoot: [child.parent?.name, child.root?.name],
    relationships, graphErrors, rollback: [rollbackGoals.total, rollbackTasks.total],
    invalidReferences: await Promise.all([invalidAttribution, forbiddenType].map(summary)),
    history, lists,
    invalidFilters: await Promise.all([
      await get('?status='), await get('?status=ALL&status=TODO'), await get('?deadline=RANGE'),
    ].map(summary)),
    channels: await Promise.all([
      await get('', webRead), await get(), await get('', invalid),
      await post('tasks', 'denied-task', { name: '拒绝' }, web),
      await post('tasks', 'invalid-task', { name: '拒绝' }, invalid),
      await post('tasks/root', 'denied-independent', { name: '拒绝' }),
      await post('tasks/root', 'invalid-independent', { name: '拒绝' }, invalid),
      await post('tasks/root', 'web-without-csrf', { name: '拒绝' }, webRead),
      await post('goals', 'denied-goal', route, web),
      await post('goals', 'invalid-goal', route, invalid),
    ].map(summary)),
  }
  expect(JSON.stringify(observed, null, 2) + '\n').toMatchSnapshot('tasks-http.json')
})

test('任务详情读取和生命周期使用各自的正式渠道', async ({ page, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const web = { 'Sec-Fetch-Site': 'same-origin', Origin: service.url,
    'X-XSRF-TOKEN': decodeURIComponent((await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')!.value) }
  const url = service.url + '/api/tasks'
  const ownedTask = withFixtureGoal(page, service)
  const created = await data<CreatedTask>(await page.request.post(url, {
    headers: { ...mcp, 'Idempotency-Key': 'detail-task' }, data: await ownedTask({ name: '任务详情验收' }),
  }))
  const task = url + '/' + created.taskId
  const mcpInvalid = { Authorization: 'Bearer invalid' }
  const webCsrfMissing = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin' }
  const read = (headers: Record<string, string>) => page.request.get(task, { headers })
  const patch = (suffix: string, key: string, input: object, headers: Record<string, string>) =>
    page.request.patch(task + suffix, { headers: { ...headers, 'Idempotency-Key': key }, data: input })
  const action = (name: string, key: string, baseVersion: number, headers: Record<string, string>) =>
    page.request.post(task + '/' + name, { headers: { ...headers, 'Idempotency-Key': key }, data: { baseVersion } })
  const webEdit = await data<RelationDetail['task']>(
    await patch('/details', 'web-criteria', { baseVersion: 0, completionCriteria: '逐项验收' }, web))
  const mcpMerge = await data<RelationDetail['task']>(
    await patch('', 'mcp-description', { baseVersion: 0, description: '说明保留' }, mcp))
  const clash = await patch('', 'same-field', { baseVersion: 0, completionCriteria: '覆盖已有标准' }, mcp)
  const sameField = await data<RelationDetail['task']>(clash)
  const clear = await data<RelationDetail['task']>(
    await patch('/details', 'clear-criteria', { completionCriteria: null }, web))
  const transitions = []
  const sequence: [string, Record<string, string>][] = [
    ['pause', web], ['resume', mcp], ['cancel', web], ['restore', mcp],
    ['pause', mcp], ['resume', web], ['cancel', mcp], ['restore', web],
  ]
  for (const [index, [name, headers]] of sequence.entries()) {
    const result = await data<RelationDetail['task']>(await action(name, 'transition-' + index, 4 + index, headers))
    transitions.push([result.status, result.version])
    if (index === 6) {
      const locked = await patch('/details', 'cancelled-criteria', { baseVersion: 0, completionCriteria: '越过锁定' }, web)
      transitions.push([locked.status(), (await locked.json()).code])
    }
  }
  const illegal = await action('restore', 'illegal-restore', 12, mcp)
  const after = await data<RelationDetail>(await read(mcp))
  const csrfRejected = await Promise.all(['pause', 'resume', 'cancel', 'restore']
    .map(name => action(name, 'csrf-' + name, 12, webCsrfMissing).then(summary)))
  const invalidToken = await Promise.all(['pause', 'resume', 'cancel', 'restore']
    .map(name => action(name, 'invalid-' + name, 12, mcpInvalid).then(summary)))
  const channels = await Promise.all([
    read(webCsrfMissing), read(mcp), read(mcpInvalid), read({ Origin: 'https://example.invalid' }),
    patch('', 'mcp-only', { baseVersion: 12, name: '拒绝' }, web),
    patch('', 'mcp-invalid', { baseVersion: 12, name: '拒绝' }, mcpInvalid),
    patch('/details', 'web-only', { baseVersion: 12, name: '拒绝' }, mcp),
    patch('/details', 'web-invalid', { baseVersion: 12, name: '拒绝' }, mcpInvalid),
    patch('/details', 'web-csrf', { baseVersion: 12, name: '拒绝' }, webCsrfMissing),
    patch('/details', 'web-foreign-fields', { baseVersion: 12, dependencies: [] }, web),
    patch('', 'mcp-foreign-fields', { baseVersion: 12, attributions: [] }, mcp),
  ].map(async response => summary(await response)))
  await data(await action('cancel', 'before-archive', 12, mcp))
  await data(await action('archive', 'archive-task', 13, web))
  const archiveLocked = await patch('', 'patch-archived', { name: '不能改名', dependencies: [], baseVersion: 12 }, mcp)
  const archived = await data<RelationDetail>(await read(mcp))
  const observed = {
    updates: [webEdit.version, mcpMerge.version, mcpMerge.completionCriteria, mcpMerge.description,
      clear.version, clear.completionCriteria],
    sameField: [clash.status(), sameField.version, sameField.completionCriteria],
    transitions,
    illegalAndReadback: [illegal.status(), (await illegal.json()).code, after.task.status, after.task.version],
    archived: [archiveLocked.status(), (await archiveLocked.json()).code, archived.task.name, archived.task.version],
    channels, csrfRejected, invalidToken,
  }
  expect(JSON.stringify(observed, null, 2) + '\n').toMatchSnapshot('task-detail-status.json')
})

test('任务详情在跨目标依赖并发编辑后读回实际依赖，以及独立的归属和祖先阻断', async ({ page, request, service }) => {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const base = service.url + '/api'
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const write = (method: 'post' | 'patch', path: string, key: string, input: object) =>
    request[method](base + path, { headers: { ...mcp, 'Idempotency-Key': key }, data: input })
  const create = (key: string, input: object) => write('post', '/tasks', key, input).then(data<CreatedTask>)
  const load = (id: string, headers = mcp as Record<string, string>) =>
    request.get(base + '/tasks/' + id, { headers }).then(data<RelationDetail>)
  const goal = async (key: string, name: string) => data<Created>(await write('post', '/goals', key, { name }))
  const first = (await goal('first-route', '进行中的目标')).goal.goal.goalId
  const second = (await goal('second-route', '另一个目标')).goal.goal.goalId
  const root = await create('detail-root', { name: '根任务', attributions: [{ goalId: first }] })
  const child = await create('detail-child', { name: '子任务', parentTaskId: root.taskId })
  const other = await create('cross-goal-task', { name: '跨目标任务', attributions: [{ goalId: second }] })
  const proposals = await Promise.all([
    write('patch', '/tasks/' + root.taskId, 'root-depends-on-other', {
      baseVersion: 0, estimatedMinutes: 30, dependencies: [{ dependsOnTaskId: other.taskId, unmetReason: '等待另一项工作' }],
    }),
    write('patch', '/tasks/' + other.taskId, 'other-depends-on-root', {
      baseVersion: 0, estimatedMinutes: 30, dependencies: [{ dependsOnTaskId: root.taskId, unmetReason: '等待另一项工作' }],
    }),
  ])
  const outcomes = (await Promise.all(proposals.map(async response => {
    const body = await response.json()
    return [response.status(), body.code, body.graphViolation?.relation ?? null, body.graphViolation?.kind ?? null]
  }))).sort((a, b) => Number(a[0]) - Number(b[0]))
  const winner = proposals[0].ok() ? root : other
  const predecessor = winner.taskId === root.taskId ? other : root
  const before = await load(winner.taskId)
  const afterRejected = await load(predecessor.taskId)
  const staleDependencies = await write('patch', '/tasks/' + winner.taskId, 'stale-dependencies', {
    baseVersion: 0, name: '应保留现名', dependencies: [],
  })
  const rejectedAsAncestor = await write('patch', '/tasks/' + child.taskId, 'child-depends-on-root', {
    baseVersion: 0, name: '应回滚的子任务名称', dependencies: [{ dependsOnTaskId: root.taskId, unmetReason: '子任务需要读取前置成果' }],
  })
  const rejectedParent = await write('patch', '/tasks/' + child.taskId, 'parent-cycle', {
    baseVersion: 0, name: '应回滚的父子变更', parentTaskId: child.taskId,
  })
  const missingBasis = await write('patch', '/tasks/' + child.taskId, 'no-graph-basis', {
    name: '缺少结构版本', parentTaskId: null,
  })
  await data(await write('post', '/tasks/' + predecessor.taskId + '/cancel', 'cancel-prerequisite', { baseVersion: 0 }))
  const after = await load(winner.taskId)
  const childDetail = await load(child.taskId)
  const webRoot = await load(root.taskId, { 'Sec-Fetch-Site': 'same-origin' })
  const state = (detail: RelationDetail) => detail.predecessors.map(value =>
    [value.status, value.satisfied, value.cancelled, value.unmetReason?.text, value.unmetReason?.recordedAt ?? null])
  const evidence = {
    outcomes, before: state(before), after: state(after),
    versionsAndEdges: [before.task.version, afterRejected.task.version, afterRejected.predecessors.length, afterRejected.successors.length],
    rootDetail: [webRoot.subtasks.map(value => value.task.name), webRoot.subtaskCounts, webRoot.task.blockedActions],
    child: [childDetail.task.parent?.name, childDetail.task.root?.name, childDetail.inheritedFromRoot,
      childDetail.attributions.map(value => [value.goal.name, value.pathValid])],
    ancestorBlock: childDetail.schedulability.reasons.includes('ANCESTOR_PAUSED_OR_CANCELLED') === (predecessor.taskId === root.taskId),
    cycleAndAncestor: [rejectedAsAncestor.status(), (await rejectedAsAncestor.json()).code],
    mixedRollback: {
      estimates: [before.task.estimatedMinutes, afterRejected.task.estimatedMinutes],
      child: [childDetail.task.name, childDetail.task.version, childDetail.task.parent?.name],
      parentCycle: [rejectedParent.status(), (await rejectedParent.json()).code],
      missingBasis: [missingBasis.status(), (await missingBasis.json()).code],
      staleDependencies: [staleDependencies.status(), (await staleDependencies.json()).code,
        after.task.version, after.task.name === before.task.name],
    },
    schedulabilityWithUnmet: after.schedulability,
  }
  expect(JSON.stringify(evidence, null, 2) + '\n').toMatchSnapshot('task-detail-graph.json')
})
