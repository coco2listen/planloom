import { expect } from '@playwright/test'
import type { DayPlanVO } from '../src/features/dayplan/types/dayplan'
import type { GoalDetail } from '../src/features/goal/types/goal'
import type { ActivityTagVO } from '../src/features/schedule/types/schedule'
import { businessDays, data, test } from './isolated-server'

for (const kind of ['目标', '阶段', '任务'] as const) {
  test(`${kind}回锁后既有计划项仍可执行，计划外活动显示锁因并禁用计时`, async ({ page, request }) => {
    const { currentBusinessDay } = await businessDays(request)
    const date = currentBusinessDay.businessDate
    const { items: tags } = await data<{ items: ActivityTagVO[] }>(await request.get('/api/activity-tags'))
    const { activityTagId } = tags.find(tag => tag.builtinCode === 'STUDY')!
    const { goal: { goal: { goalId }, phases: [first, next] } } = await data<{ goal: GoalDetail }>(
      await request.post('/api/goals', {
        data: { name: '数据分析', phases: [{ clientRef: 'first', name: '准备数据' }, { clientRef: 'next', name: '汇报分析' }] },
      }), 201,
    )
    const taskName = '准备汇报材料'
    const { taskId } = await data<{ taskId: string }>(await request.post('/api/tasks/root', {
      data: { name: taskName, activityTagId, phaseId: next.phaseId },
    }), 201)
    const range = (start: string, end: string) => ({
      start: { local: date + 'T' + start }, end: { local: date + 'T' + end },
    })
    const dayPath = '/api/days/' + date
    const { items: [planned] } = await data<DayPlanVO>(await request.post(dayPath + '/plan', {
      data: { items: [{ kind: 'TASK', taskId, activityTagId, timeRange: range('12:00', '12:30') }] },
    }), 201)
    let blocker = first.phaseId
    let blockerName = first.name
    if (kind === '目标') {
      blockerName = '熟悉分析工具'
      const { goal: { goal: upstream } } = await data<{ goal: GoalDetail }>(
        await request.post('/api/goals', { data: { name: blockerName } }), 201,
      )
      blocker = upstream.goalId
      await data(await request.patch('/api/goals/' + goalId, { data: { predecessorGoalIds: [blocker] } }))
    } else if (kind === '阶段') {
      await data(await request.patch('/api/phases/' + next.phaseId, { data: { predecessorPhaseIds: [blocker] } }))
    } else {
      blockerName = '核对报告数据'
      const predecessor = await data<{ taskId: string }>(await request.post('/api/tasks/root', {
        data: { name: blockerName, activityTagId, phaseId: next.phaseId },
      }), 201)
      blocker = predecessor.taskId
      await data(await request.patch('/api/tasks/' + taskId, {
        data: { dependencies: [{ dependsOnTaskId: blocker, unmetReason: '用核对后的数据准备汇报' }] },
      }))
    }
    const lockMessage = `等待前置${kind} 「${blockerName}」`
    await data(await request.post(dayPath + '/unplanned-activities', {
      data: { name: '计划外整理', taskId, activityTagId },
    }), 201)

    await data(await request.post(dayPath + '/unplanned-activities', {
      data: { name: '独立活动', activityTagId },
    }), 201)

    await page.goto('/day/' + date)
    const activities = page.getByRole('region', { name: '计划外活动', exact: true })
    const overview = page.getByRole('region', { name: '执行概况' })
    await activities.getByRole('button', { name: '独立活动', exact: true }).click()
    await expect(overview.getByRole('button', { name: '开始计时' })).toBeEnabled()
    await activities.getByRole('button', { name: '计划外整理', exact: true }).click()
    await expect(overview.getByText(lockMessage)).toBeVisible()
    await expect(overview.getByRole('button', { name: '开始计时' })).toBeDisabled()

    const item = page.locator('#plan-item-' + planned.planItemId)
    await item.getByRole('button', { name: taskName, exact: true }).click()
    await expect(page.getByText('依赖已回锁，' + lockMessage)).toBeVisible()
    await page.getByRole('button', { name: '修改计划时段' }).click()
    const editor = page.getByRole('dialog', { name: '修改计划时段' })
    await editor.getByRole('textbox', { name: '开始时刻（24小时制 HH:MM）' }).fill('13:00')
    await editor.getByRole('textbox', { name: '结束时刻（24小时制 HH:MM）' }).fill('13:30')
    await editor.getByRole('button', { name: '保存', exact: true }).click()
    await expect(editor).toBeHidden()
    await expect(item.getByText(/13:00.*13:30/)).toBeVisible()
    await page.getByRole('button', { name: '更多操作' }).click()
    await page.getByRole('menuitem', { name: '查看执行记录' }).click()
    await page.getByRole('button', { name: '执行状态' }).click()
    await page.getByRole('menuitemradio', { name: '进行中' }).click()
    await expect(page.getByRole('button', { name: '执行状态' })).toHaveText('进行中')
    await item.getByRole('button', { name: '开始计时', exact: true }).click()
    await expect(item.getByRole('button', { name: '暂停计时', exact: true })).toBeVisible()
    const day = await data<DayPlanVO>(await request.get(dayPath))
    expect(day.runningTimer?.ownerId).toBe(planned.planItemId)
    const lock = day.items[0].dependencyLock
    const blockerIds = kind === '目标' ? lock?.goals.map(entry => entry.id)
      : kind === '阶段' ? lock?.phases.map(entry => entry.id) : lock?.tasks.map(entry => entry.task.id)
    expect(blockerIds).toEqual([blocker])
  })
}
