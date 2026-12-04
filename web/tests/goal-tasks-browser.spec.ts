import { expect, type APIResponse, type Locator } from '@playwright/test'
import type { GoalDetail } from '../src/features/goal/types/goal'
import type { TaskDetail, TaskList } from '../src/features/task/types/task'
import { goalTestSession } from './goal-detail-fixture'
import { test } from './isolated-server'

async function readData<T>(response: Pick<APIResponse, 'ok' | 'status' | 'text' | 'json'>): Promise<T> {
  if (!response.ok()) throw new Error(`HTTP ${response.status()} ${await response.text()}`)
  return (await response.json()).data as T
}

const snapshot = (value: unknown) => JSON.stringify(value, null, 2) + '\n'

const relatedTaskRows = (area: Locator) => area.locator('.goal-task-card').evaluateAll(rows => rows.map(row => [
  row.querySelector('a')?.textContent,
  ...Array.from(row.querySelectorAll('.goal-task-attribution > span'), field => field.textContent),
  row.querySelector('.goal-task-blocker-summary')?.textContent,
  row.querySelector('[role="img"]')?.getAttribute('aria-label'),
  row.querySelector('.goal-task-archived')?.textContent,
].filter(Boolean).join(' | ')))

function progressValue({ done, total }: GoalDetail['progress']['tasks']) {
  return done + ' / ' + total
}

test('目标详情平铺任务并对照任务页、归属和完成进度', async ({ page, service }, info) => {
  const { data, mcp, web, createGoal, createTask, preview } = await goalTestSession(page, service)
  const main = await createGoal({
    name: '发布正式版',
    phases: [{ clientRef: 'phase', name: '发布准备' }],
    milestones: [
      { clientRef: 'docs', name: '手册可用' },
      { clientRef: 'release', phaseRef: 'phase', name: '制品已签名' },
    ],
    tasks: [
      { clientRef: 'cancelled', name: '旧工具适配', attribution: {} },
      { clientRef: 'archived', name: '确认版本号', attribution: { phaseRef: 'phase' } },
      { clientRef: 'guide', name: '修订使用手册', attribution: { milestoneRef: 'docs' } },
      { clientRef: 'phase-only', name: '整理发布清单', attribution: { phaseRef: 'phase' } },
    ],
  })
  const mainId = main.goal.goal.goalId
  const refs = new Map(main.idMappings.map((item: { clientRef: string; id: string }) => [item.clientRef, item.id]))
  const otherId = (await createGoal({ name: '公开示例' })).goal.goal.goalId
  const phaseOnly = await createGoal({
    name: '内部试用', phases: [{ clientRef: 'pilot', name: '试用准备' }],
    tasks: [{ clientRef: 'setup', name: '配置试用环境', attribution: { phaseRef: 'pilot' } }],
  })
  const milestoneOnly = await createGoal({
    name: '交付培训', milestones: [{ clientRef: 'team', name: '团队完成演练' }],
    tasks: [{ clientRef: 'practice', name: '组织交付演练', attribution: { milestoneRef: 'team' } }],
  })
  // 先写入另一个目标，再追加当前目标，确保查询返回的首条归属并非当前目标。
  const sharedId = await createTask({ name: '签名发布制品', attributions: [{ goalId: otherId }] })
  await data('PUT', `/tasks/${sharedId}/attributions`, { baseVersion: 0, attributions: [
    { goalId: otherId }, { goalId: mainId, phaseId: refs.get('phase'), milestoneId: refs.get('release') },
  ] }, mcp)
  const childId = await createTask({ name: '验证签名', parentTaskId: sharedId })
  await createTask({ name: '补充示例', attributions: [{ goalId: otherId }] })

  const cancelled = `/tasks/${refs.get('cancelled')}`
  await data('POST', `${cancelled}/cancel`, { baseVersion: 0 }, mcp)
  const archived = `/tasks/${refs.get('archived')}`
  const { previewBasis } = await preview(archived, 0)
  await data('POST', `${archived}/complete`, { baseVersion: 0, previewBasis }, web)
  await data('POST', `${archived}/archive`, { baseVersion: 1 }, web)

  const list = (id: string): Promise<TaskList> => data('GET', `/tasks?goalIds=${id}&status=ALL&includeArchived=true`, undefined, mcp)
  const goalProgress = async (id: string) => {
    const detail: GoalDetail = await data('GET', '/goals/' + id, undefined, mcp)
    return detail.progress.tasks
  }
  const area = page.getByRole('region', { name: '关联任务', exact: true })
  const rows = () => relatedTaskRows(area)
  const screenshot = async (name: string) => {
    const path = info.outputPath(name + '.png')
    await area.screenshot({ path, animations: 'disabled' })
    await info.attach(name, { path, contentType: 'image/png' })
  }
  const progress = async () => progressValue(await goalProgress(mainId))
  const openGoal = async (id: string) => {
    await page.goto(service.url + '/goals/' + id)
    await area.getByRole('list').waitFor({ timeout: 3000 })
  }

  const [apiList, beforeProgress] = await Promise.all([list(mainId), goalProgress(mainId)])
  // 路由以 JSON 字符串保存数字 ID，避免 JavaScript 数字精度丢失。
  const browserSearch = new URLSearchParams({ goalIds: JSON.stringify(mainId), status: 'all', includeArchived: 'true' })
  const browserTasks = page.waitForResponse(response => {
    const url = new URL(response.url())
    return url.pathname === '/api/tasks' && url.searchParams.get('goalIds') === mainId
  })
  await page.goto(service.url + '/tasks?' + browserSearch)
  const taskPageRequest = new URL((await browserTasks).url()).searchParams
  const comparisonRows = page.locator('.comparison-table tr[data-id]')
  await comparisonRows.first().waitFor({ timeout: 3000 })
  const taskPage = await comparisonRows.evaluateAll(rows => rows.map(row => {
    const badges = [...row.querySelectorAll('.comparison-badges > span:not([role="img"])')].map(badge => badge.textContent)
    const completed = row.querySelector('[role="img"][aria-label="已完成"]')
    return { id: row.getAttribute('data-id'), name: row.querySelector('a.task-link')?.textContent,
      status: completed ? '已完成' : badges.find(badge => badge !== '已归档' && badge !== '待确认') ?? '待办',
      archived: badges.includes('已归档') }
  }))
  const apiRows = apiList.items.map(item => {
    const current = item.attributions.find(a => a.goal.id === mainId)
    return [item.name, item.status, item.archived, current?.phase?.name ?? null, current?.milestone?.name ?? null]
  })
  expect(snapshot({ apiRows, total: apiList.total, beforeProgress,
    taskPage: taskPage.map(item => [item.name, item.status, item.archived]),
    taskPageFilter: [taskPageRequest.get('goalIds') === mainId, taskPageRequest.get('status'), taskPageRequest.get('includeArchived')],
  })).toMatchSnapshot('goal-tasks-source.json')

  await openGoal(mainId)
  const firstRows = await rows()
  const firstProgress = await progress()
  const duplicateProgress = await page.getByRole('progressbar', { name: '任务完成', exact: true }).count()
  await screenshot('桌面关联任务')
  const goalLinks = await area.getByRole('link').evaluateAll(links => links.map(link => link.getAttribute('href')).sort())
  await area.getByRole('link', { name: '签名发布制品', exact: true }).click()
  await page.getByRole('heading', { name: '签名发布制品', exact: true }).waitFor()
  const openedTask = new URL(page.url()).pathname

  await openGoal(otherId)
  const plainRows = await rows()
  await openGoal(phaseOnly.goal.goal.goalId)
  const phaseRows = await rows()
  await openGoal(milestoneOnly.goal.goal.goalId)
  const milestoneRows = await rows()
  const longName = 'review'.repeat(25)
  await createTask({ name: longName, attributions: [{ goalId: mainId }] })
  await data('POST', `/tasks/${refs.get('phase-only')}/cancel`, { baseVersion: 0 }, mcp)
  await data('PUT', `/tasks/${sharedId}/attributions`, { baseVersion: 1, attributions: [{ goalId: otherId }] }, mcp)
  await page.setViewportSize({ width: 390, height: 844 })
  await openGoal(mainId)
  const afterRows = (await rows()).map(row => row.replace(longName, '<长标题>'))
  const afterProgress = await progress()
  const currentProgress = await goalProgress(mainId)
  const horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  await screenshot('窄屏关联任务')

  const aliases = new Map([...['cancelled', 'archived', 'guide', 'phase-only'].map(key => [refs.get(key), key] as const),
    [sharedId, 'shared'], [childId, 'child']])
  const alias = (href: string | null) => aliases.get(href?.match(/^\/tasks\/(\d+)$/)?.[1]) ?? '<未知任务>'
  expect(snapshot({ firstRows, firstProgress, duplicateProgress, openedTask: alias(openedTask), plainRows, phaseRows, milestoneRows, afterRows,
    afterProgress, currentProgress, horizontalOverflow, taskIds: {
      goalTasks: goalLinks.map(alias).sort(),
      tasksPage: taskPage.map(item => aliases.get(item.id ?? '') ?? '<未知任务>').sort(),
      api: apiList.items.map(item => alias('/tasks/' + item.taskId)).sort(),
    },
  })).toMatchSnapshot('goal-tasks-detail.json')
})

test('目标关联任务仅在受阻行显示当前未满足的直接前置任务', async ({ page, service }, info) => {
  const { data, mcp, web, createGoal, createTask, preview } = await goalTestSession(page, service)
  const main = await createGoal({
    name: '数据库专项', priority: 'LOW',
    phases: [{ clientRef: 'build', name: '开发' }, { clientRef: 'check', name: '核对', predecessorRefs: ['build'] }],
    milestones: [{ clientRef: 'release', phaseRef: 'check', name: '接口通过验收' }],
  })
  const mainId = main.goal.goal.goalId
  const refs = new Map(main.idMappings.map((item: { clientRef: string; id: string }) => [item.clientRef, item.id]))
  const externalId = (await createGoal({ name: '外部协作' })).goal.goal.goalId
  const currentGoal = [{ goalId: mainId }]
  const a = await createTask({ name: '刷 MySQL 面试题', attributions: currentGoal })
  const b = await createTask({ name: '复盘索引误区', attributions: currentGoal, dependencies: [{ dependsOnTaskId: a, unmetReason: '复盘需要已完成的索引题记录' }] })
  const listPath = `/tasks?goalIds=${mainId}&status=ALL&includeArchived=true`
  const ordinary: TaskList = await data('GET', listPath)
  const area = page.getByRole('region', { name: '关联任务', exact: true })
  const listRequest = (url: URL) => url.pathname === '/api/tasks' && url.searchParams.get('goalIds') === mainId
  const browserRead = async (navigate: () => Promise<unknown>) => {
    const response = page.waitForResponse(response => listRequest(new URL(response.url())))
    await navigate()
    const result = await response
    const list = await readData<TaskList>(result)
    await area.getByRole('list').waitFor({ timeout: 3000 })
    return {
      requested: new URL(result.url()).searchParams.get('includeUnmetPredecessors'),
      total: list.total,
      readBack: list.items.map(item => [item.name, item.status,
        item.unmetPredecessors?.map(ref => [ref.type, ref.name]) ?? '<未提供>']),
      rows: await relatedTaskRows(area),
    }
  }
  const screenshot = (name: string) => area.screenshot({ path: info.outputPath(name + '.png'), animations: 'disabled' })

  const before = await browserRead(() => page.goto(service.url + '/goals/' + mainId))
  const blockedRow = area.locator('.goal-task-card').filter({ has: page.getByRole('link', { name: '复盘索引误区', exact: true }) })
  const blocker = blockedRow.locator('details')
  const summary = blocker.locator('summary')
  const pendingTasks = blocker.getByRole('list', { name: '未完成的前置任务' })
  const marker = summary.locator('.goal-task-blocker-toggle')
  const disclosureState = async () => ({
    open: await blocker.evaluate((element: HTMLDetailsElement) => element.open),
    sign: await marker.evaluate(node => getComputedStyle(node, '::before').content.replace(/^"|"$/g, '')),
  })
  const blockerLabel = await summary.textContent()
  const initiallyHidden = !(await pendingTasks.isVisible())
  const initialState = await disclosureState()
  await summary.focus()
  await page.keyboard.press('Enter')
  await pendingTasks.waitFor()
  const keyboardOpened = await pendingTasks.getByRole('listitem').allTextContents()
  const keyboardOpenState = await disclosureState()
  await page.keyboard.press('Enter')
  await pendingTasks.waitFor({ state: 'hidden' })
  const keyboardCloseState = await disclosureState()
  await screenshot('前置任务未完成')
  const completeTask = async (id: string) => {
    const { previewBasis } = await preview('/tasks/' + id, 0)
    await data('POST', `/tasks/${id}/complete`, { baseVersion: 0, previewBasis })
  }
  await completeTask(a)
  const after = await browserRead(() => page.reload())
  await screenshot('前置任务完成后刷新')

  const checkPath = [{ goalId: mainId, phaseId: refs.get('check'), milestoneId: refs.get('release') }]
  const independent = await createTask({ name: '并行核对用例', attributions: checkPath })
  await data('PUT', '/tasks/' + b + '/attributions', { baseVersion: 0, attributions: checkPath }, mcp)
  const outsidePath = [{ goalId: externalId }]
  const indirect = await createTask({ name: '整理外部原始材料', attributions: outsidePath })
  const cancelled = await createTask({ name: '核对旧服务规范', attributions: outsidePath })
  const external = await createTask({
    name: '确认跨目标测试环境的访问凭证和联调窗口',
    attributions: outsidePath, dependencies: [{ dependsOnTaskId: indirect, unmetReason: '联调凭证申请需要外部材料' }],
  })
  await data('PATCH', '/tasks/' + b, {
    baseVersion: 1, dependencies: [{ dependsOnTaskId: a }, { dependsOnTaskId: cancelled, unmetReason: '需要既有业务规范' },
      { dependsOnTaskId: external, unmetReason: '需要测试环境凭证和联调窗口' }],
  }, mcp)
  await data('POST', `/tasks/${cancelled}/cancel`, { baseVersion: 0 }, mcp)
  await data('POST', `/tasks/${cancelled}/archive`, { baseVersion: 1 })
  const detail: TaskDetail = await data('GET', '/tasks/' + b)
  await page.setViewportSize({ width: 390, height: 844 })
  const multiple = await browserRead(() => page.reload())
  await summary.click()
  await pendingTasks.waitFor()
  const narrowOpened = await pendingTasks.getByRole('listitem').allTextContents()
  const narrowOpenState = await disclosureState()
  await summary.click()
  await pendingTasks.waitFor({ state: 'hidden' })
  const narrowCloseState = await disclosureState()
  const linkedTasks = await area.getByRole('link').allTextContents()
  const horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  await screenshot('多项前置任务窄屏')

  const unexpanded = await page.request.get(service.url + '/api' + listPath, { headers: web })
  if (!unexpanded.ok()) throw new Error(`HTTP ${unexpanded.status()} ${await unexpanded.text()}`)
  await page.route(listRequest, route => route.fulfill({ response: unexpanded }))
  await page.reload()
  const warning = area.getByRole('alert')
  await warning.waitFor({ timeout: 3000 })
  const incompleteRead = {
    message: await warning.getByText('服务未返回完整的前置任务信息。', { exact: true }).textContent(),
    rows: await area.getByRole('listitem').count(),
  }
  const previous = await data('GET', '/goals/' + mainId) as GoalDetail
  const previousProgress = progressValue(previous.progress.tasks)
  const duplicateProgress = await page.getByRole('progressbar', { name: '任务完成', exact: true }).count()
  await completeTask(independent)
  await page.unroute(listRequest)
  const refreshed = page.waitForResponse(response => new URL(response.url()).pathname === '/api/goals/' + mainId)
  await area.getByRole('button', { name: '重新读取' }).click()
  await area.getByRole('list').waitFor({ timeout: 3000 })
  const refreshedGoal = await readData<GoalDetail>(await refreshed)
  const retry = { previousProgress, duplicateProgress, progress: progressValue(refreshedGoal.progress.tasks),
    rows: await area.locator('.goal-task-card').count(),
    independentRow: (await relatedTaskRows(area)).find(row => row.startsWith('并行核对用例')) }
  expect(snapshot(retry)).toMatchSnapshot('goal-tasks-retry.json')

  expect(snapshot({
    ordinary: { total: ordinary.total, rows: ordinary.items.map(item =>
      [item.name, item.status, Object.hasOwn(item, 'unmetPredecessors')]) },
    before, after, multiple,
    disclosure: { blockerLabel, initiallyHidden, initialState, keyboardOpened, keyboardOpenState, keyboardCloseState,
      narrowOpened, narrowOpenState, narrowCloseState },
    predecessorsInDetail: detail.predecessors.map(item => [item.task.name, item.satisfied, item.cancelled]),
    linkedTasks, horizontalOverflow, incompleteRead,
  })).toMatchSnapshot('goal-tasks-blockers.json')
})

test('目标内容保留，关联任务区显示加载、读取失败和重试后的可操作空状态', async ({ page, service }) => {
  const { createGoal } = await goalTestSession(page, service)
  const goalId = (await createGoal({ name: '暂未拆解的目标' })).goal.goal.goalId
  const listRequest = (url: URL) => url.pathname === '/api/tasks' && url.searchParams.get('goalIds') === goalId
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.route(listRequest, async route => {
    await gate
    await route.fulfill({ status: 503, contentType: 'application/problem+json',
      json: { type: 'urn:planloom:problem:internal-error', status: 503, code: 'INTERNAL_ERROR', title: '暂时无法读取关联任务' } })
  })
  await page.goto(service.url + '/goals/' + goalId)
  const area = page.getByRole('region', { name: '关联任务', exact: true })
  const heading = page.getByRole('heading', { name: '暂未拆解的目标' })
  const goalContent = page.getByRole('region', { name: '目标路线', exact: true })
  await heading.waitFor()
  const loading = area.getByRole('status', { name: '正在读取关联任务' })
  const busy = await loading.waitFor({ timeout: 3000 }).then(async () =>
    [await loading.isVisible(), await loading.locator('[data-slot="skeleton"]').count()]).finally(release)
  const error = area.getByRole('alert')
  await error.waitFor()
  const failed = [await error.textContent(), await heading.isVisible(), await goalContent.isVisible()]
  await page.unroute(listRequest)
  await area.getByRole('button', { name: '重新读取' }).click()
  const goToTasks = area.getByRole('link', { name: '查看任务页' })
  await goToTasks.waitFor()
  const empty = [await area.textContent(), await error.isVisible()]
  await goToTasks.click()
  await page.getByRole('heading', { name: '任务', exact: true }).waitFor()
  const destination = new URL(page.url()).searchParams

  expect(snapshot({ busy, failed, empty, destination: [new URL(page.url()).pathname,
    destination.get('view'), JSON.parse(destination.get('goalIds') ?? 'null') === goalId,
    destination.get('status'), destination.get('includeArchived'),
  ] })).toMatchSnapshot('goal-tasks-states.json')
})


test('同页保存阶段和里程碑名称后，关联任务同步显示现有归属', async ({ page, service }) => {
  const { createGoal } = await goalTestSession(page, service)
  const { goal } = await createGoal({
    name: '练习演讲', phases: [{ clientRef: 'practice', name: '准备' }],
    milestones: [{ clientRef: 'demo', phaseRef: 'practice', name: '模拟演讲' }],
    tasks: [{ clientRef: 'notes', name: '列出演讲主题', attribution: { phaseRef: 'practice', milestoneRef: 'demo' } }],
  })
  await page.goto(service.url + '/goals/' + goal.goal.goalId)
  const area = page.getByRole('region', { name: '关联任务', exact: true })
  const row = area.getByRole('listitem').filter({ hasText: '列出演讲主题' })
  await row.waitFor()
  const attribution = () => row.locator('p').innerText()
  const initial = await attribution()

  const rename = async (kind: '阶段' | '里程碑', newName: string) => {
    const editor = page.getByRole('dialog', { name: '编辑' + kind, exact: true })
    await editor.getByLabel('名称', { exact: true }).fill(newName)
    const refresh = page.waitForResponse(response => new URL(response.url()).pathname === '/api/tasks',
      { timeout: 3_000 }).catch(() => null)
    await editor.getByRole('button', { name: '保存', exact: true }).click()
    await editor.waitFor({ state: 'hidden' })
    if (kind === '阶段') await page.keyboard.press('Escape')
    if (await refresh) await row.getByText(new RegExp(newName)).waitFor({ timeout: 3_000 })
    return attribution()
  }

  await page.getByRole('button', { name: /^准备，/ }).click()
  await page.getByRole('dialog', { name: '准备', exact: true }).getByRole('button', { name: '编辑名称与说明' }).click()
  const afterPhaseSave = await rename('阶段', '排练准备')
  await page.getByRole('button', { name: '里程碑「模拟演讲」更多操作' }).click()
  await page.getByRole('menuitem', { name: '编辑名称与说明' }).click()
  const afterMilestoneSave = await rename('里程碑', '小组演讲')

  expect(snapshot({ initial, afterPhaseSave, afterMilestoneSave })).toMatchSnapshot('goal-tasks-rename.json')
})
