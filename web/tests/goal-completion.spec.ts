import { readFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { expect, type Page } from '@playwright/test'
import { test } from './isolated-server'
import { designEvidence, variantEvidence } from './visual-evidence'

type CompletionPreview = {
  previewBasis: string
  openMilestones: { name: string }[]
  activePhases: { name: string }[]
  todoTasks: { name: string }[]
}

async function session(page: Page, service: { url: string; workspace: string; mcpToken(): Promise<string> }, setupDate = '2026-11-19') {
  await page.goto(service.url + '/setup')
  await page.getByLabel('业务时区', { exact: true }).fill('Asia/Shanghai')
  await page.getByLabel('位置', { exact: true }).fill(service.workspace)
  await page.getByRole('button', { name: '确认创建' }).click()
  await page.waitForURL('**/day/' + setupDate)
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')!
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) }
  let sequence = 0
  async function request(method: string, path: string, data?: object, headers: Record<string, string> = web, key = String(++sequence)) {
    const response = await page.request.fetch(service.url + '/api' + path, {
      method, headers: { ...headers, ...(key ? { 'Idempotency-Key': key } : {}) }, data,
    })
    return { status: response.status(), body: await response.json() }
  }
  async function data(method: string, path: string, body?: object, headers = web, key?: string) {
    const response = await request(method, path, body, headers, key)
    if (response.status >= 300) throw new Error(method + ' ' + path + ' ' + JSON.stringify(response))
    return response.body.data
  }
  const createGoal = async (body: object) => data('POST', '/goals', body, mcp)
  const createTask = async (body: object) => (await data('POST', '/tasks', body, mcp)).taskId as string
  const preview = async (path: string, baseVersion: number): Promise<CompletionPreview> =>
    data('POST', path + '/complete/preview', { baseVersion }, web, '')
  const complete = (path: string, baseVersion: number, previewBasis: string, key?: string) =>
    request('POST', path + '/complete', { baseVersion, previewBasis }, web, key)
  return { request, data, mcp, web, createGoal, createTask, preview, complete }
}

function outcome({ status, body }: Awaited<ReturnType<Awaited<ReturnType<typeof session>>['request']>>) {
  return [status, body.code, body.data?.status ?? null]
}

test('目标完成按实际影响复验范围，保留下级状态和待确认变更', async ({ page, service }) => {
  const { request, data, mcp, createGoal, createTask, preview, complete } = await session(page, service)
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
  const { request, mcp, web, createGoal, preview, complete } = await session(page, service)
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

test('目标详情展开完成预览、提示过期、重新确认并撤销', async ({ page, service }, info) => {
  await service.setClock('2026-11-02T13:30:00Z')
  const { data, mcp, createGoal, createTask } = await session(page, service, '2026-11-02')
  const created = await createGoal({
    name: 'Java 后端', description: '转向 Java 后端开发岗位', priority: 'HIGH', deadlineDate: '2027-02-28',
    currentLevel: '熟悉 Java 基础，做过课程项目',
    expectedOutcome: '能独立完成中等规模的 Spring Boot 服务',
    completionCriteria: '拿到至少一个 Java 后端岗位录用通知', resourceLimits: '工作日每天学习不超过 6 小时',
    phases: [
      { clientRef: 'base', name: '基础' },
      { clientRef: 'project', name: '项目实践', predecessorRefs: ['base'] },
      { clientRef: 'interview', name: '面试准备', predecessorRefs: ['base'] },
      { clientRef: 'apply', name: '求职冲刺', predecessorRefs: ['project', 'interview'] },
    ],
    milestones: [
      { clientRef: 'order', name: '完成订单服务', phaseRef: 'project', expectedDate: '2026-11-30', conditions: [
        { content: '订单创建、查询、取消接口全部实现并通过接口测试' },
        { content: '核心路径单元测试覆盖率不低于 80%' },
      ] },
      { clientRef: 'jvm', name: '掌握 JVM 内存模型', phaseRef: 'base' },
      { clientRef: 'mysql', name: '完成 50 道 MySQL 面试题', expectedDate: '2026-12-10' },
    ],
  })
  const goalId = created.goal.goal.goalId
  const goalPath = '/goals/' + goalId
  const mappedId = (ref: string) => created.idMappings.find((row: { clientRef: string }) => row.clientRef === ref).id
  const currentVersion = async () => (await data('GET', goalPath)).goal.version as number
  const changePhases = async (complete: string[], start: string[]) => {
    const baseVersion = await currentVersion()
    const proposal = await data('POST', goalPath + '/phase-switches', {
      baseVersion, completePhaseIds: complete.map(mappedId), startPhaseIds: start.map(mappedId),
    }, mcp)
    await data('POST', '/pending-changes/' + proposal.pendingChangeId + '/confirm')
  }
  await changePhases([], ['base'])
  await data('POST', '/milestones/' + mappedId('jvm') + '/achieve', { baseVersion: 0 })
  await service.setClock('2026-11-03T14:12:00Z')
  await changePhases(['base'], ['project', 'interview'])
  const orderId = mappedId('order')
  const finished = ['实现订单接口', '理解 JVM 内存布局', '练习 JVM 调试', '复习 Java 集合',
    '搭建项目脚手架', '梳理 HTTP 缓存', '复习线程池', '测量查询性能']
  for (const [index, name] of finished.entries()) {
    const taskId = await createTask({ name, attributions: [index < 2 ? { goalId, milestoneId: orderId } : { goalId }] })
    const path = '/tasks/' + taskId + '/complete'
    const preview = await data('POST', path + '/preview', { baseVersion: 0 })
    await data('POST', path, { baseVersion: 0, previewBasis: preview.previewBasis })
    if (index === 0) {
      const order = (await data('GET', goalPath)).milestones.find((item: { milestoneId: string }) => item.milestoneId === orderId)
      await data('PUT', '/outcome-conditions/' + order.conditions[0].conditionId + '/evidence', {
        baseVersion: 0, content: '实现并测试了订单接口。', taskId,
      })
    }
  }
  const names = ['编写订单服务单元测试', '整理面试笔记', '算法练习：二叉树遍历', '补充订单服务异常场景测试',
    '梳理 Spring 事务传播与回滚机制', '复习 MySQL MVCC 底层原理', '完成一次 Java 后端模拟面试']
  for (const [index, name] of names.entries()) {
    await createTask({ name, attributions: [index === 0 ? { goalId, milestoneId: orderId } : { goalId }] })
  }
  await service.setClock('2026-11-14T12:05:00Z')
  await data('PATCH', goalPath, { baseVersion: await currentVersion(), deadlineDate: '2027-03-31' })
  await service.setClock('2026-11-15T13:40:00Z')
  await data('PATCH', '/milestones/' + orderId, { baseVersion: 0, expectedDate: '2026-12-15',
    aiNote: '单元测试进度落后约一周，按当前每周投入估算需要多两周。' }, mcp)
  await service.setClock('2026-11-20T11:30:00Z')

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
    }
  }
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
  await expect(JSON.stringify({ layout, collapsed, expanded, completed, banner, active, message, remainingActive, falseSuccessCount,
    refreshed, retried }, null, 2) + '\n').toMatchSnapshot('goal-completion-browser.json')
  if (process.env.PLANLOOM_ENFORCE_FORMAL_VISUAL === '1') {
    await expect(JSON.stringify(formal, null, 2) + '\n').toMatchSnapshot('goal-completion-formal.json')
  }
})
