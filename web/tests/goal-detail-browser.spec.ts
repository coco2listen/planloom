import { expect } from '@playwright/test'
import { goalTestSession, seedGoalDetailBoard } from './goal-detail-fixture'
import { test } from './isolated-server'
import { designEvidence } from './visual-evidence'

test.use({ initialClock: '2026-10-29T13:30:00Z' })

test('目标详情先显示实际进展和本月投入占比', async ({ page, service }, info) => {
  const { goalId, createTask } = await seedGoalDetailBoard(page, service)
  await createTask({ name: '整理系统设计笔记', attributions: [{ goalId }] })
  await createTask({ name: '练习线上故障排查', attributions: [{ goalId }] })
  await page.goto(service.url + '/goals/' + goalId)
  await page.getByRole('heading', { name: 'Java 后端', exact: true }).waitFor()
  const progress = page.getByRole('region', { name: '目标进展' })
  const observed = await progress.getByRole('progressbar').evaluateAll(elements => elements.map(element => ({
    label: element.getAttribute('aria-label'),
    value: element.getAttribute('aria-valuetext'),
    position: Number(element.getAttribute('aria-valuenow')),
  })))
  expect(JSON.stringify(observed, null, 2) + '\n').toMatchSnapshot('goal-detail-progress.json')

  const layout = []
  for (const { board, width, height } of [
    { board: 'goal-detail-D1', width: 1440, height: 900 },
    { board: 'goal-detail-D25', width: 1366, height: 768 },
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => document.fonts.ready)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    const screenshot = await page.screenshot({ animations: 'disabled' })
    await designEvidence(info, board, width, screenshot, 56)
    layout.push({ width, overflow })
  }
  expect(JSON.stringify(layout, null, 2) + '\n').toMatchSnapshot('goal-detail-overflow.json')

  await page.setViewportSize({ width: 390, height: 844 })
  const phaseTrigger = page.getByRole('button', { name: /^求职冲刺，/ })
  await phaseTrigger.focus()
  await page.keyboard.press('Enter')
  const panel = page.getByRole('dialog', { name: '求职冲刺' })
  const mobile = await panel.evaluate(node => ({
    heading: node.querySelector('h2')?.textContent,
    pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    panelOverflow: node.scrollWidth - node.clientWidth,
  }))
  await page.keyboard.press('Escape')
  await panel.waitFor({ state: 'hidden' })
  await phaseTrigger.and(page.locator(':focus')).waitFor()
  const navigation = page.getByRole('navigation', { name: '主导航' })
  await navigation.getByRole('link', { name: '统计' }).focus()
  const navigationFocus = await page.evaluate(() => document.activeElement?.textContent)
  expect(JSON.stringify({ ...mobile, navigationFocus }, null, 2) + '\n').toMatchSnapshot('goal-detail-mobile.json')
})

test('阶段路线从分支汇合，并能从退出条件定位里程碑', async ({ page, service }, info) => {
  const { goalId } = await seedGoalDetailBoard(page, service)
  await page.goto(service.url + '/goals/' + goalId)
  const phase = page.getByRole('button', { name: /项目实践/ })
  await phase.click()
  const panel = page.getByRole('dialog', { name: '项目实践' })
  await panel.waitFor()
  const panelText = await panel.getByText('基础 · 已完成', { exact: true }).textContent()
  const nextText = await panel.getByText('求职冲刺 · 未开始', { exact: true }).textContent()
  await designEvidence(info, 'goal-detail-D11', 1440, await page.screenshot({ animations: 'disabled' }), 56)
  await page.keyboard.press('Escape')
  await panel.waitFor({ state: 'hidden' })
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  const restored = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))
  await phase.click()
  await panel.getByRole('button', { name: '查看里程碑' }).click()
  await panel.waitFor({ state: 'hidden' })
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  const milestone = await page.evaluate(() => ({
    name: document.activeElement?.textContent?.trim(),
    expanded: document.activeElement?.getAttribute('aria-expanded'),
  }))
  const route = page.getByRole('region', { name: '阶段路线' })
  const nodes = await route.getByRole('button', { name: /，(?:退出条件|未设置退出条件)/ }).evaluateAll(elements => elements.map(element => ({
    label: element.getAttribute('aria-label'),
    description: element.getAttribute('aria-description'),
  })))
  const unassigned = page.getByRole('button', { name: '完成 50 道 MySQL 面试题', exact: true })
  await unassigned.click()
  const independent = await page.getByText('未归入阶段', { exact: true }).textContent()
  expect(JSON.stringify({ nodes, panelText, nextText, restored, milestone, independent }, null, 2) + '\n')
    .toMatchSnapshot('goal-detail-phase.json')
})

test('空路线省略缺失指标，保留已有关联任务的 0 完成进度', async ({ page, service }, info) => {
  const { createGoal, createTask } = await goalTestSession(page, service)
  const goalId = (await createGoal({ name: '数据库专项', priority: 'LOW' })).goal.goal.goalId
  const url = service.url + '/goals/' + goalId
  await page.goto(url)
  await page.getByRole('heading', { name: '数据库专项' }).waitFor()
  const zeroTasks = await page.getByRole('region', { name: '目标进展' }).getByRole('progressbar').count()

  await createTask({ name: '梳理索引机制', attributions: [{ goalId }] })
  await createTask({ name: '复习事务隔离', attributions: [{ goalId }] })
  await page.reload()
  const route = await page.getByRole('heading', { name: '阶段路线与里程碑' }).textContent()
  const empty = await page.getByText('尚未规划阶段或里程碑').textContent()
  const taskBars = await page.getByRole('progressbar').evaluateAll(elements => elements.map(element => ({
    label: element.getAttribute('aria-label'),
    value: element.getAttribute('aria-valuetext'),
    percent: Number(element.getAttribute('aria-valuenow')),
  })))
  const properties = await page.getByRole('button', { name: '目标属性', exact: true }).textContent()
  await info.attach('空路线与任务进度', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' })
  expect(JSON.stringify({ zeroTasks, route, empty, taskBars, properties }, null, 2) + '\n')
    .toMatchSnapshot('goal-detail-empty-route.json')
})

test('目标属性与变更历史按需打开，并保留渠道和前后值', async ({ page, service }) => {
  const { createGoal, data } = await goalTestSession(page, service)
  const created = await createGoal({
    name: '数据库专项', description: '补全数据库原理', priority: 'LOW', deadlineDate: '2027-02-28',
  })
  const path = '/goals/' + created.goal.goal.goalId
  await data('PATCH', path, { baseVersion: created.goal.goal.version, deadlineDate: '2027-03-31' })
  await page.goto(service.url + path)
  await page.getByRole('heading', { name: '数据库专项' }).waitFor()
  const description = page.getByText('补全数据库原理', { exact: true })
  const hiddenBeforeOpening = !(await description.isVisible())
  const attributes = page.getByRole('button', { name: '目标属性', exact: true })
  await attributes.click()
  const expandedDescription = await description.textContent()
  await page.getByRole('button', { name: '收起属性' }).click()
  const collapsed = await attributes.getAttribute('aria-expanded')

  const trigger = page.getByRole('button', { name: '变更历史', exact: true })
  await trigger.click()
  const history = page.getByRole('dialog', { name: '变更历史' })
  const difference = await history.getByText(/2027-02-28.*2027-03-31/).textContent()
  const channels = await history.getByText(/^(Web|AI 经 MCP)$/).allTextContents()
  await page.keyboard.press('Escape')
  await history.waitFor({ state: 'hidden' })
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  const focused = await page.evaluate(() => document.activeElement?.textContent)
  expect(JSON.stringify({ hiddenBeforeOpening, expandedDescription, collapsed, difference, channels, focused }, null, 2) + '\n')
    .toMatchSnapshot('goal-detail-disclosures.json')
})

test('未找到目标仍可重新读取并返回目标列表', async ({ page, service }) => {
  await goalTestSession(page, service)
  const path = '/goals/590123431111111111'
  await page.goto(service.url + path)
  const heading = await page.getByRole('heading', { name: '未找到目标' }).textContent()
  const retried = page.waitForResponse(response => new URL(response.url()).pathname === '/api' + path)
  await page.getByRole('button', { name: '重新读取' }).click()
  const status = (await retried).status()
  await page.getByRole('link', { name: '返回目标列表' }).click()
  await page.waitForURL('**/goals')
  expect(JSON.stringify({ heading, status, returnedPath: new URL(page.url()).pathname }, null, 2) + '\n')
    .toMatchSnapshot('goal-detail-not-found.json')
})
