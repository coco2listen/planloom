import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { expect } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import type { TaskDetail, TaskList } from '../src/features/task/types/task'
import { goalTestSession } from './goal-detail-fixture'
import { test } from './isolated-server'
import type { Page } from '@playwright/test'

const taskLink = (page: Page, name: string) => page.getByRole('link', { name, exact: true })
const taskRow = (page: Page, name: string) => page.getByRole('row').filter({ has: taskLink(page, name) })
const dependencyMarker = (page: Page) => taskRow(page, '模拟面试').getByRole('img', { name: '依赖阻塞', exact: true })

test('任务列表、详情和 MCP 从当前前置状态读取依赖锁', async ({ page, service }, info) => {
  const { createGoal, createTask, data, mcp, preview } = await goalTestSession(page, service)
  const goal = await createGoal({ name: '面试准备' })
  const goalId = goal.goal.goal.goalId
  const attributions = [{ goalId }]
  const resume = await createTask({ name: '完成简历准备' })
  const paused = await createTask({ name: '复核项目材料' })
  const cancelled = await createTask({ name: '整理旧版问答' })
  const done = await createTask({ name: '明确求职方向' })
  const proof = await preview('/tasks/' + done, 0)
  await data('POST', '/tasks/' + done + '/complete', { baseVersion: 0, previewBasis: proof.previewBasis })
  await data('POST', '/tasks/' + paused + '/pause', { baseVersion: 0 })
  await data('POST', '/tasks/' + cancelled + '/cancel', { baseVersion: 0 }, mcp)
  const interview = await createTask({ name: '模拟面试', attributions,
    dependencies: [resume, paused, cancelled, done].map(dependsOnTaskId => ({ dependsOnTaskId, unmetReason: '需要前置任务产出的可用材料' })) })
  const practice = await createTask({ name: '独立练习', attributions })

  const detail: TaskDetail = await data('GET', '/tasks/' + interview)
  const filtered: TaskList = await data('GET', '/tasks?goalIds=' + goalId + '&schedulable=true')
  expect(JSON.stringify({
    reasons: detail.schedulability,
    lifecycle: detail.task.status,
    schedulable: filtered.items.map(item => item.name),
  }, null, 2) + '\n').toMatchSnapshot('task-dependency-lock-http.json')

  const client = new Client({ name: 'planloom-expect-test', version: '1.0.0' })
  try {
    await client.connect(new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL('../../local/dist/planloom-mcp.js', import.meta.url))],
      env: { PLANLOOM_HOME: service.home },
    }))
    const call = async (name: string, args: Record<string, unknown>) => {
      const result = await client.callTool({ name, arguments: args })
      if (result.isError) throw new Error(JSON.stringify(result.content))
      return result.structuredContent
    }
    const all = await call('list_tasks', { goalIds: [goalId], includeUnmetPredecessors: true }) as TaskList
    const candidates = await call('list_tasks', { goalIds: [goalId], schedulable: true }) as TaskList
    const mcpDetail = await call('get_task_detail', { taskId: interview }) as TaskDetail
    expect(JSON.stringify({
      items: all.items.map(item => [item.name, item.status, item.unmetPredecessors?.map(ref => [ref.name, ref.status])]),
      schedulable: candidates.items.map(item => [item.name, item.taskId === practice]),
      predecessors: mcpDetail.predecessors.map(row => [row.task.name, row.status, row.satisfied]),
    }, null, 2) + '\n').toMatchSnapshot('task-dependency-lock-mcp.json')
  } finally {
    await client.close()
  }

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(service.url + '/tasks')
  const marker = dependencyMarker(page)
  await marker.waitFor()
  const markerLabel = await marker.getAttribute('aria-label')
  const markerTooltip = await marker.getAttribute('title')
  const horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  const screenshot = info.outputPath('task-dependency-lock.png')
  await page.screenshot({ path: screenshot })
  await info.attach('任务列表依赖锁', { path: screenshot, contentType: 'image/png' })
  await taskLink(page, '模拟面试').press('Enter')
  await page.waitForURL(url => url.pathname === '/tasks/' + interview)
  const detailTitle = await page.getByRole('heading', { name: '模拟面试', level: 1, exact: true }).innerText()
  await page.getByLabel('更多任务信息', { exact: true }).click()
  await page.getByText('排程与历史归属', { exact: true }).click()
  const scheduling = page.locator('.task-schedule-details .task-scheduling')
  await scheduling.waitFor()
  const detailEvidence = {
    scheduling: await scheduling.innerText(),
    detailPredecessors: await page.getByRole('list', { name: '前后依赖链' }).locator('.task-relation-name').allTextContents(),
  }
  await page.goto(service.url + '/goals/' + goalId)
  const goalRow = page.getByRole('region', { name: '关联任务', exact: true })
    .getByRole('listitem').filter({ hasText: '模拟面试' })
  await goalRow.locator('summary').press('Enter')
  const goalBlockers = await goalRow.getByRole('list', { name: '未完成的前置任务' }).getByRole('listitem').allTextContents()
  expect(JSON.stringify({
    markerLabel, markerTooltip, horizontalOverflow, detailTitle, ...detailEvidence, goalBlockers,
  }, null, 2) + '\n').toMatchSnapshot('task-dependency-lock-browser.json')
})

test('完成与撤销前置会刷新任务行并保留独立的不可排程原因', async ({ page, service }) => {
  const { createTask, data } = await goalTestSession(page, service)
  const first = await createTask({ name: '完成简历准备' })
  const parent = await createTask({ name: '暂缓的父任务' })
  await data('POST', '/tasks/' + parent + '/pause', { baseVersion: 0 })
  const dependent = await createTask({ name: '模拟面试', parentTaskId: parent,
    dependencies: [{ dependsOnTaskId: first, unmetReason: '后续工作需要首项成果' }] })
  const getActions = () => data('GET', '/tasks/' + dependent) as Promise<TaskDetail>
  const row = taskRow(page, '模拟面试')
  const lock = dependencyMarker(page)
  const observe = async (state: 'visible' | 'hidden') => {
    await row.waitFor()
    await lock.waitFor({ state })
    const detail = await getActions()
    return {
      locked: await lock.count(),
      reasons: detail.schedulability.reasons,
      task: detail.task.taskId === dependent,
      predecessor: detail.predecessors.map(item => [item.task.id === first, item.status, item.satisfied]),
    }
  }
  await page.goto(service.url + '/tasks')
  const before = await observe('visible')
  await taskLink(page, '完成简历准备').click()
  await page.getByRole('button', { name: '确认任务完成' }).click()
  const confirm = page.getByRole('dialog', { name: '确认完成「完成简历准备」？' })
  await confirm.getByRole('button', { name: '查看影响' }).click()
  await confirm.getByRole('button', { name: '确认完成', exact: true }).click()
  await confirm.waitFor({ state: 'hidden' })
  await page.getByRole('navigation', { name: '当前位置' }).getByRole('link', { name: '返回任务', exact: true }).click()
  const after = await observe('hidden')

  await taskLink(page, '完成简历准备').click()
  await page.getByRole('button', { name: '撤销完成', exact: true }).click()
  const undo = page.getByRole('dialog', { name: '撤销「完成简历准备」的完成确认？' })
  await undo.getByRole('button', { name: '查看影响' }).click()
  await undo.getByRole('button', { name: '撤销完成', exact: true }).click()
  await undo.waitFor({ state: 'hidden' })
  await page.getByRole('navigation', { name: '当前位置' }).getByRole('link', { name: '返回任务', exact: true }).click()
  const restored = await observe('visible')
  expect(JSON.stringify({ before, after, restored }, null, 2) + '\n')
    .toMatchSnapshot('task-dependency-lock-refresh.json')
})

test('正在查看的任务列表自动反映另一客户端完成和撤销前置', async ({ page, service }) => {
  const { createGoal, createTask, data, preview } = await goalTestSession(page, service)
  const goal = (await createGoal({ name: '面试准备' })).goal.goal
  const sourceId = await createTask({ name: '整理简历' })
  const source = '/tasks/' + sourceId
  await createTask({ name: '模拟面试', attributions: [{ goalId: goal.goalId }],
    dependencies: [{ dependsOnTaskId: sourceId, unmetReason: '执行需要来源任务的成果' }] })
  const { previewBasis } = await preview(source, 0)
  await page.goto(service.url + '/tasks')
  const taskLock = dependencyMarker(page)
  await taskLock.waitFor({ state: 'visible' })
  const taskBefore = await taskLock.count()
  await data('POST', source + '/complete', { baseVersion: 0, previewBasis })
  await taskLock.waitFor({ state: 'hidden' })
  const taskAfter = await taskLock.count()

  await page.goto(service.url + '/goals/' + goal.goalId)
  const goalRow = page.getByRole('region', { name: '关联任务', exact: true })
    .getByRole('listitem').filter({ hasText: '模拟面试' })
  await goalRow.waitFor()
  const goalLock = goalRow.locator('.goal-task-blockers summary')
  const goalBefore = await goalLock.count()
  const undo = await data('POST', source + '/undo-completion/preview', { baseVersion: 1 })
  await data('POST', source + '/undo-completion', { baseVersion: 1, previewBasis: undo.previewBasis })
  await goalLock.waitFor({ state: 'visible' })
  expect(JSON.stringify({ taskList: [taskBefore, taskAfter], goalTasks: [goalBefore, await goalLock.count()] }, null, 2) + '\n')
    .toMatchSnapshot('task-dependency-lock-live.json')
})
