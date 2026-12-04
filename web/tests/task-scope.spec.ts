import { expect } from '@playwright/test'
import type { DayPlanVO, SchedulingConflictVO } from '../src/features/dayplan/types/dayplan'
import { goalTestSession, withGoalMcp, withGoalMcpClient } from './goal-detail-fixture'
import { test } from './isolated-server'

test('强制前置写入须有业务原因，保留已有边的原因', async ({ page, service }) => {
  const { createGoal, createTask, data, mcp, request } = await goalTestSession(page, service)
  const { goalId } = (await createGoal({ name: '研究进度报告' })).goal.goal
  const attributions = [{ goalId }]
  const required = await createTask({ name: '定稿数据表', attributions })
  const additional = await createTask({ name: '获取原始问卷', attributions })
  const reason = '绘图需要定稿表中的基准值。'
  const current = await createTask({
    name: '绘图', attributions, dependencies: [{ dependsOnTaskId: required, unmetReason: reason }],
  })
  const single = await request('POST', '/tasks', {
    name: '未说明原因的任务', attributions, dependencies: [{ dependsOnTaskId: required }],
  }, mcp)
  const batch = await request('POST', '/goals', {
    name: '空原因批次', tasks: [
      { clientRef: 'table', name: '核对数据来源', attribution: {} },
      { clientRef: 'chart', name: '制作表格', attribution: {}, dependencies: [{ taskRef: 'table', unmetReason: ' \n\t' }] },
    ],
  }, mcp)
  const gone = await data('GET', '/goals?q=空原因批次', undefined, mcp)
  const missingReason = await request('PATCH', '/tasks/' + current, {
    baseVersion: 0, name: '失败后保留原名',
    dependencies: [{ dependsOnTaskId: required }, { dependsOnTaskId: additional }],
  }, mcp)
  const afterRejected = await data('GET', '/tasks/' + current)
  const retained = await request('PATCH', '/tasks/' + current, {
    baseVersion: afterRejected.task.version, dependencies: [{ dependsOnTaskId: required }],
  }, mcp)
  const afterRetained = await data('GET', '/tasks/' + current)
  const blankReasons = await withGoalMcpClient(service.home, async client => {
    const results = []
    for (const [label, unmetReason] of [
      ['NBSP / 窄 NBSP / BOM', '\u00a0\u202f\ufeff'],
      ['C0 / C1 控制符', '\u001e\u0085'],
    ]) {
      const input = { name: '只有空白的原因', attributions, dependencies: [{ dependsOnTaskId: required, unmetReason }] }
      const rejected = await request('POST', '/tasks', input, mcp)
      const tool = await client.callTool({ name: 'create_task', arguments: input })
      results.push([label, rejected.status, rejected.body.code, tool.isError ?? false])
    }
    return results
  })
  const toolRequiresReason = await withGoalMcpClient(service.home, async client => {
    const result = await client.listTools()
    const dependencies = result.tools.find(tool => tool.name === 'create_task')?.inputSchema.properties?.dependencies
    return (dependencies as { items?: { required?: string[] } } | undefined)?.items?.required ?? null
  })
  expect(JSON.stringify({
    single: [single.status, single.body.code],
    batch: [batch.status, batch.body.code, gone.total],
    update: [missingReason.status, missingReason.body.code, afterRejected.task.name],
    retain: [retained.status, afterRetained.predecessors.map(({ unmetReason }: { unmetReason?: { text: string } }) =>
      unmetReason?.text ?? null)],
    blankReasons,
    toolRequiresReason,
  }, null, 2) + '\n').toMatchSnapshot('task-scope-required-reason.json')
})

test('前置子任务完成即可安排绘图，普通开工条件从计划入口核对', async ({ page, service }, info) => {
  const { data, mcp, request, preview } = await goalTestSession(page, service)
  const { items: tags } = await data('GET', '/activity-tags?category=TASK')
  const activityTagId = tags.find((tag: { builtinCode: string }) => tag.builtinCode === 'STUDY').activityTagId
  await data('PUT', '/schedule/template', {
    baseSlots: [{ startTime: '04:00', endTime: '04:00', activityTagId, fixedOccupied: false }], weekdayOverrides: [],
  })
  const scope = '开工前核对报告目录是否已有最新章名。'
  const reason = '图表需要引用定稿数据表。'
  const outputs = await withGoalMcp(service.home, async call => {
    const created = await call('create_goal', {
      name: '完成调研报告',
      tasks: [
        { clientRef: 'report', name: '完成调研报告', attribution: {} },
        { clientRef: 'chart', name: '制作图表', priority: 'HIGH', activityTagId, attribution: {},
          executionScope: '绘制按地区的比较图。', dependencies: [{ taskRef: 'table', unmetReason: reason }] },
        { clientRef: 'table', parentRef: 'report', name: '定稿数据表', completionCriteria: '确认缺失值并保存最终表。' },
      ],
    })
    const ids = new Map<string, string>(created.data.idMappings.map(({ clientRef, id }: { clientRef: string; id: string }) => [clientRef, id]))
    const report = ids.get('report')!
    const chart = ids.get('chart')!
    const table = ids.get('table')!
    const advisory = await call('create_task', {
      name: '修订报告标题', priority: 'LOW', activityTagId, executionScope: scope,
      description: '建议在绘图后修订标题。', attributions: [{ goalId: created.data.goal.goal.goalId }],
    })
    return { report, chart, table, advisory: advisory.data.taskId as string,
      chartDetail: await call('get_task_detail', { taskId: chart }),
      tableDetail: await call('get_task_detail', { taskId: table }) }
  })

  const date = '2026-11-20'
  const items = [{ kind: 'TASK', taskId: outputs.chart, activityTagId, aiReason: null, timeRange: {
    start: { local: date + 'T09:00' }, end: { local: date + 'T09:30' },
  } }]
  const path = '/days/' + date + '/plan'
  const blocked = await request('POST', path, { items }, mcp)
  const proof = await preview('/tasks/' + outputs.table, 0)
  await data('POST', '/tasks/' + outputs.table + '/complete', { baseVersion: 0, previewBasis: proof.previewBasis })
  const planned = await request('POST', path, { items }, mcp)
  const savedPlan: DayPlanVO = await data('GET', '/days/' + date)
  const reportAfter = await data('GET', '/tasks/' + outputs.report)
  const chartAfter = await data('GET', '/tasks/' + outputs.chart)
  const advisory = await data('GET', '/tasks/' + outputs.advisory)

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(service.url + '/day/' + date)
  await page.getByRole('button', { name: '新增计划项', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '新增计划项' })
  const select = dialog.getByRole('combobox', { name: '任务', exact: true })
  const detailPath = '/api/tasks/' + outputs.advisory
  const permitFailure = Promise.withResolvers<void>()
  await page.route(service.url + detailPath, async route => {
    await permitFailure.promise
    await route.fulfill({ status: 503 })
  }, { times: 1 })
  const detailRequested = page.waitForRequest(request => new URL(request.url()).pathname === detailPath)
  await select.selectOption(outputs.advisory)
  await detailRequested
  const submit = dialog.getByRole('button', { name: '新增', exact: true })
  const loading = [
    await dialog.getByRole('status').filter({ hasText: '正在读取任务范围和开工条件' }).isVisible(),
    await submit.isDisabled(),
  ]
  permitFailure.resolve()
  const retry = dialog.getByRole('button', { name: '重新读取范围' })
  await retry.waitFor()
  const failed = [
    await dialog.getByRole('alert').filter({ hasText: '无法读取任务范围' }).isVisible(),
    await submit.isDisabled(),
  ]
  await retry.click()
  await dialog.getByText(scope, { exact: true }).waitFor({ timeout: 5000 })
  const dialogOverflow = await dialog.evaluate(node => node.scrollWidth - node.clientWidth)
  const pageOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  await dialog.screenshot({ path: info.outputPath('task-scope-plan-390.png') })
  const scopeReadBack = await dialog.getByText(scope, { exact: true }).textContent()
  await dialog.getByLabel('开始时刻').fill(date + 'T08:00')
  await dialog.getByLabel('结束时刻').fill(date + 'T08:30')
  const added = page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/plan-items')
    && response.request().method() === 'POST')
  await submit.click()
  const addedStatus = (await added).status()
  const updatedPlan: DayPlanVO = await data('GET', '/days/' + date)
  expect(JSON.stringify({
    hierarchy: [outputs.tableDetail.task.parent.name, outputs.tableDetail.task.completionCriteria, reportAfter.task.status],
    chart: [outputs.chartDetail.task.executionScope, outputs.chartDetail.task.estimatedMinutes,
      outputs.chartDetail.predecessors[0].unmetReason.text, chartAfter.predecessors[0].satisfied],
    blocked: [blocked.status, blocked.body.code, blocked.body.schedulingConflicts?.map((conflict: SchedulingConflictVO) =>
      [conflict.type, conflict.dependency?.taskName])],
    planned: [planned.status, savedPlan.items.map(item => item.title)],
    advisory: [advisory.task.priority, advisory.schedulability.result, advisory.predecessors.length],
    taskScopeRead: { loading, failed },
    dialog: [scopeReadBack, dialogOverflow, pageOverflow],
    earlierAdvisory: [addedStatus, updatedPlan.items.map(item => item.title)],
  }, null, 2) + '\n').toMatchSnapshot('task-scope-partial-outcomes.json')
})
