import { expect } from '@playwright/test'
import type { GoalDetail, GoalList } from '../src/features/goal/types/goal'
import { goalTestSession, seedGoalDetailBoard } from './goal-detail-fixture'
import { test } from './isolated-server'

test.use({ initialClock: '2026-10-29T13:30:00Z' })

test('目标详情保留本月投入，标题与菜单同区且没有重复进度或截止', async ({ page, service }, info) => {
  const { goalId, createTask } = await seedGoalDetailBoard(page, service)
  await createTask({ name: '整理系统设计笔记', attributions: [{ goalId }] })
  await createTask({ name: '练习线上故障排查', attributions: [{ goalId }] })
  await page.goto(service.url + '/goals/' + goalId)
  await page.getByRole('heading', { name: 'Java 后端', exact: true }).waitFor()
  const heading = page.getByRole('heading', { name: 'Java 后端', exact: true })
  const menu = page.getByRole('button', { name: '目标更多操作', exact: true })
  const attributes = page.getByRole('region', { name: '目标属性', exact: true })
  await attributes.getByRole('heading', { name: '目标属性', exact: true }).waitFor()
  const investment = attributes.getByRole('progressbar', { name: '本月投入占比', exact: true })
  const reply = await page.request.get(service.url + '/api/goals', {
    headers: { Authorization: 'Bearer ' + await service.mcpToken() },
  })
  if (!reply.ok()) throw new Error(await reply.text())
  const { data: { items } }: { data: GoalList } = await reply.json()
  const goal = items.find(item => item.goalId === goalId)
  if (!goal) throw new Error('目标列表未返回当前目标')
  const observed = {
    investment: await investment.evaluate(node => ({
      value: node.getAttribute('aria-valuetext'),
      position: Number(node.getAttribute('aria-valuenow')),
    })),
    duplicateProgress: await page.getByRole('progressbar', { name: /任务完成|里程碑达成/ }).count(),
    duplicateDeadline: await page.locator('.goal-detail-heading time').count(),
    listProgress: { milestones: goal.milestones, tasks: goal.tasks },
  }
  expect(JSON.stringify(observed, null, 2) + '\n').toMatchSnapshot('goal-detail-progress.json')

  const layout = []
  for (const { width, height } of [
    { width: 1440, height: 900 },
    { width: 1366, height: 768 },
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => document.fonts.ready)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    const title = (await heading.boundingBox())!
    const more = (await menu.boundingBox())!
    await info.attach('目标详情-' + width, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' })
    layout.push({
      width, overflow,
      titleAndMenuAligned: title.x + title.width <= more.x && Math.abs(title.y - more.y) < 4,
    })
  }
  expect(JSON.stringify(layout, null, 2) + '\n').toMatchSnapshot('goal-detail-overflow.json')

  await page.setViewportSize({ width: 390, height: 844 })
  const phaseTrigger = page.getByRole('button', { name: /^求职冲刺，/ })
  const route = page.locator('.goal-phase-scroll')
  const routeHint = page.getByText('横向滚动查看完整阶段路线')
  await routeHint.waitFor()
  const graph = { hint: await routeHint.innerText(), keyboardTarget: await route.getAttribute('tabindex'),
    edges: await route.locator('.goal-phase-edges path[marker-end]').count() }
  await page.screenshot({ path: info.outputPath('phase-route-390-start.png'), animations: 'disabled' })
  await phaseTrigger.focus()
  await page.keyboard.press('Enter')
  const panel = page.getByRole('dialog', { name: '求职冲刺' })
  const mobile = await panel.evaluate(node => ({
    heading: node.querySelector('h2')?.textContent,
    pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    panelOverflow: node.scrollWidth - node.clientWidth,
  }))
  await page.screenshot({ path: info.outputPath('phase-route-390-end.png'), animations: 'disabled' })
  await page.keyboard.press('Escape')
  await panel.waitFor({ state: 'hidden' })
  await phaseTrigger.and(page.locator(':focus')).waitFor()
  const navigation = page.getByRole('navigation', { name: '主导航' })
  await navigation.getByRole('link', { name: '统计' }).focus()
  const navigationFocus = await page.evaluate(() => document.activeElement?.textContent)
  expect(JSON.stringify({ ...mobile, navigationFocus, graph }, null, 2) + '\n').toMatchSnapshot('goal-detail-mobile.json')
})

test('阶段路线从分支汇合，并能从退出条件定位里程碑', async ({ page, service }, info) => {
  const { goalId } = await seedGoalDetailBoard(page, service)
  await page.goto(service.url + '/goals/' + goalId)
  const phase = page.getByRole('button', { name: /项目实践/ })
  await phase.click()
  const panel = page.getByRole('dialog', { name: '项目实践' })
  await panel.waitFor()
  const motion = () => panel.evaluate(node => {
    const style = getComputedStyle(node)
    return { x: style.getPropertyValue('--surface-x').trim(), scale: style.getPropertyValue('--surface-scale').trim(),
      duration: style.transitionDuration }
  })
  const desktopMotion = await motion()
  const panelText = await panel.getByText('基础 · 已完成', { exact: true }).textContent()
  const nextText = await panel.getByText('求职冲刺 · 未开始', { exact: true }).textContent()
  await info.attach('阶段路线面板', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' })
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
  await page.setViewportSize({ width: 390, height: 844 })
  await phase.click()
  const narrowMotion = await motion()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const reducedMotion = await panel.evaluate(node => getComputedStyle(node).transitionDuration)
  await page.keyboard.press('Escape')
  await phase.and(page.locator(':focus')).waitFor()
  expect(JSON.stringify({ nodes, panelText, nextText, restored, milestone, independent,
    desktopMotion, narrowMotion, reducedMotion }, null, 2) + '\n')
    .toMatchSnapshot('goal-detail-phase.json')
})

test('空路线及重复进度不显示，新增任务后关联任务仍可进入', async ({ page, service }, info) => {
  const { createGoal, createTask, data } = await goalTestSession(page, service)
  const goalId = (await createGoal({ name: '数据库专项', priority: 'LOW' })).goal.goal.goalId
  const path = '/goals/' + goalId
  const url = service.url + path
  await page.goto(url)
  await page.getByRole('heading', { name: '数据库专项' }).waitFor()
  const area = page.getByRole('region', { name: '关联任务', exact: true })
  const route = page.getByRole('region', { name: '目标路线', exact: true })
  const taskProgress = async () => ((await data('GET', path)) as GoalDetail).progress.tasks
  const before = {
    empty: await area.getByText('暂无关联任务', { exact: true }).textContent(),
    route: await route.count(),
    duplicateProgress: await page.getByRole('progressbar').count(),
    taskProgress: await taskProgress(),
  }

  await createTask({ name: '梳理索引机制', attributions: [{ goalId }] })
  await createTask({ name: '复习事务隔离', attributions: [{ goalId }] })
  await page.reload()
  await area.getByRole('list').waitFor()
  const after = {
    taskLinks: await area.getByRole('link').allTextContents(),
    todo: await area.getByRole('img', { name: '待办', exact: true }).count(),
    route: await route.count(),
    duplicateProgress: await page.getByRole('progressbar').count(),
    taskProgress: await taskProgress(),
    properties: await page.getByRole('heading', { name: '目标属性', exact: true }).textContent(),
  }
  await info.attach('空路线与关联任务', { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' })
  expect(JSON.stringify({ before, after }, null, 2) + '\n').toMatchSnapshot('goal-detail-empty-route.json')
})

test('目标属性持续可读，变更历史按需打开并保留渠道和前后值', async ({ page, service }) => {
  const { createGoal, data } = await goalTestSession(page, service)
  const created = await createGoal({
    name: '数据库专项', description: '补全数据库原理', currentLevel: '已掌握数据库索引基础', priority: 'LOW', deadlineDate: '2027-02-28',
  })
  const path = '/goals/' + created.goal.goal.goalId
  await data('PATCH', path, { baseVersion: created.goal.goal.version, deadlineDate: '2027-03-31' })
  await page.goto(service.url + path)
  await page.getByRole('heading', { name: '数据库专项' }).waitFor()
  const summary = page.getByRole('region', { name: '说明与成果验收', exact: true })
  const description = summary.getByText('补全数据库原理', { exact: true })
  await description.waitFor()
  const attributes = page.getByRole('region', { name: '目标属性', exact: true })
  await attributes.getByRole('heading', { name: '目标属性', exact: true }).waitFor()
  const currentLevel = attributes.getByText('已掌握数据库索引基础', { exact: true })
  const edit = attributes.getByRole('button', { name: '编辑目标属性', exact: true })
  const properties = {
    currentLevel: await currentLevel.innerText(),
    currentLevelVisible: await currentLevel.isVisible(),
    editVisible: await edit.isVisible(),
    summaryDescriptionCount: await page.getByText('补全数据库原理', { exact: true }).count(),
    propertyToggleCount: await attributes.getByRole('button', { name: /^(目标属性|收起属性)$/ }).count(),
  }

  const trigger = page.getByRole('button', { name: '变更历史', exact: true })
  await trigger.click()
  const history = page.getByRole('dialog', { name: '变更历史' })
  const difference = await history.getByText(/2027-02-28.*2027-03-31/).textContent()
  const channels = await history.getByText(/^(Web|AI 经 MCP)$/).allTextContents()
  await page.keyboard.press('Escape')
  await history.waitFor({ state: 'hidden' })
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  const focused = await page.evaluate(() => document.activeElement?.textContent)
  expect(JSON.stringify({ properties, difference, channels, focused }, null, 2) + '\n')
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
