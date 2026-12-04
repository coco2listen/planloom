import { createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { expect, type Page } from '@playwright/test'
import { prepareWorkspace, test } from './isolated-server'

async function session(page: Page, service: { url: string; workspace: string; mcpToken(): Promise<string> }) {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')!
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) }
  let sequence = 0
  const send = async (method: string, path: string, data?: object, headers: Record<string, string> = web, key = String(++sequence)) => {
    const response = await page.request.fetch(service.url + '/api' + path, { method, headers: { ...headers, ...(key ? { 'Idempotency-Key': key } : {}) }, data })
    return { status: response.status(), body: await response.json() }
  }
  return { send, mcp, web }
}

function state(response: Awaited<ReturnType<Awaited<ReturnType<typeof session>>['send']>>) {
  return [
    response.status, response.body.code,
    response.body.data?.pendingChange?.status ?? response.body.data?.goal?.status ?? response.body.data?.milestone?.status ?? response.body.data?.status ?? null,
  ]
}

test('打包服务预览并执行目标和里程碑状态转换', async ({ page, service }) => {
  const { send, mcp, web } = await session(page, service)
  const read = async (path: string) => (await send('GET', path)).body.data
  const created = (await send('POST', '/goals', { name: '目标路线', phases: [{ clientRef: 'p', name: '阶段' }] }, mcp)).body.data
  const goalPath = '/goals/' + created.goal.goal.goalId
  const phaseId = created.idMappings[0].id
  const milestone = (await send('POST', goalPath + '/milestones', { name: '交付', expectedDate: '2026-12-01' }, mcp)).body.data
  const milestonePath = '/milestones/' + milestone.milestoneId
  const basis = (target: string, action: string, baseVersion: number) => send('POST', target + '/' + action + '/preview', { baseVersion })
  const act = (target: string, action: string, baseVersion: number, previewBasis: string, key?: string) =>
    send('POST', target + '/' + action, { baseVersion, previewBasis }, web, key)
  const db = new DatabaseSync((await service.readWorkspace()).database.path)
  const audit = () => Number(db.prepare('SELECT count(*) size FROM operation_record').get()!.size)
  const switchProposal = (await send('POST', goalPath + '/phase-switches', { baseVersion: 0, startPhaseIds: [phaseId], completePhaseIds: [] }, mcp)).body.data
  const review = (item: { pendingChangeId: string }, key: string) => send('POST', '/pending-changes/' + item.pendingChangeId + '/confirm', undefined, web, key)
  const before = audit()
  const pause = await basis(goalPath, 'pause', 0)
  await expect(JSON.stringify({ preview: state(pause), writes: audit() - before })).toMatchSnapshot('goal-lifecycle-readonly.json')
  const paused = await act(goalPath, 'pause', 0, pause.body.data.previewBasis)
  const blocked = await review(switchProposal, 'phase-review')
  const pendingBlocked = (await read('/pending-changes/' + switchProposal.pendingChangeId)).status
  const blockedPhase = (await read(goalPath)).phases[0].status
  const resume = await basis(goalPath, 'resume', 1)
  const resumed = await act(goalPath, 'resume', 1, resume.body.data.previewBasis)
  const applied = await review(switchProposal, 'phase-review')
  const switchedPhase = (await read(goalPath)).phases[0].status
  const mPause = await basis(milestonePath, 'pause', 0)
  const mPaused = await act(milestonePath, 'pause', 0, mPause.body.data.previewBasis)
  const mResume = await basis(milestonePath, 'resume', 1)
  const mResumed = await act(milestonePath, 'resume', 1, mResume.body.data.previewBasis)
  const second = (await send('POST', goalPath + '/milestones', { name: '评审', expectedDate: '2026-12-01' }, mcp)).body.data
  const secondPath = '/milestones/' + second.milestoneId
  const ownDelay = (await send('PATCH', secondPath, { baseVersion: 0, expectedDate: '2026-12-08' }, mcp)).body.data.pendingChange
  const mCancel = await basis(secondPath, 'cancel', 0)
  const mCancelled = await act(secondPath, 'cancel', 0, mCancel.body.data.previewBasis)
  const ownInvalid = await read('/pending-changes/' + ownDelay.pendingChangeId)
  const milestoneIrrecoverable = state(await basis(secondPath, 'resume', 1))
  const delay = (await send('PATCH', milestonePath, { baseVersion: 2, expectedDate: '2026-12-08' }, mcp)).body.data.pendingChange
  const countBefore = (await read('/app-shell')).pendingGoalChangeCount
  const version = (await read(goalPath)).goal.version
  const stale = await basis(goalPath, 'cancel', version)
  await send('PATCH', goalPath, { baseVersion: version, description: '说明更新' })
  const outdated = await act(goalPath, 'cancel', version, stale.body.data.previewBasis)
  const cancel = await basis(goalPath, 'cancel', version + 1)
  const cancelled = await act(goalPath, 'cancel', version + 1, cancel.body.data.previewBasis)
  const invalid = await read('/pending-changes/' + delay.pendingChangeId)
  const archive = await send('POST', goalPath + '/archive', { baseVersion: version + 2 })
  const archivedCounts = [(await read('/goals?status=ALL')).total, (await read('/goals?status=ALL&includeArchived=true')).total]
  const unarchive = await send('POST', goalPath + '/unarchive', { baseVersion: version + 3 })
  const revision = db.prepare(`SELECT o.channel, f.field_name AS field, f.new_value AS value
    FROM field_revision f JOIN operation_record o ON o.id = f.operation_id
    WHERE o.operation_type IN ('PAUSE_GOAL','RESUME_GOAL','CANCEL_GOAL','PAUSE_MILESTONE','RESUME_MILESTONE','CANCEL_MILESTONE','ARCHIVE_GOAL','UNARCHIVE_GOAL') ORDER BY o.id`).all()
  db.close()
  const actual = {
    D6: { responses: [paused, blocked, resumed, applied].map(state), pendingBlocked, blockedPhase, switchedPhase },
    D8: { responses: [mPaused, mResumed, mCancelled, outdated, cancelled, archive, unarchive].map(state),
      milestoneInvalidation: [mCancel.body.data.pendingChangesToInvalidate.map((ref: { name: string }) => ref.name), ownInvalid.status, ownInvalid.invalidReason],
      goalInvalidation: [cancel.body.data.pendingChangesToInvalidate.map((ref: { name: string }) => ref.name), invalid.status, invalid.invalidReason],
      pendingCounts: [countBefore, (await read('/app-shell')).pendingGoalChangeCount],
      archivedCounts, archived: Boolean(archive.body.data.archivedAt), unarchived: unarchive.body.data.archivedAt,
      irrecoverable: [state(await basis(goalPath, 'resume', version + 4)), milestoneIrrecoverable],
    },
    revisions: revision.map(row => [row.channel, row.field, row.field === 'archivedAt' && row.value != null ? 'timestamp' : row.value]),
  }
  await expect(JSON.stringify(actual, null, 2)).toMatchSnapshot('goal-lifecycle-http.json')
})

test('全部生命周期入口校验 Web 与 MCP 渠道并从提议确认六种操作', async ({ page, service }) => {
  const { send, mcp, web } = await session(page, service)
  const created = await send('POST', '/goals', { name: '渠道目标' }, mcp)
  const goalPath = '/goals/' + created.body.data.goal.goal.goalId
  const milestone = (await send('POST', goalPath + '/milestones', { name: '渠道里程碑', expectedDate: '2026-12-01' }, mcp)).body.data
  const other = (await send('POST', goalPath + '/milestones', { name: '关联里程碑', expectedDate: '2026-12-01' }, mcp)).body.data
  const milestonePath = '/milestones/' + milestone.milestoneId
  const otherPath = '/milestones/' + other.milestoneId
  const previewBasis = 'pv1:' + '0'.repeat(64)
  const invalidToken = { Authorization: 'Bearer invalid' }
  const missingCsrf = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin' }
  const summary = (response: Awaited<ReturnType<typeof send>>) => state(response).slice(0, 2)
  const results = []
  const pending = '/pending-changes/'
  const read = async (path: string) => (await send('GET', path)).body.data
  const delay = async (path: string, baseVersion: number) =>
    (await send('PATCH', path, { baseVersion, expectedDate: '2026-12-08' }, mcp)).body.data.pendingChange
  const invalidArchive = [state(await send('POST', goalPath + '/archive', { baseVersion: 0 })),
    state(await send('POST', goalPath + '/unarchive', { baseVersion: 0 }))]

  for (const [target, targetName] of [[milestonePath, 'milestone'], [goalPath, 'goal']]) {
    for (const [version, action] of ['pause', 'resume', 'cancel'].entries()) {
      const path = target + '/' + action
      const data = { baseVersion: version }
      const preview = await send('POST', path + '/preview', data, web, '')
      const previewChecks = await Promise.all([
        send('POST', path + '/preview', data, invalidToken),
        send('POST', path + '/preview', data, missingCsrf),
        send('POST', path + '/preview', data, mcp),
        send('POST', path + '/preview', data, {}),
        send('POST', path + '/preview', { ...data, previewBasis }, web),
      ])
      const majorChecks = await Promise.all([
        send('POST', path, data, invalidToken),
        send('POST', path, data, missingCsrf),
        send('POST', path, { ...data, previewBasis }, web, ''),
        send('POST', path, data),
        send('POST', path, { ...data, previewBasis }, mcp),
        send('POST', path, { ...data, previewBasis: null }, mcp),
        send('POST', path, { ...data, previewBasis, aiNote: '非法字段' }),
        send('POST', path, { ...data, previewBasis, aiNote: null }),
        send('POST', path, { ...data, previewBasis, supersedesPendingChangeId: milestone.milestoneId }),
        send('POST', path, { ...data, previewBasis, supersedesPendingChangeId: null }),
      ])
      const replacement = action === 'cancel' && targetName === 'milestone' ? await delay(milestonePath, version) : null
      const affected = action === 'cancel' && targetName === 'goal' ? await delay(otherPath, 1) : null
      const params = { ...data, aiNote: '审阅生命周期变更', supersedesPendingChangeId: replacement?.pendingChangeId }
      const key = 'propose-' + targetName + '-' + action
      const proposed = await send('POST', path, params, mcp, key)
      if (proposed.status !== 202) throw new Error(JSON.stringify({ action: path, proposed, results }))
      const change = proposed.body.data.pendingChange
      const previewField = targetName + action.charAt(0).toUpperCase() + action.slice(1)
      let currentReferenceName: string | null = null
      if (action === 'pause' && targetName === 'goal') {
        await send('PATCH', otherPath + '/info', { baseVersion: 0, name: '关联里程碑已改名' })
        const readProposal = await read(pending + change.pendingChangeId)
        currentReferenceName = readProposal.goalPause.openMilestones[0].name
      }
      const reviewed = await send('POST', pending + change.pendingChangeId + '/confirm')
      const replay = await send('POST', path, params, mcp, key)
      results.push({ path: targetName + '/' + action,
        preview: [preview.status, preview.body.data.fromStatus, preview.body.data.toStatus],
        previewChecks: previewChecks.map(summary), majorChecks: majorChecks.map(summary),
        proposal: [...state(proposed), change.changeType, change.aiNote,
          Boolean(change[previewField]?.previewBasis), change[previewField]?.pendingChangesToInvalidate.map((ref: { name: string }) => ref.name)],
        reviewed: state(reviewed), replay: state(replay), currentReferenceName,
        superseded: replacement ? (await read(pending + replacement.pendingChangeId)).status : null,
        invalidated: affected ? (await read(pending + affected.pendingChangeId)).status : null,
      })
    }
  }
  const archives = []
  for (const [index, action] of ['archive', 'unarchive'].entries()) {
    const path = goalPath + '/' + action
    const data = { baseVersion: index + 3 }
    const checks = await Promise.all([
      send('POST', path, data, invalidToken), send('POST', path, data, missingCsrf),
      send('POST', path, data, mcp), send('POST', path, data, {}), send('POST', path, { baseVersion: 0 }, web, ''),
      send('POST', path, { ...data, previewBasis }, web),
    ])
    const response = await send('POST', path, data, web, '')
    archives.push([checks.map(summary), state(response)])
  }
  const completeFixture = (await send('POST', '/goals', { name: '已完成的目标' }, mcp)).body.data.goal.goal
  const db = new DatabaseSync((await service.readWorkspace()).database.path)
  try {
    // 目标完成入口属于任务 13，此处准备已有已完成状态来验证 06 的归档入口。
    db.prepare("UPDATE goal SET status = 'COMPLETED' WHERE id = ?").run(completeFixture.goalId)
  } finally {
    db.close()
  }
  const completedPath = '/goals/' + completeFixture.goalId
  const completedArchived = await send('POST', completedPath + '/archive', { baseVersion: 0 })
  const completedUnarchived = await send('POST', completedPath + '/unarchive', { baseVersion: 1 })
  const readBack = await read(goalPath)
  const counts = await read('/app-shell')
  await expect(JSON.stringify({ invalidArchive, results, archives,
    completed: [state(completedArchived), Boolean(completedArchived.body.data?.archivedAt),
      state(completedUnarchived), completedUnarchived.body.data?.archivedAt],
    goal: readBack.goal.status, milestones: readBack.milestones.map((row: { status: string }) => row.status),
    pendingGoals: counts.pendingGoalChangeCount }, null, 2)).toMatchSnapshot('goal-lifecycle-channel.json')
})

test('预览按完整排程路径计算差值，仅绑定间接对象的业务依据', async ({ page, service }) => {
  const { send, mcp } = await session(page, service)
  const create = async (path: string, input: object) => {
    const response = await send('POST', path, input, mcp)
    if (response.status !== 201) throw new Error(JSON.stringify(response))
    return response.body.data
  }
  const main = await create('/goals', {
    name: '主要目标',
    phases: [{ clientRef: 'phase', name: '进行阶段', exitConditions: [{ content: '里程碑验证', referencedMilestoneRef: 'milestone' }] }],
    milestones: [{ clientRef: 'milestone', phaseRef: 'phase', name: '成果里程碑' }],
  })
  const goalId = main.goal.goal.goalId
  const alternateId = (await create('/goals', { name: '备选目标' })).goal.goal.goalId
  const refs = new Map(main.idMappings.map((row: { clientRef: string; id: string }) => [row.clientRef, row.id]))
  const phaseId = refs.get('phase')
  const milestoneId = refs.get('milestone')
  const goalPath = '/goals/' + goalId
  const milestonePath = '/milestones/' + milestoneId
  const phaseSwitch = (await send('POST', goalPath + '/phase-switches',
    { baseVersion: 0, startPhaseIds: [phaseId], completePhaseIds: [] }, mcp)).body.data
  await send('POST', '/pending-changes/' + phaseSwitch.pendingChangeId + '/confirm')
  const blocked = (await create('/tasks', { name: '受影响的父任务', attributions: [{ goalId, milestoneId }] })).taskId
  const child = (await create('/tasks', { name: '继承归属的子任务', parentTaskId: blocked })).taskId
  const shared = (await create('/tasks', { name: '共享任务甲', attributions: [{ goalId, milestoneId }, { goalId: alternateId }] })).taskId
  const read = async (path: string) => (await send('GET', path)).body.data
  const body = (version: number) => ({ baseVersion: version })
  const preview = async (path: string, action: string, version: number) => {
    const response = await send('POST', path + '/' + action + '/preview', body(version))
    if (response.status !== 200) throw new Error(JSON.stringify(response))
    return response.body.data
  }
  const apply = (path: string, action: string, version: number, previewBasis: string) =>
    send('POST', path + '/' + action, { ...body(version), previewBasis })
  const summarize = (data: { tasksLosingSchedulability: { name: string }[]; tasksRegainingSchedulability: { name: string }[];
    exitConditionsReferencing?: { name: string }[]; sharedTasksStillSchedulableCount?: number;
    sharedTasksStillSchedulable?: { name: string }[] }) => [
    data.tasksLosingSchedulability.map(row => row.name), data.tasksRegainingSchedulability.map(row => row.name),
    data.exitConditionsReferencing?.map(row => row.name) ?? null, data.sharedTasksStillSchedulableCount ?? null,
    data.sharedTasksStillSchedulable?.map(row => row.name) ?? null,
  ]
  const schedulability = async () => Promise.all([blocked, child, shared].map(async id => (await read('/tasks/' + id)).schedulability.result))

  const goalVersion = (await read(goalPath)).goal.version
  const goalPreview = await preview(goalPath, 'pause', goalVersion)
  const milestonePreview = await preview(milestonePath, 'pause', 0)
  const a = await schedulability()
  const unrelated = await send('PATCH', '/tasks/' + blocked + '/details', { ...body(0), estimatedMinutes: 25 })
  const paused = await apply(milestonePath, 'pause', 0, milestonePreview.previewBasis)
  const b = await schedulability()
  const resumePreview = await preview(milestonePath, 'resume', 1)
  await send('POST', '/tasks/' + child + '/pause', body(0))
  const staleFacts = await apply(milestonePath, 'resume', 1, resumePreview.previewBasis)
  const fresh = await preview(milestonePath, 'resume', 1)
  const resumed = await apply(milestonePath, 'resume', 1, fresh.previewBasis)
  const c = await schedulability()
  await expect(JSON.stringify({ goal: summarize(goalPreview), milestone: summarize(milestonePreview),
    resume: [summarize(resumePreview), summarize(fresh)], responses: [unrelated, paused, staleFacts, resumed].map(state),
    schedulability: [a, b, c] }, null, 2)).toMatchSnapshot('goal-lifecycle-paths.json')
})

test('取消预览按提议标识和实际只读对象核对影响范围', async ({ page, service }) => {
  const { send, mcp } = await session(page, service)
  const created = (await send('POST', '/goals', {
    name: '接口交付',
    phases: [{ clientRef: 'delivery', name: '交付阶段' }],
    milestones: [
      { clientRef: 'release', name: '发布接口', expectedDate: '2026-12-01', conditions: [{ content: '通过回归测试' }] },
      { clientRef: 'review', name: '完成评审' },
    ],
  }, mcp)).body.data.goal
  const goalPath = '/goals/' + created.goal.goalId
  const release = created.milestones.find((row: { name: string }) => row.name === '发布接口')
  const review = created.milestones.find((row: { name: string }) => row.name === '完成评审')
  const releasesPath = '/milestones/' + release.milestoneId
  const reviewsPath = '/milestones/' + review.milestoneId
  const readProposal = async (id: string) => (await send('GET', '/pending-changes/' + id)).body.data
  const baseVersion = created.goal.version
  const preview = (path: string, headers?: Record<string, string>) =>
    send('POST', path + '/cancel/preview', { baseVersion }, headers, '')
  const execute = (previewBasis: string) => send('POST', goalPath + '/cancel', { baseVersion, previewBasis })
  const delay = (await send('PATCH', releasesPath,
    { baseVersion: release.version, expectedDate: '2026-12-08' }, mcp)).body.data.pendingChange
  const pause = (await send('POST', reviewsPath + '/pause', { baseVersion: review.version }, mcp)).body.data.pendingChange
  const initial = await preview(goalPath)
  const forbidden = await preview(goalPath, mcp)
  await send('PUT', '/outcome-conditions/' + release.conditions[0].conditionId + '/evidence',
    { baseVersion: 0, content: '已通过回归测试' })
  const outdated = await execute(initial.body.data.previewBasis)
  const fresh = await preview(goalPath)
  const milestone = await preview(releasesPath)

  const identities = new Map([[delay.pendingChangeId, '延期提议'], [pause.pendingChangeId, '暂停提议']])
  const targets = new Map([[release.milestoneId, '发布里程碑'], [review.milestoneId, '评审里程碑']])
  const detail = (response: Awaited<ReturnType<typeof preview>>) =>
    response.body.data?.pendingChangeInvalidations?.map((row: {
      pendingChangeId: string; changeType: string; target: { type: string; name: string; id: string }
    }) => [identities.get(row.pendingChangeId) ?? '未知变更', row.changeType, row.target.type, row.target.name,
      targets.get(row.target.id) ?? '未知对象'])
  const cancelled = fresh.body.data && await execute(fresh.body.data.previewBasis)
  const results = await Promise.all([readProposal(delay.pendingChangeId), readProposal(pause.pendingChangeId)])
  expect(JSON.stringify({
    goalDetails: detail(fresh),
    milestoneDetails: detail(milestone),
    readOnly: fresh.body.data?.readOnlyObjects?.map((ref: { type: string; name: string }) => [ref.type, ref.name]),
    responses: [forbidden, outdated, fresh, milestone].map(state).concat(cancelled ? [state(cancelled)] : []),
    results: results.map(change => [change.status, change.invalidReason]),
  }, null, 2)).toMatchSnapshot('goal-lifecycle-impact.json')
})

test('升级前的目标取消提议按原事实重新校验和确认', async ({ page, service }) => {
  const { send, mcp } = await session(page, service)
  const db = new DatabaseSync((await service.readWorkspace()).database.path)

  async function createProposal(name: string, fromLegacy: boolean) {
    const { goal, phases, milestones } = (await send('POST', '/goals', {
      name,
      phases: [{ clientRef: 'docs', name: '完善文档', exitConditions: [{ content: '发布接口文档' }] }],
      milestones: [{ clientRef: 'release', name: '发布接口' }],
    }, mcp)).body.data.goal
    const goalPath = '/goals/' + goal.goalId
    const evidencePath = '/outcome-conditions/' + phases[0].exitConditions[0].conditionId + '/evidence'
    const propose = () => send('POST', goalPath + '/cancel', { baseVersion: goal.version }, mcp)
    const proposal = (await propose()).body.data.pendingChange
    const changePath = '/pending-changes/' + proposal.pendingChangeId
    // 2686fe04 的 GoalBasis 序列化材料。标识以十进制整数写入，以保留 Snowflake 标识的精度。
    const material = `["cancelGoal",null,[{"type":"GOAL","id":${goal.goalId},"version":${goal.version}},`
      + `{"from":"ACTIVE","to":"CANCELLED","activePhases":[],"openMilestones":[{"id":${milestones[0].milestoneId},`
      + '"status":"NOT_ACHIEVED"}],"tasks":[],"pending":[]}]]'
    const basis = 'pv1:' + createHash('sha256').update(material).digest('hex')
    if (fromLegacy) {
      db.prepare(`UPDATE pending_change SET preview = json_set(json_remove(preview, '$.goalCancel.readOnlyObjects',
        '$.goalCancel.sharedTasksStillSchedulable', '$.goalCancel.pendingChangeInvalidations'), '$.goalCancel.previewBasis', ?)
        WHERE id = ?`).run(basis, proposal.pendingChangeId)
    }
    return { goal, goalPath, evidencePath, milestonePath: '/milestones/' + milestones[0].milestoneId,
      changePath, propose }
  }

  try {
    const unchanged = await createProposal('原有事实一致', true)
    const original = await send('GET', unchanged.changePath, undefined, mcp)
    const stillPending = await send('POST', unchanged.changePath + '/revalidate')
    const applied = await send('POST', unchanged.changePath + '/confirm')
    const cancelled = await send('GET', unchanged.goalPath)

    const changed = await createProposal('里程碑状态有变动', true)
    const pausePreview = await send('POST', changed.milestonePath + '/pause/preview', { baseVersion: 0 })
    const pause = await send('POST', changed.milestonePath + '/pause',
      { baseVersion: 0, previewBasis: pausePreview.body.data.previewBasis })
    const invalidated = await send('POST', changed.changePath + '/revalidate')
    const active = await send('GET', changed.goalPath)
    const replacement = await changed.propose()

    const current = await createProposal('新版依据绑定证明', false)
    const proof = await send('PUT', current.evidencePath, { baseVersion: 0, content: '文档已发布' })
    const stale = await send('POST', current.changePath + '/confirm')
    const kept = await send('GET', current.goalPath)

    expect(JSON.stringify({
      unchanged: {
        original: state(original),
        readOnly: original.body.data?.goalCancel.readOnlyObjects ?? null,
        reviewed: [stillPending, applied, cancelled].map(state),
      },
      changed: {
        milestone: state(pause),
        reviewed: [invalidated, active, replacement].map(state),
        unchangedGoalVersion: active.body.data.goal.version === changed.goal.version,
      },
      freshMcp: { proof: proof.status, reviewed: [stale, kept].map(state) },
    }, null, 2)).toMatchSnapshot('goal-lifecycle-legacy-impact.json')
  } finally {
    db.close()
  }
})
