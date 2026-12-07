import { expect } from '@playwright/test'
import { businessDays, data, test } from './isolated-server'

type DayReview = { summary: { totalActualSeconds: number }; actualSegments: unknown[] }

test('撤销复习达标保留真实投入，任务迁移后投入归入当前阶段', async ({ page, request, mcp }) => {
  const { currentBusinessDay } = await businessDays(request)
  const today = currentBusinessDay.businessDate
  const yesterday = new Date(Date.parse(today) - 86_400_000).toISOString().slice(0, 10)
  const { items: tags } = await data<{ items: { activityTagId: string; builtinCode: string }[] }>(
    await request.get('/api/activity-tags'),
  )
  const activityTagId = tags.find(tag => tag.builtinCode === 'STUDY')!.activityTagId
  const { goal: { goal: { goalId } } } = await data<{ goal: { goal: { goalId: string } } }>(
    await request.post('/api/goals', { data: { name: '复习目标' } }), 201,
  )
  const phases = []
  for (const name of ['原阶段', '新阶段']) {
    const phase = await data<{ phaseId: string }>(await request.post('/api/goals/' + goalId + '/phases', {
      data: { name },
    }), 201)
    phases.push(phase.phaseId)
  }
  const { taskId } = await data<{ taskId: string }>(await request.post('/api/tasks/root', {
    data: { name: '复习索引原理', activityTagId, phaseId: phases[0] },
  }), 201)
  const { reviewSequenceId } = await data<{ reviewSequenceId: string }>(
    await request.put('/api/tasks/' + taskId + '/learning-completion', {
      data: { businessDate: yesterday, content: '已完成索引原理的学习' },
    }), 201,
  )
  const { items: due } = await mcp<{ items: unknown[] }>('list_due_review_rounds', { date: today })
  expect(due).toEqual([expect.objectContaining({ reviewSequenceId, round: 1 })])
  await data(await request.post('/api/days/' + today + '/plan', { data: { items: [] } }), 201)
  await page.goto('/day/' + today)
  await page.getByRole('button', { name: '新增计划项', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '新增计划项' })
  await editor.getByRole('radio', { name: /^复习/ }).check()
  await expect(editor.getByRole('combobox', { name: '复习轮次' })).toContainText('复习索引原理 · 第 1 轮')

  const { unplannedActivityId } = await data<{ unplannedActivityId: string }>(
    await request.post('/api/days/' + yesterday + '/unplanned-activities', {
      data: {
        name: '索引原理复习', activityTagId, taskId, review: { reviewSequenceId, round: 1 },
        timeRange: { start: { local: yesterday + 'T12:00' }, end: { local: yesterday + 'T12:10' } },
      },
    }), 201,
  )

  const pass = '/api/review-sequences/' + reviewSequenceId + '/rounds/1/pass'
  const carrier = { unplannedActivityId }
  const preview = await data<{ completionBusinessDate: string }>(await request.post(pass + '/preview', { data: carrier }))
  expect([yesterday, today]).toContain(preview.completionBusinessDate)
  const confirmed = await data<{ rounds: { passBusinessDate: string | null }[] }>(
    await request.post(pass, { data: { carrier } }), 201,
  )
  expect(confirmed.rounds[0].passBusinessDate).toBe(preview.completionBusinessDate)
  const reviewPath = '/api/days/' + yesterday + '/review'
  const recorded = await data<DayReview>(await request.get(reviewPath))
  expect(recorded.summary.totalActualSeconds).toBe(600)
  expect(recorded.actualSegments).toEqual([expect.objectContaining({ ownerId: unplannedActivityId })])
  const undone = await data<typeof confirmed>(await request.post(pass + '/undo'))
  expect(undone.rounds[0].passBusinessDate).toBeNull()
  expect((await data<DayReview>(await request.get(reviewPath))).actualSegments).toEqual(recorded.actualSegments)

  const phaseSeconds = async (filter: string) => {
    const { measures } = await data<{ measures: { totalActualSeconds: number } }>(await request.get('/api/stats', {
      params: { period: 'DAY', anchor: yesterday, dimension: 'PHASE', filter },
    }))
    return measures.totalActualSeconds
  }
  expect(await phaseSeconds(phases[0])).toBe(600)
  await data(await request.patch('/api/tasks/' + taskId, { data: { phaseId: phases[1] } }))
  expect(await phaseSeconds(phases[0])).toBe(0)
  expect(await phaseSeconds(phases[1])).toBe(600)

  await page.goto('/day/' + yesterday + '/review')
  const actual = page.getByRole('button', { name: /^实际：索引原理复习/ })
  await expect(actual).toBeVisible()
  await actual.click()
  await expect(page.getByRole('complementary', { name: '复盘详情' }).getByRole('heading', { name: '索引原理复习' })).toBeVisible()
  const note = '索引复习耗时十分钟'
  await page.getByRole('button', { name: '添加每日备注' }).click()
  const noteEditor = page.getByRole('dialog', { name: '添加每日备注' })
  await expect(noteEditor.getByRole('textbox', { name: '备注正文' })).toBeFocused()
  await noteEditor.getByRole('combobox', { name: '用途' }).selectOption('FACT')
  await noteEditor.getByRole('textbox', { name: '备注正文' }).fill(note)
  await noteEditor.getByRole('button', { name: '保存备注' }).click()
  await expect(noteEditor).toBeHidden()
  const { dayNotes } = await data<{ dayNotes: unknown[] }>(await request.get(reviewPath))
  expect(dayNotes).toEqual([expect.objectContaining({ kind: 'FACT', content: note })])

  await page.goto('/stats?period=DAY&anchor=' + yesterday + '&dimension=PHASE')
  const scope = page.getByRole('button', { name: '统计范围' })
  await scope.click()
  const options = page.getByRole('dialog', { name: '统计范围' })
  await options.getByRole('button', { name: '复习目标' }).click()
  await options.getByRole('button', { name: '新阶段' }).click()
  await expect(scope).toContainText('新阶段')
  await expect(page.getByText('10 分钟', { exact: true }).first()).toBeVisible()
})
