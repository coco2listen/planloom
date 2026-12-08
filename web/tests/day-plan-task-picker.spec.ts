import { expect } from '@playwright/test'
import type { DayPlanVO } from '../src/features/dayplan/types/dayplan'
import type { GoalDetail, Phase } from '../src/features/goal/types/goal'
import type { ActivityTagVO } from '../src/features/schedule/types/schedule'
import type { TaskDetail } from '../src/features/task/types/task'
import { businessDays, data, test } from './isolated-server'

test('选择器保留锁定阶段与任务，未开始阶段的未锁待办任务可以排入', async ({ page, request }) => {
  const { nextBusinessDay: { businessDate } } = await businessDays(request)
  const { items: tags } = await data<{ items: ActivityTagVO[] }>(await request.get('/api/activity-tags'))
  const { activityTagId } = tags.find(tag => tag.builtinCode === 'STUDY')!
  const goalName = '练习数据分析'
  const phaseName = '准备数据'
  const taskName = '整理原始数据'
  const { goal: { goal: { goalId } } } = await data<{ goal: GoalDetail }>(
    await request.post('/api/goals', { data: { name: goalName } }), 201,
  )
  const goalPath = '/api/goals/' + goalId
  const { phaseId, status } = await data<Phase>(
    await request.post(goalPath + '/phases', { data: { name: phaseName } }), 201,
  )
  expect(status).toBe('NOT_STARTED')
  const { taskId } = await data<{ taskId: string }>(await request.post('/api/tasks/root', {
    data: { name: taskName, activityTagId, phaseId },
  }), 201)
  const lockedPhase = await data<Phase>(await request.post(goalPath + '/phases', {
    data: { name: '撰写分析', predecessorPhaseIds: [phaseId] },
  }), 201)
  await data(await request.post('/api/tasks/root', {
    data: { name: '总结分析结果', phaseId: lockedPhase.phaseId },
  }), 201)
  const dependent = await data<{ taskId: string }>(await request.post('/api/tasks/root', {
    data: { name: '生成统计表', phaseId },
  }), 201)
  await data(await request.patch('/api/tasks/' + dependent.taskId, {
    data: { dependencies: [{ dependsOnTaskId: taskId, unmetReason: '等待原始数据' }] },
  }))
  const dayPath = '/api/days/' + businessDate
  await data(await request.post(dayPath + '/plan', { data: { items: [] } }), 201)

  await page.goto('/day/' + businessDate)
  await page.getByRole('button', { name: '新增计划项', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '新增计划项' })
  await editor.getByRole('button', { name: '任务 请选择任务' }).click()
  await editor.getByRole('button', { name: goalName, exact: true }).click()
  const lockedPhaseOption = editor.getByRole('button', { name: /撰写分析.*等待前置阶段.*准备数据/ })
  await expect(lockedPhaseOption).toBeVisible()
  await expect(lockedPhaseOption).toBeDisabled()
  const lockedPhaseTask = editor.getByRole('button', { name: /总结分析结果/ })
  await expect(lockedPhaseTask).toBeVisible()
  await expect(lockedPhaseTask).toBeDisabled()
  await editor.getByRole('button', { name: phaseName, exact: true }).click()
  const lockedTask = editor.getByRole('button', { name: /生成统计表.*等待前置任务.*整理原始数据/ })
  await expect(lockedTask).toBeVisible()
  await expect(lockedTask).toBeDisabled()
  await editor.getByRole('button', { name: taskName, exact: true }).click()
  await expect(editor.getByRole('combobox', { name: '活动标签' })).toHaveValue(activityTagId)
  await editor.getByRole('textbox', { name: '开始时刻（24小时制 HH:MM）' }).fill('12:00')
  await editor.getByRole('textbox', { name: '结束时刻（24小时制 HH:MM）' }).fill('12:30')
  const response = page.waitForResponse(result =>
    new URL(result.url()).pathname === dayPath + '/plan-items' && result.request().method() === 'POST')
  await editor.getByRole('button', { name: '新增', exact: true }).click()
  expect((await response).status()).toBe(201)
  await expect(editor).toBeHidden()

  const { items } = await data<DayPlanVO>(await request.get(dayPath))
  expect(items).toEqual([expect.objectContaining({
    kind: 'TASK',
    task: expect.objectContaining({ taskId }),
    activityTag: expect.objectContaining({ activityTagId }),
  })])
  const goal = await data<GoalDetail>(await request.get(goalPath))
  expect(goal.phases.find(phase => phase.phaseId === phaseId)?.status).toBe('NOT_STARTED')
  const task = await data<TaskDetail>(await request.get('/api/tasks/' + taskId))
  expect(task.started.started).toBe(false)
})

test('目标前置锁定会显示在无任务卡片、目标与任务详情和日计划选择器', async ({ page, request, mcp }) => {
  const { nextBusinessDay: { businessDate } } = await businessDays(request)
  const { goal: { goal: upstream } } = await data<{ goal: GoalDetail }>(
    await request.post('/api/goals', { data: { name: '熟悉研究方法' } }), 201,
  )
  const predecessorGoalIds = [upstream.goalId]
  const { goal: { goal: empty } } = await data<{ goal: GoalDetail }>(
    await request.post('/api/goals', { data: { name: '拓展阅读', predecessorGoalIds } }), 201,
  )
  const { goal: downstream } = await mcp<{ goal: GoalDetail }>('create_goal', {
    name: '应用研究方法', predecessorGoalIds, phases: [{ clientRef: 'work', name: '实施研究' }],
  })
  const detail = await mcp<GoalDetail>('get_goal_detail', { goalId: downstream.goal.goalId })
  expect(detail.goal.unmetPredecessorGoals.map(goal => goal.id)).toEqual(predecessorGoalIds)
  const taskName = '收集实验材料'
  const { taskId } = await data<{ taskId: string }>(await request.post('/api/tasks/root', {
    data: { name: taskName, phaseId: downstream.phases[0].phaseId },
  }), 201)
  const lockMessage = '等待前置目标 「熟悉研究方法」'

  await page.goto('/goals')
  const emptyCard = page.getByRole('listitem').filter({ has: page.getByRole('link', { name: empty.name, exact: true }) })
  await expect(emptyCard.getByText('依赖锁定', { exact: true })).toBeVisible()
  await expect(emptyCard.getByText(lockMessage)).toBeVisible()

  await page.getByRole('link', { name: downstream.goal.name, exact: true }).click()
  const goalHeading = page.locator('main > header')
  await expect(goalHeading.getByRole('link', { name: upstream.name, exact: true })).toBeVisible()
  await expect(goalHeading.getByText(lockMessage)).toBeVisible()
  const goalTasks = page.getByRole('tabpanel', { name: /阶段与任务/ })
  await expect(goalTasks.getByText(lockMessage, { exact: true })).toHaveCount(2)
  await expect(goalTasks.getByText('可执行', { exact: true })).toHaveCount(0)
  await expect(goalTasks.getByText('待办', { exact: true })).toBeVisible()
  await goalHeading.getByRole('link', { name: upstream.name, exact: true }).click()
  await expect(goalHeading.getByText('后续目标', { exact: true })).toBeVisible()
  await expect(goalHeading.getByRole('link', { name: downstream.goal.name, exact: true })).toBeVisible()

  await page.goto('/tasks')
  const taskRow = page.getByRole('row').filter({ has: page.getByRole('link', { name: taskName, exact: true }) })
  await expect(taskRow.getByText(lockMessage)).toBeVisible()
  await page.getByRole('button', { name: '筛选', exact: true }).click()
  const filters = page.getByRole('dialog', { name: '筛选任务' })
  await filters.getByRole('checkbox', { name: '可排程', exact: true }).check()
  await filters.getByRole('button', { name: '应用', exact: true }).click()
  await expect(page.getByRole('button', { name: '移除可排程', exact: true })).toBeVisible()
  await expect(page.getByText('没有符合条件的任务')).toBeVisible()
  await expect(taskRow).toHaveCount(0)
  await page.goto('/tasks/' + taskId)
  await expect(page.getByText(lockMessage, { exact: true })).toBeVisible()

  await data(await request.post('/api/days/' + businessDate + '/plan', { data: { items: [] } }), 201)
  await page.goto('/day/' + businessDate)
  await page.getByRole('button', { name: '新增计划项', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '新增计划项' })
  await editor.getByRole('button', { name: '任务 请选择任务' }).click()
  const lockedGoal = editor.getByRole('button', { name: /应用研究方法.*等待前置目标.*熟悉研究方法/ })
  await expect(lockedGoal).toBeVisible()
  await expect(lockedGoal).toBeDisabled()
  const inheritedPhase = editor.getByRole('button', { name: /实施研究.*等待前置目标.*熟悉研究方法/ })
  await expect(inheritedPhase).toBeVisible()
  await expect(inheritedPhase).toBeDisabled()
})
