import { expect, type APIResponse, type Page, type Response } from '@playwright/test'
import { openDayExecution } from './day-plan-interactions';
import type { DayPlanItemVO, DayPlanVO, DraftVO } from '../src/features/dayplan/types/dayplan'
import type { Decision, DecisionList } from '../src/features/decision/types/decision'
import type { ExecutionSegmentVO } from '../src/features/execution/types/execution'
import type { GoalDetail } from '../src/features/goal/types/goal'
import type { PendingChange } from '../src/features/pendingchange/types/pending-change'
import type { RuleList } from '../src/features/rule/types/rule'
import type { ActivityTagListVO } from '../src/features/schedule/types/schedule'
import type { AppShellVO } from '../src/features/settings/types/settings'
import type { TaskCompletionResult, TaskDetail } from '../src/features/task/types/task'
import { prepareWorkspace, templateFromLegacy, test } from './isolated-server'

async function read<T>(response: APIResponse | Response): Promise<{ status: number; code: string; data: T }> {
  const body = await response.json()
  if (!response.ok()) throw new Error(response.url() + ' HTTP ' + response.status() + ' ' + JSON.stringify(body))
  return { status: response.status(), code: body.code, data: body.data }
}

function operation(page: Page, method: string, path: RegExp) {
  return page.waitForResponse(response => response.request().method() === method
    && path.test(new URL(response.url()).pathname))
}

test('同一打包服务联验 MCP 规划、Web 审核发布、计时完成及规则与决策', async ({ page, request, service }) => {
  const currentDay = '2026-11-19'
  const nextDay = '2026-11-20'
  const parentName = '实现订单查询接口'
  const childName = '编写订单服务单元测试'
  const goalName = '完成订单服务'
  const ruleText = '先核对订单访问权限，再执行查询。'
  const question = '如何交付第一版查询接口？'
  const conclusion = '先交付带权限检查的查询接口。'
  const phaseNote = '准备工作已明确，下一业务日开始接口阶段。'
  const before = await service.health()

  await prepareWorkspace(page, service.url, 'Asia/Shanghai', '04:00')
  const space = await service.readWorkspace()
  const cookie = (await page.context().cookies()).find(value => value.name === 'XSRF-TOKEN')
  if (!cookie) throw new Error('浏览器未取得 CSRF Cookie')

  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(cookie.value) }
  const webGet = async <T>(path: string) => (await read<T>(await page.request.get(service.url + '/api' + path, { headers: web }))).data
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const mcpWrite = async <T>(method: string, path: string, key: string, data: object) =>
    read<T>(await request.fetch(service.url + '/api' + path, {
      method, data, headers: { ...mcp, 'Idempotency-Key': key },
    }))

  const tags = await webGet<ActivityTagListVO>('/activity-tags')
  const activityTagId = tags.items.find(tag => tag.builtinCode === 'STUDY')!.activityTagId
  const template = {
    baseCurrentVersionId: null, basePendingVersionId: null, basePendingVersion: null,
    effectiveFromDate: nextDay,
    slots: Array.from({ length: 7 }, (_, index) => ({
      start: '04:00', end: '04:00', weekday: index + 1, fixedOccupied: false, activityTagId,
    })),
  }
  await read(await page.request.put(service.url + '/api/schedule/template', {
    headers: { ...web, 'Idempotency-Key': 'base-template' },
    data: templateFromLegacy(template.slots),
  }))

  const created = await mcpWrite<{ goal: GoalDetail; idMappings: { clientRef: string; id: string }[] }>(
    'POST', '/goals', 'create-goal', {
      name: goalName,
      phases: [{ clientRef: 'delivery', name: '接口交付' }],
      milestones: [{ clientRef: 'query', name: '查询接口可用', phaseRef: 'delivery' }],
      tasks: [
        { clientRef: 'parent', name: parentName, activityTagId, needsReview: true,
          completionCriteria: '查询经过访问权限校验', attribution: { phaseRef: 'delivery', milestoneRef: 'query' } },
        { clientRef: 'child', name: childName, parentRef: 'parent', activityTagId },
      ],
    })
  const ids = Object.fromEntries(created.data.idMappings.map(({ clientRef, id }) => [clientRef, id]))
  const goalId = created.data.goal.goal.goalId
  const proposal = await mcpWrite<PendingChange>('POST', '/goals/' + goalId + '/phase-switches', 'switch-phase', {
    baseVersion: created.data.goal.goal.version, startPhaseIds: [ids.delivery], completePhaseIds: [], aiNote: phaseNote,
  })
  const rule = await mcpWrite('POST', '/rules', 'effective-rule', {
    body: ruleText, goalIds: [goalId], dateFrom: nextDay, dateTo: nextDay,
  })
  const decision = await mcpWrite<Decision>('POST', '/decisions', 'planning-decision', {
    question, status: 'CONFIRMED', conclusion, links: [{ targetType: 'GOAL', targetId: goalId }],
  })
  const draftPath = '/days/' + nextDay + '/draft'
  await mcpWrite('PUT', draftPath, 'create-empty-draft', {
    draftId: null, baseDraftVersion: null, aiSummary: null, items: [], unscheduledTasks: [],
  })

  const nav = page.getByRole('navigation', { name: '主导航' })
  const badge = nav.locator('.pending-change-nav-badge')
  const goalPath = '/goals/' + goalId
  const goalApi = /\/api\/goals\/\d+$/
  await page.goto(service.url + goalPath)
  await page.getByRole('button', { name: '待确认变更 1' }).click()
  const card = page.getByRole('region', { name: '待确认变更' })
  const note = await card.getByText(phaseNote, { exact: true }).innerText()
  await badge.waitFor({ state: 'visible' })
  const beforeBadge = await badge.allTextContents()
  const [confirmation] = await Promise.all([
    operation(page, 'POST', /\/api\/pending-changes\/\d+\/confirm$/),
    card.getByRole('button', { name: '确认执行' }).click(),
  ])
  const confirmed = await read<PendingChange>(confirmation)
  await badge.waitFor({ state: 'hidden' })
  const afterBadge = await badge.allTextContents()
  const inProgress = await webGet<GoalDetail>(goalPath)

  const planPath = '/day/' + nextDay
  await page.goto(service.url + planPath)
  await page.getByRole('link', { name: '审阅草稿' }).click()
  await page.getByRole('button', { name: '新增计划项', exact: true }).click()
  const add = page.getByRole('dialog', { name: '新增计划项' })
  const taskChoice = add.getByRole('combobox', { name: '任务', exact: true })
  await taskChoice.locator('option[value="' + ids.parent + '"]').waitFor({ state: 'attached' })
  await taskChoice.selectOption(ids.parent)
  await add.getByLabel('开始时刻').fill(nextDay + 'T09:00')
  await add.getByLabel('结束时刻').fill(nextDay + 'T10:00')
  const [placement] = await Promise.all([
    operation(page, 'POST', /\/api\/drafts\/\d+\/items$/),
    add.getByRole('button', { name: '新增', exact: true }).click(),
  ])
  const updatedDraft = await read<DraftVO>(placement)
  const placed = updatedDraft.data.items[0]
  await add.waitFor({ state: 'hidden' })
  await page.getByRole('button', { name: parentName, exact: true }).waitFor()
  await page.getByRole('button', { name: '发布为正式计划', exact: true }).click()
  const [publishing] = await Promise.all([
    operation(page, 'POST', /\/api\/drafts\/\d+\/publish$/),
    page.getByRole('button', { name: '确认发布', exact: true }).click(),
  ])
  const published = await read(publishing)
  await page.waitForURL('**' + planPath)
  const planBefore = await webGet<DayPlanVO>('/days/' + nextDay)

  await service.setClock(nextDay + 'T01:00:00Z')
  await page.reload()
  const [starting] = await Promise.all([
    operation(page, 'POST', /\/api\/plan-items\/\d+\/timer$/),
    page.getByRole('button', { name: '开始计时', exact: true }).click(),
  ])
  const started = await read<ExecutionSegmentVO>(starting)
  await page.getByRole('button', { name: '暂停计时', exact: true }).waitFor()
  const planRunning = await webGet<DayPlanVO>('/days/' + nextDay)
  await service.setClock(nextDay + 'T01:15:00Z')
  await page.reload()
  await openDayExecution(page)
  await page.getByRole('button', { name: '执行状态', exact: true }).click()
  await page.getByRole('menuitemradio', { name: '已完成', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '把「' + parentName + '」标为已完成' })
  await dialog.getByRole('radio', { name: /同时确认任务完成/ }).check()
  const incomplete = await dialog.getByRole('list', { name: '待办子任务' }).getByText(childName, { exact: true }).innerText()
  const [completing] = await Promise.all([
    operation(page, 'POST', /\/api\/plan-items\/\d+\/execution\/complete-with-task$/),
    dialog.getByRole('button', { name: '确认', exact: true }).click(),
  ])
  const completed = await read<{ planItem: DayPlanItemVO; task: TaskCompletionResult }>(completing)
  await dialog.waitFor({ state: 'hidden' })
  const planAfter = await webGet<DayPlanVO>('/days/' + nextDay)
  await page.locator('.day-formal-plan-item').getByRole('img', { name: '本次已完成', exact: true }).waitFor()

  await page.getByRole('link', { name: parentName, exact: true }).click()
  await page.locator('.task-review-panel > summary').click()
  const sequence = page.locator('.task-review-sequence')
  await sequence.getByText(/进行中/).waitFor()
  const reviewHeading = await sequence.getByRole('heading', { name: /复习序列/ }).innerText()
  const task = await webGet<TaskDetail>('/tasks/' + ids.parent)
  const firstSequence = task.review.sequences[0]

  const [goalRead] = await Promise.all([operation(page, 'GET', goalApi), page.goto(service.url + goalPath)])
  const finalGoal = (await read<GoalDetail>(goalRead)).data
  await nav.getByRole('link', { name: '目标', exact: true }).click()
  const goalCard = page.getByRole('listitem').filter({ has: page.getByRole('link', { name: goalName, exact: true }) })
  const progress = await goalCard.getByRole('button', { name: /^进度：/ }).getAttribute('aria-label')

  await nav.getByRole('link', { name: '规则与决策' }).click()
  const visibleRule = await page.getByRole('button', { name: ruleText, exact: true }).innerText()
  await page.getByRole('navigation', { name: '规则与决策视图' }).getByRole('link', { name: '决策', exact: true }).click()
  const decisionRow = page.getByRole('button', { name: question, exact: true })
  const visibleDecision = await decisionRow.innerText()
  await decisionRow.click()
  const detail = page.getByRole('dialog', { name: question, exact: true })
  await detail.getByText('已确认', { exact: false }).waitFor()
  const visibleConclusion = await detail.getByText(conclusion, { exact: true }).innerText()
  const rules = await webGet<RuleList>('/rules?date=' + nextDay + '&goalIds=' + goalId)
  const decisions = await webGet<DecisionList>('/decisions')
  const shell = await webGet<AppShellVO>('/app-shell')
  const after = await service.health()

  expect(JSON.stringify({
    environment: {
      before: [before.service, before.status, before.pid === service.pid],
      after: [after.service, after.status, after.pid === service.pid],
      space: [space.location.path === service.workspace, space.appDirectory.path === service.home,
        space.database.path.startsWith(service.workspace + '/')],
    },
    mcp: { goal: [created.status, created.code, created.data.goal.goal.name, Object.keys(ids).sort()],
      proposal: [proposal.status, proposal.code, proposal.data.status], rule: rule.status, decision: decision.status },
    webConfirmation: { note, badge: beforeBadge, result: [confirmed.status, confirmed.data.status, confirmed.data.pendingChangeId === proposal.data.pendingChangeId],
      phase: inProgress.phases.map(phase => [phase.name, phase.status]), badgeAfter: afterBadge },
    planning: {
      placement: [updatedDraft.status, placed.kind, placed.task?.taskId === ids.parent],
      publication: [published.status, planBefore.day.businessDate, planBefore.formalPlan?.versionNo,
        planBefore.items[0].planItemId === placed.planItemId],
    },
    execution: {
      before: [planBefore.day.relation, planBefore.statusCounts.notStarted],
      running: [started.status, planRunning.day.relation, planRunning.runningTimer?.startedAt,
        planRunning.runningTimer?.segmentId === started.data.segmentId],
      completed: [completed.status, completed.data.planItem.execution.status, completed.data.task.task.status,
        completed.data.task.reviewSequenceStarted, completed.data.task.reviewSequenceId === firstSequence.reviewSequenceId,
        planAfter.runningTimer == null, planAfter.items[0].execution.actualSeconds],
      children: [incomplete, task.subtasks[0].status],
    },
    review: [reviewHeading, firstSequence.status, firstSequence.baseBusinessDate,
      firstSequence.rounds.map(round => round.intervalDays), firstSequence.rounds[0].dueDate],
    progress: [progress, finalGoal.progress.tasks, finalGoal.progress.totalInvestmentSeconds],
    planningContext: {
      currentDay: shell.currentBusinessDate,
      navCounts: [shell.pendingGoalChangeCount, shell.pendingTaskChangeCount, shell.pendingRuleChangeCount],
      navBadges: await badge.allTextContents(),
      rules: [visibleRule, rules.items.map(row => [row.body, row.displayStatus])],
      decisions: [visibleDecision, visibleConclusion, decisions.items.map(row => [row.question, row.status, row.conclusion])],
    },
  }, null, 2) + '\n').toMatchSnapshot('s2-packaged-journey.json')
})
