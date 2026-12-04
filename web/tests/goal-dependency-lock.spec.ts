import { expect } from '@playwright/test'
import type { GoalList } from '../src/features/goal/types/goal'
import { goalTestSession } from './goal-detail-fixture'
import { test } from './isolated-server'

const snapshot = (value: unknown) => JSON.stringify(value, null, 2) + '\n'

test('目标锁识别整组依赖、共享归属、子任务及其他独立限制', async ({ page, service }, info) => {
  const { createGoal, createTask, data, preview } = await goalTestSession(page, service)
  const goal = (name: string) => createGoal({ name }).then(value => value.goal.goal.goalId as string)
  const external = await goal('外部前置')
  const all = await goal('交付演练')
  const mixed = await goal('试用计划')
  const other = await goal('暂停分支')
  await goal('空目标')
  const prereq = await createTask({ name: '准备接入', attributions: [{ goalId: external }] })
  const review = await createTask({ name: '审核接口', attributions: [{ goalId: external }] })
  const shared = await createTask({ name: '完成联调', attributions: [{ goalId: all }, { goalId: mixed }, { goalId: other }],
    dependencies: [{ dependsOnTaskId: prereq, unmetReason: '联调需要已就绪的上游接口' }] })
  const child = await createTask({ name: '复核联调', parentTaskId: shared, dependencies: [{ dependsOnTaskId: review, unmetReason: '复核需要前置检查的结果' }] })
  await createTask({ name: '继续检查', attributions: [{ goalId: mixed }] })
  const parent = await createTask({ name: '暂缓测试', attributions: [{ goalId: other }] })
  await createTask({ name: '核对快照', parentTaskId: parent })
  await data('POST', '/tasks/' + parent + '/pause', { baseVersion: 0 })

  const list = () => data('GET', '/goals?includeDependencyBlockers=true') as Promise<GoalList>
  const summaries = (result: GoalList) => result.items.map(item => [item.name,
    item.dependencyBlockers?.map(blocker => [blocker.task.name,
      blocker.task.id === shared ? '共享任务' : blocker.task.id === child ? '子任务' : null,
      blocker.unmetPredecessors.map(ref => [ref.name, ref.status])]),
  ])
  expect(snapshot(summaries(await list()))).toMatchSnapshot('goal-dependency-lock-http.json')

  const card = (name: string) => page.getByRole('listitem').filter({ has: page.getByRole('link', { name, exact: true }) })
  const tooltip = page.locator('[role=tooltip]')
  const lock = card('交付演练').getByRole('button', { name: '查看依赖锁定原因' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(service.url + '/goals')
  await lock.focus()
  const focus = await tooltip.innerText()
  await page.keyboard.press('Escape')
  await lock.hover()
  const hover = await tooltip.innerText()
  const names = ['交付演练', '试用计划', '暂停分支', '空目标']
  const cards = await Promise.all(names.map(async name => [name, await card(name).locator('[data-dependency-lock]').count()]))
  const horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  const screenshot = info.outputPath('goal-dependency-lock.png')
  await page.screenshot({ path: screenshot })
  await info.attach('目标依赖锁', { path: screenshot, contentType: 'image/png' })

  await card('试用计划').getByRole('link', { name: '试用计划', exact: true }).click()
  const tasks = page.getByRole('region', { name: '关联任务', exact: true })
  const taskRows = tasks.getByRole('listitem')
  await taskRows.first().waitFor()
  const mixedRows = await taskRows.evaluateAll(rows => rows.map(row => [
    row.querySelector('a')?.textContent, row.querySelectorAll('[data-dependency-lock]').length,
  ]).sort((left, right) => String(left[0]).localeCompare(String(right[0]), 'zh-CN')))

  await page.goto(service.url + '/goals')
  await lock.waitFor()
  const proof = await preview('/tasks/' + prereq, 0)
  await data('POST', '/tasks/' + prereq + '/complete', { baseVersion: 0, previewBasis: proof.previewBasis })
  await lock.waitFor({ state: 'hidden', timeout: 12_000 })
  const after = summaries(await list())
  expect(snapshot({ cards, focus, hover, mixedRows, horizontalOverflow, after })).toMatchSnapshot('goal-dependency-lock-browser.json')
})

test('目标依赖汇总读取缺失时显示错误并可重试', async ({ page, service }) => {
  const { createGoal } = await goalTestSession(page, service)
  await createGoal({ name: '依赖读取重试' })
  const goalRequest = (url: URL) => url.pathname === '/api/goals' && url.searchParams.has('includeDependencyBlockers')
  const unexpanded = await page.request.get(service.url + '/api/goals', { headers: { 'Sec-Fetch-Site': 'same-origin' } })
  if (!unexpanded.ok()) throw new Error('读取未展开的目标列表失败 ' + unexpanded.status())
  await page.route(goalRequest, route => route.fulfill({ response: unexpanded }))
  await page.goto(service.url + '/goals')
  const area = page.getByRole('region', { name: '目标列表', exact: true })
  const error = area.getByText('服务未返回目标的依赖锁定信息。', { exact: true })
  await error.waitFor()
  const before = [await error.innerText(), await area.getByRole('listitem').count()]
  await page.unroute(goalRequest)
  await area.getByRole('button', { name: '重新读取', exact: true }).click()
  const found = area.getByRole('link', { name: '依赖读取重试', exact: true })
  await found.waitFor()
  expect(snapshot({ before, after: [await error.count(), await found.innerText()] })).toMatchSnapshot('goal-dependency-lock-retry.json')
})
