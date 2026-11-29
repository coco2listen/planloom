import { readFile } from 'node:fs/promises'
import { expect } from '@playwright/test'
import { goalTestSession } from './goal-detail-fixture'
import { test, templateFromLegacy } from './isolated-server'
import { variantEvidence } from './visual-evidence'

type Entry = import('../src/features/audit/types/history').HistoryEntry
type HistoryPage = import('../src/features/audit/types/history').HistoryPage

function read(entry: Entry) {
  return {
    operation: entry.operationType,
    channel: entry.channel,
    subject: [entry.subject.type, entry.subject.name],
    fields: entry.changes.map(change => [change.field, change.oldValue?.type ?? null, change.newValue?.type ?? null]),
  }
}

async function configureTomorrow(data: Awaited<ReturnType<typeof goalTestSession>>['data'], activityTagId: string) {
  const slot = { start: '04:00', end: '04:00', fixedOccupied: false, activityTagId }
  const template = { baseCurrentVersionId: null, basePendingVersionId: null, basePendingVersion: null,
    effectiveFromDate: '2026-11-20', slots: Array.from({ length: 7 }, (_, index) => ({ ...slot, weekday: index + 1 })) }
  return data('PUT', '/schedule/template', { ...templateFromLegacy(template.slots) })
  }

test('对象历史按索引游标分页并按发生时的父任务关系归属', async ({ page, service }) => {
  const { request, data, createTask, mcp } = await goalTestSession(page, service)
  const original = await createTask({ name: '原父任务' })
  const destination = await createTask({ name: '新父任务' })
  const task = await createTask({ name: '学习任务', parentTaskId: original })
  const taskPath = '/tasks/' + task
  await data('PATCH', taskPath, { baseVersion: 0, parentTaskId: destination, description: '移动时的说明' }, mcp)
  for (let i = 1; i <= 201; i++) {
    await data('PATCH', taskPath, { baseVersion: i, description: '版本 ' + i }, mcp)
  }
  const complete = await data('POST', taskPath + '/complete/preview', { baseVersion: 202 })
  await data('POST', taskPath + '/complete', { baseVersion: 202, previewBasis: complete.previewBasis })
  const path = '/history/TASK/' + task
  const first: HistoryPage = await data('GET', path)
  const second: HistoryPage = await data('GET', path + '?limit=200&before=' + first.nextCursor)
  const equivalent: HistoryPage = await data('GET', path, undefined, mcp)
  const originalRows: HistoryPage = await data('GET', '/history/TASK/' + original)
  const destinationRows: HistoryPage = await data('GET', '/history/TASK/' + destination)
  const detail = await data('GET', taskPath)
  const observed = {
    first: [first.items.length, first.total, Boolean(first.nextCursor)],
    second: [second.items.length, second.total, second.nextCursor],
    upper: (await data('GET', path + '?limit=200')).items.length,
    unique: new Set([...first.items, ...second.items].map(item => item.operationId)).size,
    detailMatches: JSON.stringify(detail.recentHistory) === JSON.stringify(first.items.slice(0, 2)),
    sameFacts: JSON.stringify(first) === JSON.stringify(equivalent),
    newest: first.items.slice(0, 2).map(read),
    moves: [originalRows.items.map(read), destinationRows.items.map(read)],
    invalid: await Promise.all([
      '/history/UNKNOWN/' + task, '/history/TASK/current', '/history/TASK/not-a-number',
      '/history/TASK/9999999999999999999', '/history/SCHEDULE_SETTING/1', path + '?limit=201',
      path + '?before=opaque-invalid', '/history/TASK/' + original + '?before=' + first.nextCursor,
    ].map(async bad => {
      const result = await request('GET', bad)
      return [result.status, result.body.code]
    })),
    missing: (await request('GET', '/history/GOAL/2')).status,
    noToken: (await request('GET', path, undefined, { Authorization: 'Bearer invalid' })).status,
    singleton: await Promise.all(['SCHEDULE_SETTING', 'REPETITION_SETTING'].map(async type =>
      (await request('GET', '/history/' + type + '/current')).status)),
  }
  expect(JSON.stringify(observed, null, 2) + '\n').toMatchSnapshot('entity-history-pagination.json')
})

test('历史值反映真实字段类型及同操作的多字段变化', async ({ page, service }) => {
  const { data, createTask, createGoal, mcp } = await goalTestSession(page, service)
  const goal = (await createGoal({
    name: '学习项目', deadlineDate: '2026-12-10', description: '整理学习材料',
    currentLevel: '掌握基础', expectedOutcome: '形成独立报告', resourceLimits: '每周四小时',
    phases: [{ clientRef: 'study', name: '阶段 A', exitConditions: [{ content: '审核报告', referencedMilestoneRef: 'results' }] },
      { clientRef: 'practice', name: '阶段 B', predecessorRefs: ['study'] }],
    milestones: [{ clientRef: 'results', phaseRef: 'study', name: '提交报告', expectedDate: '2026-12-05',
      conditions: [{ content: '结论有依据' }] }],
  })).goal
  const goalId = goal.goal.goalId as string
  const phaseId = goal.phases[0].phaseId as string
  const tagId = (await data('GET', '/activity-tags')).items.find((item: { builtinCode: string }) => item.builtinCode === 'STUDY').activityTagId
  const predecessor = await createTask({ name: '先行任务' })
  const task = await createTask({
    name: '学习概念', dueDate: '2026-11-30', priority: 'HIGH', estimatedMinutes: 45,
    completionCriteria: '完成题集', needsReview: true, activityTagId: tagId,
    executionScope: '题集第一章', materials: '学习笔记', steps: '通读后自测',
    dependencies: [{ dependsOnTaskId: predecessor, unmetReason: '需要先读资料' }],
    attributions: [{ goalId, phaseId }],
  })
  const child = await createTask({ name: '习题复查', parentTaskId: task })
  const prerequisites = await data('POST', '/decisions', { question: '如何复习', status: 'CONFIRMED', conclusion: '先完成题集' }, mcp)
  const decision = await data('POST', '/decisions', { question: '什么时候考试', status: 'CONFIRMED', conclusion: '十二月中旬',
    dependsOnDecisionIds: [prerequisites.decisionId],
    links: [{ targetType: 'TASK', targetId: task }] }, mcp)
  const rule = await data('POST', '/rules', { body: '先完成规定任务', goalIds: [goalId], dateFrom: null, dateTo: null }, mcp)
  const applied = await data('POST', '/pending-changes/' + rule.pendingChange.pendingChangeId + '/confirm')
  const milestone = goal.milestones[0]
  const evidencePath = '/outcome-conditions/' + milestone.conditions[0].conditionId + '/evidence'
  await data('PUT', evidencePath, { baseVersion: 0, content: '复核了支持结论的资料' })
  await data('POST', evidencePath + '/withdraw', { baseVersion: 1 })
  await data('PATCH', '/milestones/' + milestone.milestoneId, { baseVersion: 0, conditions: [{ content: '结论有复现实证' }] }, mcp)
  const archived = await createTask({ name: '复习后归档的任务', needsReview: true })
  const archivedPath = '/tasks/' + archived
  const preview = await data('POST', archivedPath + '/complete/preview', { baseVersion: 0 })
  const { reviewSequenceId } = await data('POST', archivedPath + '/complete', { baseVersion: 0, previewBasis: preview.previewBasis })
  await data('POST', archivedPath + '/archive', { baseVersion: 1 })
  const activityTag = await data('POST', '/activity-tags', { name: '日常步行', category: 'LIFE', colorKey: 'exercise', includeInPlan: true })
  await data('POST', '/activity-tags/' + activityTag.activityTagId + '/disable', { baseVersion: 0 })
  await data('PATCH', '/schedule/settings', { baseVersion: 0, focusMinutes: 40, restMinutes: 5, researchAdviceEnabled: true })
  await data('PATCH', '/repetition/settings', { baseVersion: 0, round1Days: 2, round2Days: 4, round3Days: 8, round4Days: 15, round5Days: 31 })
  await configureTomorrow(data, tagId)
  const exception = await data('POST', '/schedule/exceptions', {
    businessDate: '2026-11-20', slots: [{ start: null, end: null, activityTagId: tagId,
      fixedOccupied: false }],
  })
  const all = await Promise.all([
    data('GET', '/history/GOAL/' + goalId), data('GET', '/history/TASK/' + task),
    data('GET', '/history/DECISION/' + decision.decisionId), data('GET', '/history/RULE/' + applied.target.id),
    data('GET', '/history/SCHEDULE_SETTING/current'), data('GET', '/history/REPETITION_SETTING/current'),
    data('GET', '/history/SCHEDULE_EXCEPTION/' + exception.exceptionId),
    data('GET', '/history/TASK/' + archived),
    data('GET', '/history/TASK/' + child),
    data('GET', '/history/REVIEW_SEQUENCE/' + reviewSequenceId),
    data('GET', '/history/ACTIVITY_TAG/' + activityTag.activityTagId),
  ]) as HistoryPage[]
  const goalDetail = await data('GET', '/goals/' + goalId)
  const normalize = (value: unknown) => JSON.stringify(value, (key, matched) =>
    key === 'id' && typeof matched === 'string' && /^\d+$/.test(matched) ? '<id>' : matched)
  const observed = {
    sameGoalStream: JSON.stringify(goalDetail.recentHistory) === JSON.stringify(all[0].items.slice(0, 2)),
    independentSources: all.map(({ items, total }) => ({
      total, entries: items.map(entry => ({
        operation: entry.operationType, channel: entry.channel, applied: entry.viaPendingChange?.proposedChannel ?? null,
        status: entry.proposal?.status ?? null,
        changes: entry.changes.map(change => [change.subject.type, change.field, change.oldValue, change.newValue]),
      })),
    })),
  }
  expect(JSON.stringify(JSON.parse(normalize(observed)), null, 2) + '\n').toMatchSnapshot('entity-history-values.json')
})

test('任务、目标和规则用真实历史浮层读来源并继续加载', async ({ page, service }, info) => {
  const { data, createGoal, createTask, mcp } = await goalTestSession(page, service)
  const goalId = (await createGoal({ name: 'Java 后端', deadlineDate: '2027-02-28' })).goal.goal.goalId
  await data('PATCH', '/goals/' + goalId, { baseVersion: 0, deadlineDate: '2027-03-31' })
  const task = await createTask({ name: '刷 MySQL 面试题', estimatedMinutes: 300 })
  for (let i = 0; i < 50; i++) {
    await data('PATCH', '/tasks/' + task, { baseVersion: i, estimatedMinutes: 301 + i }, mcp)
  }
  const rule = await data('POST', '/rules', { body: '数据库专项在本周不安排新任务，只复习已完成内容。', goalIds: [goalId],
    dateFrom: '2026-11-19', dateTo: '2026-11-22' }, mcp)
  const ruleId = rule.rule?.ruleId ?? (await data('POST', '/pending-changes/' + rule.pendingChange.pendingChangeId + '/confirm')).target.id
  await data('PATCH', '/rules/' + ruleId, { baseVersion: 0, body: '数据库专项本周只安排复习。' })
  const scenarios = [
    { route: '/goals/' + goalId, trigger: '变更历史', board: null, label: '更新目标' },
    { route: '/tasks/' + task, trigger: '变更历史', board: null, label: '更新任务' },
    { route: '/rules', trigger: '变更历史', board: 'rules_变体_变更历史', label: '修改正文' },
  ];
  const overflow: { route: string; width: number; value: number[] }[] = []
  const formal: { board: string; width: number; withinTolerance: boolean }[] = []
  const observed = []
  for (const scenario of scenarios) {
    await page.goto(service.url + scenario.route)
    if (scenario.route.startsWith('/tasks/')) await page.getByLabel('更多任务信息', { exact: true }).click()
    await page.getByRole('button', { name: scenario.trigger, exact: true }).click()
    const dialog = page.getByRole('dialog', { name: '变更历史' })
    await dialog.getByText(new RegExp('^' + scenario.label)).first().waitFor()
    const history = dialog.locator('.entity-history-list > li')
    const route = scenario.route.split('/')[1]
    const latest = await history.first().locator('.entity-history-source').textContent()
    const count = await history.count()
    for (const size of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
      await page.setViewportSize(size)
      await page.evaluate(() => document.fonts.ready.then(() => undefined))
      overflow.push({ route, width: size.width, value: await dialog.evaluate(node => [
        document.documentElement.scrollWidth - document.documentElement.clientWidth, node.scrollWidth - node.clientWidth,
      ]) })
      if (scenario.board) {
        const folder = size.width === 1440 ? 'formal' : 'narrow-formal'
        const path = new URL('../../.scratch/planloom-figma-ia/assets/review/' + folder + '/' + scenario.board + '.png', import.meta.url)
        const evidence = await variantEvidence(info, route + '-' + size.width, await page.screenshot({ animations: 'disabled' }),
          await readFile(path), { top: 56 })
        formal.push({ board: scenario.board, width: size.width, withinTolerance: evidence.differingPixels <= 7_000 })
      }
    }
    if (route === 'tasks') {
      const gate = Promise.withResolvers<void>()
      await page.route('**/api/history/TASK/*?before=*', async delayed => {
        const result = await delayed.fetch({ headers: { 'Sec-Fetch-Site': 'same-origin' }, maxRetries: 0 })
        await gate.promise
        await delayed.fulfill({ response: result })
      }, { times: 1 })
      const more = dialog.getByRole('button', { name: '加载更多', exact: true })
      await more.focus()
      await page.keyboard.press('Enter')
      const loading = dialog.getByRole('button', { name: '正在加载…', exact: true })
      await loading.waitFor()
      const inProgress = await loading.evaluate(node => ({ focusStayed: node === document.activeElement,
        disabled: node.getAttribute('aria-disabled'), items: node.closest('[role="dialog"]')?.querySelectorAll('.entity-history-list > li').length }))
      gate.resolve()
      await history.getByText(/创建任务/).waitFor()
      const finalPage = await history.nth(count).evaluate(node => ({ focused: node === document.activeElement,
        text: node.querySelector('p')?.textContent }))
      expect(JSON.stringify({ inProgress, finalPage }, null, 2) + '\n').toMatchSnapshot('entity-history-pagination-focus.json')
    }
    observed.push({ route, latest, count, last: await history.last().locator('p').first().textContent(), viewed: await history.count() })
    await dialog.getByRole('button', { name: '关闭', exact: true }).click()
  }
  expect(JSON.stringify({ observed, overflow }, null, 2) + '\n').toMatchSnapshot('entity-history-browser.json')
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    expect(JSON.stringify(formal, null, 2) + '\n').toMatchSnapshot('entity-history-formal.json')
  }
})

test('计划配置、执行专用历史和重启不生成对象历史条目', async ({ page, service }) => {
  const { data, createTask } = await goalTestSession(page, service)
  const date = '2026-11-19'
  const taskId = await createTask({ name: '补录到原任务' })
  const tagId = (await data('GET', '/activity-tags')).items.find((tag: { builtinCode: string }) => tag.builtinCode === 'STUDY').activityTagId
  const paths = ['/history/TASK/' + taskId, '/history/ACTIVITY_TAG/' + tagId,
    '/history/SCHEDULE_SETTING/current', '/history/REPETITION_SETTING/current']
  async function history() {
    return await Promise.all(paths.map(path => data('GET', path)))
  }
  const before = await history()
  const templateSaved = await configureTomorrow(data, tagId)
  const { version } = await data('GET', '/settings/business-day')
  const businessDaySaved = await data('PUT', '/settings/business-day', { boundaryTime: '05:00', zoneId: 'Asia/Shanghai', baseVersion: version })
  const name = '补录任务用时'
  const activity = await data('POST', '/days/' + date + '/unplanned-activities', {
    name, activityTagId: tagId, taskId, timeRange: { start: { local: date + 'T10:00' }, end: { local: date + 'T10:10' } },
  })
  const voided = await data('POST', '/unplanned-activities/' + activity.unplannedActivityId + '/void', {
    baseVersion: activity.version,
  })
  const restored = await data('POST', '/unplanned-activities/' + activity.unplannedActivityId + '/restore', {
    baseVersion: voided.version,
  })
  const after = await history()
  const execution = (await data('GET', '/tasks/' + taskId)).recentExecutionDays
  await service.restartInitialized()
  const reopened = await service.health()
  const reopenedHistories = await history()
  const observed = {
    normalWrites: { template: Boolean(templateSaved), boundary: Boolean(businessDaySaved.outcome),
      activity: [activity.version, voided.voided, restored.voided, execution[0]?.entries[0]?.title] },
    sameHistory: JSON.stringify(before) === JSON.stringify(after),
    reopened: reopened.status,
    sameHistoryAfterRestart: JSON.stringify(after) === JSON.stringify(reopenedHistories),
  }
  expect(JSON.stringify(observed, null, 2) + '\n').toMatchSnapshot('entity-history-exclusions.json')
})
