import { readFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { expect } from '@playwright/test'
import { test } from './isolated-server'
import { goalTestSession, seedGoalDetailBoard } from './goal-detail-fixture'
import { designEvidence, variantEvidence } from './visual-evidence'

test.use({ initialClock: '2026-10-29T13:30:00Z' })

function outcome({ status, body }: Awaited<ReturnType<Awaited<ReturnType<typeof goalTestSession>>['request']>>) {
  return [status, body.code, body.data?.status ?? null]
}

test('目标完成按实际影响复验范围，保留下级状态和待确认变更', async ({ page, service }) => {
  await service.setClock('2026-11-19T04:00:00Z')
  const { request, data, mcp, createGoal, createTask, preview, complete } = await goalTestSession(page, service)
  const created = await createGoal({
    name: 'Java 后端',
    phases: [{ clientRef: 'practice', name: '项目实践' }],
    milestones: [{ clientRef: 'order', name: '完成订单服务', phaseRef: 'practice', expectedDate: '2026-12-02',
      conditions: [{ content: '提交订单服务的测试报告' }] }],
  })
  const goalId = created.goal.goal.goalId
  const milestoneId = created.idMappings.find((entry: { clientRef: string }) => entry.clientRef === 'order').id
  const phaseId = created.idMappings.find((entry: { clientRef: string }) => entry.clientRef === 'practice').id
  const path = '/goals/' + goalId
  const task = (id: string) => '/tasks/' + id
  const related = [{ goalId, milestoneId }]
  const first = await createTask({ name: '编写订单服务单元测试', attributions: related })
  const cancelled = await createTask({ name: '整理淘汰方案', attributions: [{ goalId }] })
  const secondGoal = (await createGoal({ name: '工程训练' })).goal.goal.goalId
  const retained = await createTask({ name: '整理面试笔记', attributions: [...related, { goalId: secondGoal }] })
  const child = await createTask({ name: '二叉树遍历', parentTaskId: retained })
  const proposal = await data('POST', path + '/phase-switches', { baseVersion: 0, startPhaseIds: [phaseId], completePhaseIds: [] }, mcp)
  await data('POST', '/pending-changes/' + proposal.pendingChangeId + '/confirm')
  const delay = await data('PATCH', '/milestones/' + milestoneId, { baseVersion: 0, expectedDate: '2026-12-08' }, mcp)
  const readGoal = () => data('GET', path)
  const version = (await readGoal()).goal.version as number
  const db = new DatabaseSync((await service.readWorkspace()).database.path, { readOnly: true })
  const counts = () => db.prepare('SELECT (SELECT count(*) FROM operation_record) AS operations, (SELECT count(*) FROM field_revision) AS revisions').get()!
  const before = counts()
  const firstPreview = await preview(path, version)
  const after = counts()
  const completeFirst = await preview(task(first), 0)
  await data('POST', task(first) + '/complete', { baseVersion: 0, previewBasis: completeFirst.previewBasis })
  const reject = async (base: number, basis: string) =>
    [outcome(await complete(path, base, basis)), (await readGoal()).goal.status]
  const staleCompleted = await reject(version, firstPreview.previewBasis)
  const secondPreview = await preview(path, version)
  await data('POST', task(cancelled) + '/cancel', { baseVersion: 0 })
  const staleCancelled = await reject(version, secondPreview.previewBasis)
  const thirdPreview = await preview(path, version)
  const extra = await createTask({ name: '新增归属事项', attributions: [{ goalId }] })
  const staleAdded = await reject(version, thirdPreview.previewBasis)
  const fourthPreview = await preview(path, version)
  await data('PUT', task(extra) + '/attributions', { baseVersion: 0, attributions: [] }, mcp)
  const staleRemoved = await reject(version, fourthPreview.previewBasis)
  const fifthPreview = await preview(path, version)
  await data('PATCH', path, { baseVersion: version, description: '更新目标说明' })
  const staleTarget = await reject(version, fifthPreview.previewBasis)
  const staleTargetWithCurrentVersion = await reject(version + 1, fifthPreview.previewBasis)

  await data('POST', task(first) + '/archive', { baseVersion: 1 })
  await data('POST', task(cancelled) + '/archive', { baseVersion: 1 })
  const pause = await data('POST', path + '/pause/preview', { baseVersion: version + 1 })
  const paused = await data('POST', path + '/pause', { baseVersion: version + 1, previewBasis: pause.previewBasis })
  const current = paused.goal.version
  const valid = await preview(path, current)
  await data('PATCH', task(retained) + '/details', { baseVersion: 0, estimatedMinutes: 45 })
  const estimatedMinutes = (await data('GET', task(retained))).task.estimatedMinutes
  const confirmed = await complete(path, current, valid.previewBasis, 'confirm-goal')
  const completed = await readGoal()
  const archived = await data('POST', path + '/archive', { baseVersion: completed.goal.version })
  const blocked = await request('POST', path + '/undo-completion', { baseVersion: archived.version })
  const unarchived = await data('POST', path + '/unarchive', { baseVersion: archived.version })
  const undone = await data('POST', path + '/undo-completion', { baseVersion: unarchived.version })
  const replay = await complete(path, current, valid.previewBasis, 'confirm-goal')
  const revisions = db.prepare(`SELECT o.operation_type AS operation, f.old_value AS before, f.new_value AS after
    FROM field_revision f JOIN operation_record o ON o.id = f.operation_id
    WHERE o.operation_type IN ('COMPLETE_GOAL','UNDO_GOAL_COMPLETION') ORDER BY o.id`).all()
  db.close()
  const observed = {
    preview: {
      openMilestones: firstPreview.openMilestones.map(item => item.name),
      activePhases: firstPreview.activePhases.map(item => item.name),
      todoTasks: firstPreview.todoTasks.map(item => item.name),
      operationDelta: Number(after.operations) - Number(before.operations),
      revisionDelta: Number(after.revisions) - Number(before.revisions),
    },
    stale: { completed: staleCompleted, cancelled: staleCancelled, added: staleAdded, removed: staleRemoved,
      target: staleTarget, targetWithCurrentVersion: staleTargetWithCurrentVersion },
    complete: { estimatedMinutes, response: outcome(confirmed) },
    lowerStates: [completed.phases[0].status, completed.milestones[0].status,
      completed.milestones[0].evidenceSummary,
      (await data('GET', task(retained))).task.status, (await data('GET', task(child))).task.status,
      (await data('GET', '/pending-changes/' + delay.pendingChange.pendingChangeId)).status],
    progress: [completed.progress.tasks, (await data('GET', '/goals/' + secondGoal)).progress.tasks],
    archived: [archived.allowedActions, outcome(blocked)],
    undo: [undone.status, (await readGoal()).goal.status],
    replay: outcome(replay),
    revisions,
  }
  expect(JSON.stringify(observed, null, 2) + '\n').toMatchSnapshot('goal-completion-http.json')
})

test('完成、预览与撤销入口仅接收 Web 凭据', async ({ page, service }) => {
  await service.setClock('2026-11-19T04:00:00Z')
  const { request, mcp, web, createGoal, preview, complete } = await goalTestSession(page, service)
  const path = '/goals/' + (await createGoal({ name: '确认渠道' })).goal.goal.goalId
  const previewBasis = (await preview(path, 0)).previewBasis
  const channels = []
  for (const [action, body] of [
    ['complete/preview', { baseVersion: 0 }],
    ['complete', { baseVersion: 0, previewBasis }],
    ['undo-completion', { baseVersion: 1 }],
  ] as const) {
    const entries = []
    for (const headers of [mcp, { Authorization: 'Bearer invalid' }, {}, { Origin: service.url, 'Sec-Fetch-Site': 'same-origin' }]) {
      entries.push(outcome(await request('POST', path + '/' + action, body, headers)).slice(0, 2))
    }
    channels.push([action, ...entries])
  }
  const confirmed = await complete(path, 0, previewBasis)
  const undone = await request('POST', path + '/undo-completion', { baseVersion: 1 }, web)
  expect(JSON.stringify({ channels, confirmed: outcome(confirmed), undone: outcome(undone) }, null, 2) + '\n')
    .toMatchSnapshot('goal-completion-channels.json')
})

const viewports = [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]
const formalPixelLimit = 7_000

test('没有未结束的关联对象时只需核对完成标准', async ({ page, service }) => {
  const { createGoal } = await goalTestSession(page, service)
  const { goalId } = (await createGoal({ name: '值班交接', completionCriteria: '交接清单逐项复核' })).goal.goal
  await page.goto(service.url + '/goals/' + goalId)
  await page.getByRole('button', { name: '目标更多操作' }).click()
  await page.getByRole('menuitem', { name: '确认目标完成' }).click()
  const dialog = page.getByRole('dialog', { name: '确认完成「值班交接」？' })
  await dialog.getByRole('button', { name: '确认完成' }).click({ trial: true })
  await expect((await dialog.innerText()).replace(/\n+/g, '\n') + '\n').toMatchSnapshot('goal-completion-compact.txt')
})

test('目标详情展开完成预览、提示过期、重新确认并撤销', async ({ page, service }, info) => {
  const { goalPath, createTask, goalId } = await seedGoalDetailBoard(page, service)

  await page.goto(service.url + goalPath)
  const header = page.locator('.goal-detail-heading')
  const trigger = header.getByRole('button', { name: '确认目标完成', exact: true })
  await trigger.waitFor()
  const dialog = page.getByRole('dialog', { name: '确认完成「Java 后端」？' })
  const layout: { variant: string; width: number; overflow: number[] }[] = []
  const formal: { variant: string; width: number; withinTolerance: boolean }[] = []
  async function measure(variant: string) {
    for (const viewport of viewports) {
      await page.setViewportSize(viewport)
      await page.evaluate(() => document.fonts.ready.then(() => undefined))
      const overflow = await page.evaluate(() => [document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ...Array.from(document.querySelectorAll('[role="dialog"]')).map(node => node.scrollWidth - node.clientWidth)])
      layout.push({ variant, width: viewport.width, overflow })
      const screenshot = await page.screenshot({ animations: 'disabled' })
      const folder = viewport.width === 1440 ? 'formal' : 'narrow-formal'
      const reference = new URL('../../.scratch/planloom-figma-ia/assets/review/' + folder + '/goal-detail_变体_' + variant + '.png', import.meta.url)
      const result = variant === '默认' ? await designEvidence(info, 'goal-detail', viewport.width, screenshot, 56)
        : await variantEvidence(info, variant + '-' + viewport.width, screenshot, await readFile(reference), { top: 56 })
      formal.push({ variant, width: viewport.width, withinTolerance: result.differingPixels <= formalPixelLimit })
      if (variant !== '默认' && process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
        const milestones = page.locator('.goal-milestone-section')
        await milestones.evaluate(node => node.style.order = '1')
        try {
          await variantEvidence(info, variant + '-' + viewport.width + '-按画板顺序',
            await page.screenshot({ animations: 'disabled' }), await readFile(reference), { top: 56 })
        } finally {
          await milestones.evaluate(node => node.style.removeProperty('order'))
        }
      }
    }
  }
  const sections = () => page.getByRole('region', { name: '目标路线' }).getByRole('heading', { level: 2 }).allTextContents()
  const sectionOrder = { active: await sections(), completed: [] as string[] }
  const route = page.getByRole('heading', { name: '阶段路线' }).locator('..')
  const phaseButtons = route.getByRole('button')
  const phasesByColumn = await phaseButtons.evaluateAll(nodes => {
    const columns = new Map<number, string[]>()
    for (const node of nodes) {
      const x = node.getBoundingClientRect().x
      const phases = columns.get(x) ?? []
      phases.push(node.querySelector('strong')?.textContent ?? '')
      columns.set(x, phases)
    }
    return [...columns.values()]
  })
  const investment = page.locator('.goal-investment-pair').locator('dd').allTextContents()
  await phaseButtons.filter({ hasText: '项目实践' }).click()
  const phaseDetail = page.getByRole('dialog', { name: '项目实践' })
  const relatedPhases = await phaseDetail.locator('section').filter({ has: page.getByRole('heading', { name: /前驱阶段|后继阶段/ }) }).allTextContents()
  await phaseDetail.getByRole('button', { name: '关闭', exact: true }).click()
  await phaseDetail.waitFor({ state: 'hidden' })
  await measure('默认')
  await trigger.click()
  await dialog.locator('.goal-lifecycle-summary').getByText('待办任务 7', { exact: true }).waitFor()
  await measure('补充A_目标完成确认')
  const collapsed = await dialog.getByRole('list').last().getByRole('listitem').allTextContents()
  await dialog.getByRole('button', { name: '查看另外 4 个任务' }).click()
  const expanded = await dialog.getByRole('list').last().getByRole('listitem').allTextContents()
  await measure('补充A_待办任务展开')
  await dialog.getByRole('button', { name: '确认完成', exact: true }).click()
  const completed = await header.getByText('已完成', { exact: true }).textContent()
  const banner = await page.getByRole('status').filter({ hasText: '确认完成' }).textContent()
  sectionOrder.completed = await sections()
  const completedControls = await header.getByRole('button').evaluateAll(buttons =>
    buttons.map(button => button.getAttribute('aria-label') ?? button.textContent))
  await measure('已完成与撤销入口')
  const undo = header.getByRole('button', { name: '撤销完成', exact: true })
  await undo.click()
  await page.getByRole('dialog', { name: '撤销「Java 后端」的完成确认？' })
    .getByRole('button', { name: '撤销完成', exact: true }).click()
  const active = await header.getByText('进行中', { exact: true }).textContent()

  await trigger.click()
  await dialog.locator('.goal-lifecycle-summary').getByText('待办任务 7', { exact: true }).waitFor()
  await createTask({ name: '新到的待办', attributions: [{ goalId }] })
  await dialog.getByRole('button', { name: '确认完成', exact: true }).click()
  const message = await dialog.getByRole('alert').textContent()
  const remainingActive = await header.getByText('进行中', { exact: true }).textContent()
  const falseSuccessCount = await page.locator('.goal-completion-banner').count()
  await dialog.getByRole('button', { name: '重新预览' }).click()
  const refreshed = await dialog.locator('.goal-lifecycle-summary').getByText('待办任务 8', { exact: true }).textContent()
  await dialog.getByRole('button', { name: '确认完成', exact: true }).click()
  const retried = await header.getByText('已完成', { exact: true }).textContent()
  await expect(JSON.stringify({ layout, sectionOrder, phasesByColumn, relatedPhases, investment: await investment, completedControls, collapsed, expanded, completed, banner, active, message, remainingActive, falseSuccessCount,
    refreshed, retried }, null, 2) + '\n').toMatchSnapshot('goal-completion-browser.json')
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    await expect(JSON.stringify(formal, null, 2) + '\n').toMatchSnapshot('goal-completion-formal.json')
  }
})
