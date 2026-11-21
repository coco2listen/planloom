import { DatabaseSync } from 'node:sqlite'
import { expect } from '@playwright/test'
import { test } from './isolated-server'

test('打包服务预览并执行目标和里程碑状态转换', async ({ page, service }) => {
  await page.goto(service.url + '/setup')
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai')
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByRole('button', { name: '确认创建' }).click()
  await page.waitForURL(/\/day\/2026-11-19$/)
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')!
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) }
  let sequence = 0
  const send = async (method: string, path: string, data?: object, headers: Record<string, string> = web, key = String(++sequence)) => {
    const response = await page.request.fetch(service.url + '/api' + path, { method, headers: { ...headers, 'Idempotency-Key': key }, data })
    return { status: response.status(), body: await response.json() }
  }
  const read = async (path: string) => (await send('GET', path)).body.data
  const state = (response: Awaited<ReturnType<typeof send>>) => [
    response.status, response.body.code,
    response.body.data?.pendingChange?.status ?? response.body.data?.goal?.status ?? response.body.data?.milestone?.status ?? response.body.data?.status ?? null,
  ]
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
      irrecoverable: [state(await basis(goalPath, 'resume', version + 4)), state(await basis(secondPath, 'resume', 1))],
    },
    revisions: revision.map(row => [row.channel, row.field, row.field === 'archivedAt' && row.value !== 'null' ? 'timestamp' : row.value]),
  }
  await expect(JSON.stringify(actual, null, 2)).toMatchSnapshot('goal-lifecycle-http.json')
})
