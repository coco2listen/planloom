import { expect, type Locator, type Page, type TestInfo } from '@playwright/test'
import type { GoalDetail, GoalList } from '../src/features/goal/types/goal'
import { goalTestSession } from './goal-detail-fixture'
import { test } from './isolated-server'

test.use({ initialClock: '2026-11-20T11:30:00Z' })

const stage = '项目实践'
const milestoneName = '完成订单服务'
const documentCondition = '提交项目文档'
const serviceCondition = '核心路径单元测试覆盖率不低于 80%'
const taskName = '编写订单服务单元测试'

async function fixture(page: Page, service: Parameters<typeof goalTestSession>[1]) {
  const { createGoal, createTask, data, mcp } = await goalTestSession(page, service)
  const created = await createGoal({
    name: 'Java 后端',
    phases: [{ clientRef: 'project', name: stage, exitConditions: [
      { content: documentCondition },
      { content: milestoneName, referencedMilestoneRef: 'order' },
    ] }],
    milestones: [{ clientRef: 'order', name: milestoneName, phaseRef: 'project', conditions: [{ content: serviceCondition }] }],
  })
  const path = '/goals/' + created.goal.goal.goalId
  const [phase] = created.goal.phases as GoalDetail['phases']
  const proposal = await data('POST', path + '/phase-switches', {
    baseVersion: created.goal.goal.version, completePhaseIds: [], startPhaseIds: [phase.phaseId],
  }, mcp)
  await data('POST', '/pending-changes/' + proposal.pendingChangeId + '/confirm')
  const taskPath = '/tasks/' + await createTask({ name: taskName })
  const preview = await data('POST', taskPath + '/complete/preview', { baseVersion: 0 })
  await data('POST', taskPath + '/complete', { baseVersion: 0, previewBasis: preview.previewBasis })
  await page.goto(service.url + path)
  return { path, data }
}

function row(within: Locator, label: string) {
  return within.getByRole('listitem').filter({ hasText: label })
}

async function capture(page: Page, info: TestInfo, board: string) {
  await page.evaluate(() => document.fonts.ready)
  const path = info.outputPath(board + '.png')
  await page.screenshot({ path, animations: 'disabled' })
  await info.attach(board, { path, contentType: 'image/png' })
}

async function overflow(panel: Locator) {
  return panel.evaluate(node => ({
    page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    panel: node.scrollWidth - node.clientWidth,
  }))
}

test('阶段直接证明在同一面板记录、查看和撤回，引用条件保留里程碑入口', async ({ page, service }, info) => {
  await fixture(page, service)
  await page.getByRole('button', { name: /^项目实践，/ }).click()
  const panel = page.getByRole('dialog')
  const before = await panel.elementHandle()
  const direct = () => row(panel, documentCondition)
  const referenced = () => row(panel, milestoneName).filter({ has: page.getByRole('button', { name: '查看里程碑' }) })
  const related = await referenced().innerText()
  await direct().getByRole('button', { name: '记录成果证明' }).click()
  await panel.getByRole('heading', { name: '记录成果证明', exact: true }).waitFor()
  const samePanel = await panel.evaluate((node, previous) => node === previous, before)
  const starting = await panel.getByRole('textbox').count()
  const optionalInitially = await panel.getByLabel('链接', { exact: true }).count()
  await panel.getByLabel('说明', { exact: true }).fill('已提交项目文档')
  await panel.getByRole('button', { name: '添加佐证' }).click()
  await panel.getByLabel('链接', { exact: true }).fill('https://docs.example.com/order')
  await capture(page, info, 'E20')
  await page.setViewportSize({ width: 390, height: 844 })
  const formOverflow = await overflow(panel)
  await page.setViewportSize({ width: 1440, height: 900 })
  await panel.getByRole('button', { name: '保存证明' }).click()
  await panel.getByRole('heading', { name: stage, exact: true }).waitFor()
  const afterSave = await panel.getByText('退出条件 1/2', { exact: true }).innerText()
  await direct().getByRole('button', { name: '查看证明' }).click()
  const proof = await panel.getByRole('link', { name: 'https://docs.example.com/order' }).getAttribute('href')
  await panel.getByRole('button', { name: '撤回证明' }).click()
  const withdrawal = await panel.getByText('项目实践 · 退出条件 1/2 → 0/2', { exact: true }).innerText()
  await capture(page, info, 'E13')
  await panel.getByRole('button', { name: '撤回证明' }).click()
  await panel.getByText('退出条件 0/2', { exact: true }).waitFor()
  await capture(page, info, 'E14')
  await page.setViewportSize({ width: 390, height: 844 })
  const afterWithdraw = {
    heading: await panel.getByRole('heading', { name: stage }).innerText(),
    stageStatus: await panel.getByText('进行中', { exact: true }).innerText(),
    missing: await direct().getByText('缺少成果证明').innerText(),
    focus: await page.evaluate(() => document.activeElement?.getAttribute('aria-label')),
    overflow: await overflow(panel),
  }
  expect(JSON.stringify({ related, samePanel, starting, optionalInitially, formOverflow, afterSave, proof, withdrawal, afterWithdraw }, null, 2) + '\n')
    .toMatchSnapshot('goal-redesign-stage-evidence.json')
})

test('证明齐备后确认达成，撤回保留达成，纠正后保留重记的证明和历史', async ({ page, service }, info) => {
  const { path, data } = await fixture(page, service)
  const milestone = page.getByRole('group', { name: milestoneName })
  const condition = row(milestone, serviceCondition)
  const duplicateProgress = await page.getByRole('progressbar', { name: '里程碑达成', exact: true }).count()
  const progress = async () => {
    const { items }: GoalList = await data('GET', '/goals')
    const goal = items.find(item => path === '/goals/' + item.goalId)
    if (!goal) throw new Error('目标列表未返回当前目标')
    const { done, total } = goal.milestones
    return done + ' / ' + total
  }
  const form = page.getByRole('dialog', { name: '记录成果证明' })
  const route = page.getByRole('button', { name: /^项目实践，/ })
  const confirm = milestone.getByRole('button', { name: '确认达成', exact: true })
  const initial = { buttonDisabled: await confirm.isDisabled(), reason: await milestone.getByText('1 条成果条件缺少证明').innerText() }
  await condition.getByRole('button', { name: '记录成果证明' }).click()
  await form.getByLabel('说明', { exact: true }).fill('覆盖率报告 86%。')
  await capture(page, info, 'E8')
  await form.getByRole('button', { name: '添加佐证' }).click()
  await form.getByLabel('链接', { exact: true }).fill('https://ci.example.com/order/coverage')
  await form.getByLabel('本地路径', { exact: true }).fill('coverage/index.html')
  await form.getByLabel('引用已完成任务', { exact: true }).selectOption({ label: taskName })
  await capture(page, info, 'E9')
  await form.getByRole('button', { name: '保存证明' }).click()
  await condition.getByRole('button', { name: '查看证明' }).waitFor()
  await capture(page, info, 'E11')
  const beforeAchieve = { buttonEnabled: await confirm.isEnabled(), progress: await progress(), route: await route.getAttribute('aria-label') }
  await condition.getByRole('button', { name: '查看证明' }).click()
  const proof = page.getByRole('dialog', { name: '成果证明', exact: true })
  await proof.getByRole('button', { name: '重新记录' }).click()
  const edit = page.getByRole('dialog', { name: '重新记录成果证明' })
  const prefilled = {
    description: await edit.getByLabel('说明', { exact: true }).inputValue(),
    link: await edit.getByLabel('链接', { exact: true }).inputValue(),
    path: await edit.getByLabel('本地路径', { exact: true }).inputValue(),
    task: await edit.getByLabel('引用已完成任务', { exact: true }).locator('option:checked').innerText(),
  }
  await capture(page, info, 'E10')
  await edit.getByRole('button', { name: '取消' }).click()
  await proof.getByRole('button', { name: '返回' }).click()
  await confirm.click()
  const achieving = page.getByRole('dialog', { name: '确认达成「完成订单服务」？' })
  const achieveImpact = await achieving.getByText('项目实践 · 满足的退出条件 0/2 → 1/2').innerText()
  await capture(page, info, 'S1')
  await achieving.getByRole('button', { name: '确认达成', exact: true }).click()
  await milestone.getByText('已达成', { exact: true }).waitFor()

  await condition.getByRole('button', { name: '查看证明' }).click()
  await proof.getByRole('button', { name: '撤回证明' }).click()
  const withdrawing = page.getByRole('alertdialog')
  await capture(page, info, 'E12')
  await withdrawing.getByRole('button', { name: '撤回证明' }).click()
  await condition.getByText('缺少成果证明').waitFor()
  const afterWithdraw = {
    status: await milestone.getByText('已达成', { exact: true }).innerText(),
    problem: await milestone.getByText('当前证明存在问题；已达成状态不会自动撤销').innerText(),
    progress: await progress(),
    route: await route.getAttribute('aria-label'),
  }
  await capture(page, info, 'E19')
  await condition.getByRole('button', { name: '记录成果证明' }).click()
  await form.getByLabel('说明', { exact: true }).fill('补记新的覆盖率报告。')
  await form.getByRole('button', { name: '保存证明' }).click()
  await condition.getByRole('button', { name: '查看证明' }).waitFor()

  await milestone.getByRole('button', { name: /更多操作/ }).click()
  await page.getByRole('menuitem', { name: '纠正达成' }).click()
  const correcting = page.getByRole('dialog', { name: '纠正「完成订单服务」的达成？' })
  const correctImpact = await correcting.getByText('项目实践 · 满足的退出条件 1/2 → 0/2').innerText()
  await capture(page, info, 'S3')
  await correcting.getByRole('button', { name: '纠正达成', exact: true }).click()
  await confirm.waitFor()
  const afterCorrection = {
    status: await milestone.getByText('未达成', { exact: true }).textContent(),
    progress: await progress(),
    route: await route.getAttribute('aria-label'),
  }
  await capture(page, info, 'S4')
  await condition.getByRole('button', { name: '查看证明' }).click()
  const retained = await proof.getByText('补记新的覆盖率报告。', { exact: true }).innerText()
  await proof.getByRole('button', { name: '返回' }).click()
  await page.getByRole('button', { name: '变更历史', exact: true }).click()
  const history = page.getByRole('dialog', { name: '变更历史' })
  const events = []
  for (const title of ['纠正里程碑达成「完成订单服务」', '确认里程碑达成「完成订单服务」', '撤回成果证明「核心路径单元测试覆盖率不低于 80%」']) {
    const entry = history.getByRole('listitem').filter({ has: page.getByText(title, { exact: true }) }).first()
    await entry.waitFor()
    events.push({ title: await entry.getByText(title, { exact: true }).innerText(), source: await entry.getByText('Web', { exact: true }).innerText() })
  }
  expect(JSON.stringify({ duplicateProgress, initial, beforeAchieve, prefilled, achieveImpact, afterWithdraw, correctImpact, afterCorrection, retained, events }, null, 2) + '\n')
    .toMatchSnapshot('goal-redesign-milestone-evidence.json')
})
