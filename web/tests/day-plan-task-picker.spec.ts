import { expect } from '@playwright/test'
import type { DayPlanVO } from '../src/features/dayplan/types/dayplan'
import type { GoalDetail, Phase } from '../src/features/goal/types/goal'
import type { ActivityTagVO } from '../src/features/schedule/types/schedule'
import type { TaskDetail } from '../src/features/task/types/task'
import { businessDays, data, test } from './isolated-server'

test('可从未开始的阶段选择待办任务并新增计划项', async ({ page, request }) => {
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
  const dayPath = '/api/days/' + businessDate
  await data(await request.post(dayPath + '/plan', { data: { items: [] } }), 201)

  await page.goto('/day/' + businessDate)
  await page.getByRole('button', { name: '新增计划项', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '新增计划项' })
  await editor.getByRole('button', { name: '任务 请选择任务' }).click()
  await editor.getByRole('button', { name: goalName, exact: true }).click()
  await editor.getByRole('button', { name: phaseName, exact: true }).click()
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
