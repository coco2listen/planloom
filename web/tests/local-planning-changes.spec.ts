import { once } from 'node:events'
import { mkdir, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { expect } from '@playwright/test'
import { DatabaseSync } from 'node:sqlite'
import { goalTestSession, withGoalMcp, withGoalMcpClient } from './goal-detail-fixture'
import { test } from './isolated-server'

test('确认一组显式任务改动，跨目标归属及原投入可从实际渠道读回', async ({ page, service }) => {
  const { createGoal, createTask, data, request, mcp } = await goalTestSession(page, service)
  const goal = (await createGoal({ name: '发布材料' })).goal.goal
  const other = (await createGoal({ name: '内部培训' })).goal.goal
  const primary = { goalId: goal.goalId }
  const secondary = { goalId: other.goalId }
  const original = await createTask({ name: '操作手册', executionScope: '安装、升级和培训手册', attributions: [primary, secondary] })
  const merged = await createTask({ name: '安装清单', executionScope: '单独列出安装前置', attributions: [primary, secondary] })
  const unrelated = await createTask({ name: '录制课程', attributions: [secondary] })
  const decision = await data('POST', '/decisions', {
    question: '培训如何验收？', status: 'CONFIRMED', conclusion: '保留现场演示。',
    links: [{ targetType: 'TASK', targetId: unrelated }],
  }, mcp)
  const activityTagId = (await data('GET', '/activity-tags')).items
    .find(({ builtinCode }: { builtinCode: string }) => builtinCode === 'STUDY').activityTagId
  await service.setClock('2026-11-19T05:00:00Z')
  await data('POST', '/days/2026-11-19/unplanned-activities', {
    name: '已整理安装前置', taskId: merged, activityTagId,
    timeRange: { start: { local: '2026-11-19T11:40' }, end: { local: '2026-11-19T12:00' } },
  })
  const detail = (id: string) => data('GET', '/tasks/' + id)
  const before = await detail(merged)
  const edits = [
    { kind: 'UPDATE_TASK_SCOPE', updateTaskScope: {
      taskId: original, baseVersion: (await detail(original)).task.version, executionScope: '安装及其前置',
    } },
    { kind: 'CANCEL_TASK', cancelTask: { taskId: merged, baseVersion: before.task.version } },
    { kind: 'ADD_TASK', addTask: {
      clientRef: 'upgrade', name: '升级指引', executionScope: '升级和回滚', parentTaskId: original,
    } },
  ]
  const saved = await withGoalMcp(service.home, call =>
    call('change_goal_route', { goalId: goal.goalId, baseVersion: goal.version, edits }))
  const proposal = saved.pendingChange
  const beforeConfirm = [(await detail(original)).task.executionScope, (await detail(merged)).task.status]
  const forbidden = await request('POST', '/pending-changes/' + proposal.pendingChangeId + '/confirm', undefined, mcp)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(service.url + saved.webPath)
  await page.getByRole('button', { name: '待确认变更 1' }).click()
  const review = page.getByRole('region', { name: '待确认变更', exact: true })
  await review.getByText('取消任务 · 安装清单', { exact: true }).waitFor()
  await page.screenshot({ path: test.info().outputPath('任务变更审核-390.png'), animations: 'disabled' })
  const preview = await review.getByRole('listitem').allInnerTexts()
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  await review.getByRole('button', { name: '确认执行', exact: true }).click()
  await page.getByRole('status').filter({ hasText: /已执行.*发布材料/ }).waitFor()
  const result = await withGoalMcp(service.home, async call => {
    const read = await call('get_pending_change', { pendingChangeId: proposal.pendingChangeId })
    const newId = read.routeChange.taskEdits.find((edit: { kind: string }) => edit.kind === 'ADD_TASK').task.id
    const [survivor, cancelled, added, untouched] = await Promise.all([original, merged, newId, unrelated]
      .map(taskId => call('get_task_detail', { taskId })))
    const goals = (value: Record<string, any>) => value.attributions
      .map(({ goal }: { goal: { name: string } }) => goal.name).sort()
    const decisions = await call('list_decisions', { status: ['CONFIRMED'] })
    const kept = decisions.items.find((item: { decisionId: string }) => item.decisionId === decision.decisionId)
    const actual = await call('search_task_execution_facts', { taskId: merged, q: '已整理安装前置' })
    return {
      status: read.status,
      channels: [read.proposedBy.channel, read.resolvedBy.channel],
      preservedSegment: cancelled.recentExecutionDays[0].entries[0].segments[0].segmentId
        === before.recentExecutionDays[0].entries[0].segments[0].segmentId,
      decision: [kept.question, kept.conclusion, kept.version, kept.links[0].id === unrelated],
      actual: actual.items.map((entry: { title: string; actualSeconds: number }) => [entry.title, entry.actualSeconds]),
      survivor: [survivor.task.taskId === original, survivor.task.executionScope, goals(survivor)],
      cancelled: [cancelled.task.taskId === merged, cancelled.task.status, cancelled.investment.ownActualSeconds, goals(cancelled)],
      added: [added.task.name, added.task.parent.id === original, added.task.executionScope, added.investment.ownActualSeconds, goals(added)],
      untouched: [untouched.task.name, untouched.task.status, untouched.task.version],
    }
  })
  expect(JSON.stringify({ beforeConfirm, forbidden: [forbidden.status, forbidden.body.code], preview, overflow, result }, null, 2) + '\n')
    .toMatchSnapshot('local-task-planning.json')
})

test('审批中断整组回滚，读回未生效后由用户再次确认', async ({ page, service }) => {
  const { createGoal, createTask, data, request, mcp } = await goalTestSession(page, service)
  const goal = (await createGoal({ name: '报告交付' })).goal.goal
  const attributions = [{ goalId: goal.goalId }]
  const first = await createTask({ name: '起草报告', executionScope: '草稿', completionCriteria: '已发给编辑', attributions })
  const second = await createTask({ name: '补做图表', attributions })
  const proposal = await data('POST', '/goals/' + goal.goalId + '/route-changes', {
    baseVersion: goal.version,
    edits: [
      { kind: 'UPDATE_TASK_SCOPE', updateTaskScope: { taskId: first, baseVersion: 0, completionCriteria: null } },
      { kind: 'ADD_TASK', addTask: { clientRef: 'review', name: '同行评阅', executionScope: '检查结论' } },
      { kind: 'CANCEL_TASK', cancelTask: { taskId: second, baseVersion: 0 } },
    ],
  }, mcp)
  const path = '/pending-changes/' + proposal.pendingChangeId
  const added = proposal.routeChange.taskEdits[1].task.id
  async function state() {
    const [review, main, cancelled, newTask] = await Promise.all([
      data('GET', path, undefined, mcp), data('GET', '/tasks/' + first),
      data('GET', '/tasks/' + second), request('GET', '/tasks/' + added),
    ])
    return { review: review.status, main: [main.task.executionScope, main.task.completionCriteria, main.task.version],
      other: cancelled.task.status, added: [newTask.status, newTask.body.data?.task?.name ?? null] }
  }
  using sqlite = new DatabaseSync((await service.readWorkspace()).database.path)
  // 触发最后一项失败，确保此前执行的新增和范围修订也回滚。
  sqlite.exec(`CREATE TRIGGER interrupt_route_cancellation BEFORE UPDATE OF status ON task
    WHEN OLD.name = '补做图表' AND NEW.status = 'CANCELLED'
    BEGIN SELECT RAISE(ABORT, '隔离测试中断路线确认'); END;`)
  const attempt = await request('POST', path + '/confirm')
  const rolledBack = await state()
  sqlite.exec('DROP TRIGGER interrupt_route_cancellation')
  await data('POST', path + '/confirm')
  const confirmed = await state()
  expect(JSON.stringify({ failed: [attempt.status, attempt.body.code], rolledBack, confirmed }, null, 2) + '\n')
    .toMatchSnapshot('local-task-planning-rollback.json')
})

test('相关任务变动使整个提议失效，保留后续独立编辑', async ({ page, service }) => {
  const { createGoal, createTask, data, request, mcp } = await goalTestSession(page, service)
  const goal = (await createGoal({ name: '核对清单' })).goal.goal
  const taskId = await createTask({ name: '核对数据', executionScope: '核对原表', attributions: [{ goalId: goal.goalId }] })
  const edits = [
    { kind: 'UPDATE_TASK_SCOPE', updateTaskScope: { taskId, baseVersion: 0, executionScope: '只核对合计' } },
    { kind: 'ADD_TASK', addTask: { clientRef: 'add', name: '核对明细' } },
  ]
  const path = '/goals/' + goal.goalId + '/route-changes'
  const proposal = await data('POST', path, { baseVersion: goal.version, edits }, mcp)
  await data('PATCH', '/tasks/' + taskId, { executionScope: '核对新版原表' }, mcp)
  const approved = await data('POST', '/pending-changes/' + proposal.pendingChangeId + '/confirm')
  const stale = await request('POST', path, { baseVersion: goal.version, edits }, mcp)
  const task = (await data('GET', '/tasks/' + taskId)).task
  const newTask = await request('GET', '/tasks/' + proposal.routeChange.taskEdits[1].task.id)
  expect(JSON.stringify({ approval: approved.status, stale: [stale.status, stale.body.code],
    scope: task.executionScope, newTask: [newTask.status, newTask.body.code] }, null, 2) + '\n')
    .toMatchSnapshot('local-task-planning-stale.json')
})

test('未承诺的发现沿用原任务和原业务日期，已有 Issue 只保留引用', async ({ page, service }) => {
  const { createGoal, createTask, data } = await goalTestSession(page, service)
  const goal = (await createGoal({ name: '整理原始凭证' })).goal.goal
  const taskId = await createTask({ name: '核对凭证', attributions: [{ goalId: goal.goalId }] })
  const content = '暂存：原编号可能重复，已有记录 https://github.com/coco2listen/planloom/issues/66'
  const businessDate = '2026-11-19'
  await withGoalMcp(service.home, async call => {
    await call('update_task_note', { taskId, kind: 'FACT', content })
    await call('update_day_note', { businessDate, kind: 'FACT', content: '暂存：后续可核对原编号。' })
  })
  await service.setClock('2026-11-20T05:00:00Z')
  const notes = await data('GET', '/tasks/' + taskId + '/notes')
  const found = await withGoalMcp(service.home, call => call('search_day_notes', { q: '原编号' }))
  const tasks = await data('GET', '/tasks?goalIds=' + goal.goalId)
  expect(JSON.stringify({
    notes: notes.items.map((item: { content: string }) => item.content),
    found: found.items.map((item: { businessDate: string; content: string }) => [item.businessDate, item.content]),
    scheduledWork: tasks.items.map((item: { name: string }) => item.name),
  }, null, 2) + '\n').toMatchSnapshot('local-planning-discovery.json')
})

test('提议实际写入后丢回执，只读回最新提议状态', async ({ page, service }) => {
  const { createGoal, createTask, data } = await goalTestSession(page, service)
  const goal = (await createGoal({ name: '发布材料' })).goal.goal
  const taskId = await createTask({ name: '撰写手册', executionScope: '安装与更新', attributions: [{ goalId: goal.goalId }] })
  const observed: [string | undefined, number][] = []
  const proxy = createServer(async (request, response) => {
    try {
      const headers = new Headers()
      for (const key of ['authorization', 'idempotency-key', 'content-type']) {
        const value = request.headers[key]
        if (typeof value === 'string') headers.set(key, value)
      }
      const chunks: Buffer[] = []
      for await (const chunk of request) chunks.push(chunk)
      const upstream = await fetch(service.url + request.url, { method: request.method, headers,
        body: request.method === 'POST' ? Buffer.concat(chunks) : undefined })
      const text = await upstream.text()
      observed.push([request.method, upstream.status])
      if (request.method === 'POST' && upstream.status === 202) {
        request.socket.destroy()
        return
      }
      response.writeHead(upstream.status, { 'Content-Type': upstream.headers.get('content-type')! })
      response.end(text)
    } catch {
      response.destroy()
    }
  }).listen(0, '127.0.0.1')
  try {
    await once(proxy, 'listening')
    const home = join(service.userHome, 'route-response-fault')
    await mkdir(home)
    await writeFile(join(home, 'config.json'), JSON.stringify({ port: (proxy.address() as AddressInfo).port }))
    await writeFile(join(home, 'mcp-token'), await service.mcpToken(), { mode: 0o600 })
    const result = await withGoalMcpClient(home, client => client.callTool({
      name: 'change_goal_route', arguments: { goalId: goal.goalId, baseVersion: goal.version, edits: [
        { kind: 'UPDATE_TASK_SCOPE', updateTaskScope: { taskId, baseVersion: 0, executionScope: '只写安装' } },
      ] },
    }))
    const readBack = result.structuredContent?.readBack as {
      goalReached: boolean
      fields: { routeChanges: Array<{ status: string; pendingChangeId: string; routeChange: { taskEdits: Array<{ scopeAfter: string }> } }> }
    } | undefined
    const pending = (await data('GET', '/goals/' + goal.goalId)).pendingChanges
    expect(JSON.stringify({ requests: observed, error: result.structuredContent?.code,
      goalReached: readBack?.goalReached, states: readBack?.fields.routeChanges.map(item => [
        item.status, item.pendingChangeId === pending[0].pendingChangeId, item.routeChange.taskEdits[0].scopeAfter,
      ]),
      retainedScope: (await data('GET', '/tasks/' + taskId)).task.executionScope,
    }, null, 2) + '\n').toMatchSnapshot('local-planning-proposal-readback.json')
  } finally {
    proxy.closeAllConnections()
    await new Promise<void>((resolve, reject) => proxy.close(error => error ? reject(error) : resolve()))
  }
})

test('待确认提议继续保护任务，永久删除只清理该任务的终态内容', async ({ page, service }) => {
  const { createGoal, createTask, data, request, mcp } = await goalTestSession(page, service)
  const goal = (await createGoal({ name: '归档报告' })).goal.goal
  const taskId = await createTask({ name: '临时草稿', executionScope: '临时待清理原文', attributions: [{ goalId: goal.goalId }] })
  const proposal = await data('POST', '/goals/' + goal.goalId + '/route-changes', {
    baseVersion: goal.version,
    edits: [
      { kind: 'UPDATE_TASK_SCOPE', updateTaskScope: { taskId, baseVersion: 0, executionScope: '临时待清理修订' } },
      { kind: 'ADD_TASK', addTask: { clientRef: 'keep', name: '审核定稿', executionScope: '保留审核范围' } },
    ],
  }, mcp)
  const taskPath = '/tasks/' + taskId
  const preview = () => data('POST', taskPath + '/deletion-preview')
  const pending = await preview()
  const proposalPath = '/pending-changes/' + proposal.pendingChangeId
  await data('POST', proposalPath + '/confirm')
  const approved = await preview()
  const response = await request('DELETE', taskPath + '?' + new URLSearchParams({
    baseVersion: '1', previewBasis: approved.previewBasis,
  }))
  const read = await data('GET', proposalPath, undefined, mcp)
  expect(JSON.stringify({
    pending: [pending.deletable, pending.blockers.map((item: { kind: string }) => item.kind)],
    deletion: response.status,
    status: read.status,
    taskEdits: read.routeChange.taskEdits.map((item: { task: { name: string; deleted: boolean }; scopeBefore: string; scopeAfter: string }) =>
      [item.task.name, item.task.deleted, item.scopeBefore, item.scopeAfter]),
  }, null, 2) + '\n').toMatchSnapshot('local-task-planning-deletion.json')
})

test.describe('升级后接续既有阶段提议', () => {
  const initialJar = process.env.PLANLOOM_TEST_PRE_ROUTE_TASK_JAR
  test.use({ initialJar })
  test.skip(!initialJar, '需要包含早期路线提议格式的打包 JAR')

  test('按旧预览依据确认启动前写入的提议', async ({ page, service }) => {
    const { createGoal, data, mcp } = await goalTestSession(page, service)
    const { goal: { goal } } = await createGoal({ name: '整理档案' })
    const goalPath = '/goals/' + goal.goalId
    const old = await data('POST', goalPath + '/route-changes', {
      baseVersion: goal.version, edits: [{ kind: 'ADD_PHASE', addPhase: { clientRef: 'old', name: '核对清单' } }],
    }, mcp)
    await service.restartInitialized()
    const path = '/pending-changes/' + old.pendingChangeId
    const current = await data('GET', path)
    const applied = await data('POST', path + '/confirm')
    const goalAfter = await data('GET', goalPath)
    expect(JSON.stringify({ before: current.status, basis: current.routeChange.previewBasis === old.routeChange.previewBasis,
      after: applied.status, phases: goalAfter.phases.map((item: { name: string }) => item.name) }, null, 2) + '\n')
      .toMatchSnapshot('local-planning-legacy-proposal.json')
  })
})

test('同一审批移动里程碑并修改关联任务，各自推进版本且失败整组回滚', async ({ page, service }) => {
  const { createGoal, createTask, data, request } = await goalTestSession(page, service)
  const { goal: { goal }, idMappings } = await createGoal({
    name: '发布报告',
    phases: [{ clientRef: 'draft', name: '撰写' }, { clientRef: 'publish', name: '发布' }],
    milestones: [{ clientRef: 'proof', name: '确认稿', phaseRef: 'draft' }],
  })
  const other = (await createGoal({ name: '内部汇报' })).goal.goal
  const id = (ref: string) => idMappings.find((item: { clientRef: string }) => item.clientRef === ref).id
  const attributions = [
    { goalId: goal.goalId, phaseId: id('draft'), milestoneId: id('proof') }, { goalId: other.goalId },
  ]
  const revised = await createTask({ name: '正文', executionScope: '草拟正文', attributions })
  const cancelled = await createTask({ name: '备份材料', attributions })
  const activityTagId = (await data('GET', '/activity-tags')).items
    .find(({ builtinCode }: { builtinCode: string }) => builtinCode === 'STUDY').activityTagId
  await service.setClock('2026-11-19T05:00:00Z')
  await data('POST', '/days/2026-11-19/unplanned-activities', {
    name: '撰写报告', taskId: revised, activityTagId,
    timeRange: { start: { local: '2026-11-19T12:10' }, end: { local: '2026-11-19T12:30' } },
  })
  const proposed = await withGoalMcp(service.home, call => call('change_goal_route', {
    goalId: goal.goalId, baseVersion: goal.version,
    edits: [
      { kind: 'MOVE_MILESTONE', moveMilestone: { milestoneId: id('proof'), phase: { phaseId: id('publish') } } },
      { kind: 'UPDATE_TASK_SCOPE', updateTaskScope: { taskId: revised, baseVersion: 0, executionScope: '只改结论' } },
      { kind: 'CANCEL_TASK', cancelTask: { taskId: cancelled, baseVersion: 0 } },
    ],
  }))
  const path = '/pending-changes/' + proposed.pendingChange.pendingChangeId
  using sqlite = new DatabaseSync((await service.readWorkspace()).database.path)
  async function observe() {
    const statsPath = '/stats?period=DAY&anchor=2026-11-19&dimension=GOAL&filter='
    const [change, report, draft, backup, history, ownGoal, otherGoal, ownStats, otherStats] = await Promise.all([
      data('GET', path), data('GET', '/goals/' + goal.goalId),
      data('GET', '/tasks/' + revised), data('GET', '/tasks/' + cancelled),
      data('GET', '/history/TASK/' + revised), data('GET', '/history/GOAL/' + goal.goalId),
      data('GET', '/history/GOAL/' + other.goalId),
      data('GET', statsPath + goal.goalId), data('GET', statsPath + other.goalId),
    ])
    const taskState = (detail: typeof draft) => ({
      version: detail.task.version, scope: detail.task.executionScope, status: detail.task.status,
      attributions: detail.attributions.map(({ goal, phase }: { goal: { name: string }; phase: { name: string } | null }) =>
        [goal.name, phase?.name ?? null]).sort((left: string[], right: string[]) => left[0].localeCompare(right[0], 'zh')),
    })
    const confirmed = (history: { items: Array<{ viaPendingChange?: { pendingChangeId: string }; channel: string;
      changes: Array<{ field: string }> }> }) => history.items.filter(item =>
      item.viaPendingChange?.pendingChangeId === change.pendingChangeId)
      .map(item => [item.channel, item.changes.map(({ field }) => field).sort()])
    const revisions = (taskId: string) => sqlite.prepare(`SELECT entity_version, field_name FROM field_revision
      WHERE entity_type = 'TASK' AND entity_id = ? AND entity_version > 0 ORDER BY field_name`).all(taskId)
    return { status: change.status, stage: report.phases.find((phase: { phaseId: string }) =>
      phase.phaseId === report.milestones[0].phaseId).name, draft: taskState(draft), backup: taskState(backup),
      historicalExecution: [draft.investment.ownActualSeconds, ownStats.measures.totalActualSeconds,
        otherStats.measures.totalActualSeconds],
      audit: [confirmed(history), confirmed(ownGoal), confirmed(otherGoal)],
      revisions: [revisions(revised), revisions(cancelled)] }
  }
  sqlite.exec(`CREATE TRIGGER interrupt_mixed_route BEFORE UPDATE OF status ON task
    WHEN OLD.name = '备份材料' AND NEW.status = 'CANCELLED'
    BEGIN SELECT RAISE(ABORT, '隔离测试中断混合路线确认'); END;`)
  const attempt = await request('POST', path + '/confirm')
  const rolledBack = await observe()
  sqlite.exec('DROP TRIGGER interrupt_mixed_route')
  await data('POST', path + '/confirm')
  const committed = await observe()
  expect(JSON.stringify({ failed: [attempt.status, attempt.body.code], rolledBack, committed }, null, 2) + '\n')
    .toMatchSnapshot('local-task-planning-mixed-route.json')
})

test('取消父任务审核显示受阻后代，新增后代使原审批依据失效', async ({ page, service }) => {
  const { createGoal, createTask, data } = await goalTestSession(page, service)
  const goal = (await createGoal({ name: '档案整理' })).goal.goal
  const attributions = [{ goalId: goal.goalId }]
  const parent = await createTask({ name: '整理档案', attributions })
  const child = await createTask({ name: '整理附件', parentTaskId: parent })
  const grandchild = await createTask({ name: '整理原始凭证', parentTaskId: child })
  const paused = await createTask({ name: '暂缓旧档', parentTaskId: parent })
  const alreadyBlocked = await createTask({ name: '校对旧档', parentTaskId: paused })
  await data('POST', '/tasks/' + paused + '/pause', { baseVersion: 0 })
  const activityTagId = (await data('GET', '/activity-tags')).items
    .find(({ builtinCode }: { builtinCode: string }) => builtinCode === 'STUDY').activityTagId
  await service.setClock('2026-11-19T05:00:00Z')
  await data('POST', '/days/2026-11-19/unplanned-activities', {
    name: '已录入原始凭证', taskId: grandchild, activityTagId,
    timeRange: { start: { local: '2026-11-19T12:10' }, end: { local: '2026-11-19T12:30' } },
  })
  await createTask({ name: '交付档案', attributions,
    dependencies: [{ dependsOnTaskId: parent, unmetReason: '需要整理后的档案' }] })
  const propose = (addChild = false) => withGoalMcp(service.home, call => call('change_goal_route', {
    goalId: goal.goalId, baseVersion: goal.version,
    edits: [
      { kind: 'CANCEL_TASK', cancelTask: { taskId: parent, baseVersion: 0 } },
      ...(addChild ? [{ kind: 'ADD_TASK', addTask: { clientRef: 'scans', name: '整理扫描件', parentTaskId: child } }] : []),
    ],
  }))
  const first = await propose()
  const late = await createTask({ name: '整理纸质档案', parentTaskId: parent })
  const firstPath = '/pending-changes/' + first.pendingChange.pendingChangeId
  const confirm = async (path: string) => (await data('POST', path + '/confirm')).status
  const summary = (proposal: typeof first) => {
    const { affectedTaskCount, taskEdits: [edit] } = proposal.pendingChange.routeChange
    const names = (refs: { name: string }[]) => refs.map(ref => ref.name).sort()
    return { affectedTaskCount, descendants: names(edit.blockedDescendants ?? []), dependencies: names(edit.dependentTasks) }
  }
  async function descendants(additionalTaskId?: string) {
    return await withGoalMcp(service.home, async call => {
      const rows = []
      const taskIds = [child, grandchild, late, alreadyBlocked]
      if (additionalTaskId) taskIds.push(additionalTaskId)
      for (const taskId of taskIds) {
        const detail = await call('get_task_detail', { taskId })
        rows.push([detail.task.name, detail.task.status, detail.task.version, detail.schedulability,
          detail.attributions.map(({ goal }: { goal: { name: string } }) => goal.name), detail.investment.ownActualSeconds])
      }
      return rows
    })
  }
  const before = await descendants()
  const stale = await confirm(firstPath)
  const next = stale === 'INVALIDATED' ? await propose(true) : first
  await page.setViewportSize({ width: 390, height: 844 })
  let preview: string[] = []
  let overflow: number | null = null
  if (stale === 'INVALIDATED') {
    await page.goto(service.url + next.webPath)
    await page.getByRole('button', { name: '待确认变更 1' }).click()
    const review = page.getByRole('region', { name: '待确认变更', exact: true })
    await review.getByText('取消任务 · 整理档案', { exact: true }).waitFor()
    preview = await review.getByRole('list', { name: '任务改动' }).getByRole('listitem').allInnerTexts()
    overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    await page.screenshot({ path: test.info().outputPath('取消父任务审核-390.png'), animations: 'disabled' })
    await review.getByRole('button', { name: '确认执行', exact: true }).click()
    await page.getByRole('status').filter({ hasText: /已执行.*档案整理/ }).waitFor()
  }
  const after = await descendants(next.pendingChange.routeChange.taskEdits[1]?.task.id)
  const resolution = await withGoalMcp(service.home, call => call('get_pending_change', {
    pendingChangeId: next.pendingChange.pendingChangeId,
  }))
  expect(JSON.stringify({
    first: summary(first), stale, before, next: summary(next), preview, overflow, after,
    resolution: [resolution.status, resolution.resolvedBy.channel],
  }, null, 2) + '\n').toMatchSnapshot('local-task-planning-cancel-parent.json')
})
