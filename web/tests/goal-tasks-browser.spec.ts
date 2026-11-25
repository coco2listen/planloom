import { randomUUID } from 'node:crypto'
import { expect, type APIResponse } from '@playwright/test'
import type { GoalDetail } from '../src/features/goal/types/goal'
import type { TaskCompletionPreview, TaskDetail, TaskList } from '../src/features/task/types/task'
import { prepareWorkspace, test } from './isolated-server'

async function data<T>(response: Pick<APIResponse, 'ok' | 'status' | 'text' | 'json'>): Promise<T> {
  if (!response.ok()) throw new Error(`HTTP ${response.status()} ${await response.text()}`)
  return (await response.json()).data as T
}

const snapshot = (value: unknown) => JSON.stringify(value, null, 2) + '\n'

test('目标详情平铺任务并对照任务页、归属和完成进度', async ({ page, service }, info) => {
  await prepareWorkspace(page, service.url)
  const api = service.url + '/api/'
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const cookie = (await page.context().cookies()).find(item => item.name === 'XSRF-TOKEN')!
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(cookie.value) }
  const write = <T>(method: 'post' | 'put', path: string, input: object, headers = mcp as Record<string, string>) =>
    page.request[method](api + path, { headers: { ...headers, 'Idempotency-Key': randomUUID() }, data: input }).then(data<T>)
  const createGoal = (input: object) => write<{
    goal: { goal: { goalId: string } }; idMappings: { clientRef: string; id: string }[];
  }>('post', 'goals', input)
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
  const refs = new Map(main.idMappings.map(item => [item.clientRef, item.id]))
  const otherId = (await createGoal({ name: '公开示例' })).goal.goal.goalId
  const phaseOnly = await createGoal({
    name: '内部试用', phases: [{ clientRef: 'pilot', name: '试用准备' }],
    tasks: [{ clientRef: 'setup', name: '配置试用环境', attribution: { phaseRef: 'pilot' } }],
  })
  const milestoneOnly = await createGoal({
    name: '交付培训', milestones: [{ clientRef: 'team', name: '团队完成演练' }],
    tasks: [{ clientRef: 'practice', name: '组织交付演练', attribution: { milestoneRef: 'team' } }],
  })
  const task = (input: object) => write<{ taskId: string }>('post', 'tasks', input)
  // 先写入另一个目标，再追加当前目标，确保查询返回的首条归属并非当前目标。
  const shared = await task({ name: '签名发布制品', attributions: [{ goalId: otherId }] })
  await write('put', `tasks/${shared.taskId}/attributions`, { baseVersion: 0, attributions: [
    { goalId: otherId }, { goalId: mainId, phaseId: refs.get('phase'), milestoneId: refs.get('release') },
  ] })
  await task({ name: '验证签名', parentTaskId: shared.taskId })
  await task({ name: '补充示例', attributions: [{ goalId: otherId }] })

  const cancelled = `tasks/${refs.get('cancelled')}`
  await write('post', `${cancelled}/cancel`, { baseVersion: 0 })
  const archived = `tasks/${refs.get('archived')}`
  const preview = await write<TaskCompletionPreview>('post', `${archived}/complete/preview`, { baseVersion: 0 }, web)
  await write('post', `${archived}/complete`, { baseVersion: 0, previewBasis: preview.previewBasis }, web)
  await write('post', `${archived}/archive`, { baseVersion: 1 }, web)

  const list = (id: string) => page.request.get(`${api}tasks?goalIds=${id}&status=ALL&includeArchived=true`, { headers: mcp })
    .then(data<TaskList>)
  const goalProgress = (id: string) => page.request.get(api + 'goals/' + id, { headers: mcp })
    .then(data<GoalDetail>).then(detail => detail.progress.tasks)
  const area = page.getByRole('region', { name: '关联任务', exact: true })
  const rows = async () => (await area.getByRole('listitem').allInnerTexts()).map(row => row.replace(/\n+/g, ' | '))
  const screenshot = async (name: string) => {
    const path = info.outputPath(name + '.png')
    await area.screenshot({ path, animations: 'disabled' })
    await info.attach(name, { path, contentType: 'image/png' })
  }
  const progress = () => page.getByRole('progressbar', { name: '任务完成', exact: true }).getAttribute('aria-valuetext')
  const openGoal = async (id: string) => {
    await page.goto(service.url + '/goals/' + id)
    await area.getByRole('list').waitFor({ timeout: 3000 })
  }

  const [apiList, beforeProgress] = await Promise.all([list(mainId), goalProgress(mainId)])
  // 路由以 JSON 字符串保存数字 ID，避免 JavaScript 数字精度丢失。
  const browserSearch = new URLSearchParams({ goalIds: JSON.stringify(mainId), status: 'all', includeArchived: 'true' })
  const browserTasks = page.waitForResponse(response => new URL(response.url()).pathname === '/api/tasks')
  await page.goto(service.url + '/tasks?' + browserSearch)
  const taskPageRequest = new URL((await browserTasks).url()).searchParams
  await page.locator('.task-row-link').first().waitFor({ timeout: 3000 })
  const taskPage = await page.locator('.task-row-link').evaluateAll(links => links.map(link => ({
    href: link.getAttribute('href'), name: link.querySelector('strong')?.textContent,
    status: link.querySelector('.task-row-status [data-status-tone]')?.textContent,
    archived: Boolean(link.querySelector('.task-row-name [data-status-tone]')),
  })))
  const apiRows = apiList.items.map(item => {
    const current = item.attributions.find(a => a.goal.id === mainId)
    return [item.name, item.status, item.archived, current?.phase?.name ?? null, current?.milestone?.name ?? null]
  })
  // 先保留修复前能独立确认的 API 与任务页对账证据。
  expect(snapshot({ apiRows, total: apiList.total, beforeProgress,
    taskPage: taskPage.map(item => [item.name, item.status, item.archived]),
    taskPageFilter: [taskPageRequest.get('goalIds') === mainId, taskPageRequest.get('status'), taskPageRequest.get('includeArchived')],
  })).toMatchSnapshot('goal-tasks-source.json')

  await openGoal(mainId)
  const firstRows = await rows()
  const firstProgress = await progress()
  await screenshot('桌面关联任务')
  const goalLinks = await area.getByRole('link').evaluateAll(links => links.map(link => link.getAttribute('href')).sort())
  await area.getByRole('link', { name: '签名发布制品', exact: true }).click()
  await page.getByRole('heading', { name: '签名发布制品', exact: true }).waitFor()
  const openedTask = new URL(page.url()).pathname === '/tasks/' + shared.taskId

  await openGoal(otherId)
  const plainRows = await rows()
  await openGoal(phaseOnly.goal.goal.goalId)
  const phaseRows = await rows()
  await openGoal(milestoneOnly.goal.goal.goalId)
  const milestoneRows = await rows()
  const longName = 'review'.repeat(25)
  await task({ name: longName, attributions: [{ goalId: mainId }] })
  await write('post', `tasks/${refs.get('phase-only')}/cancel`, { baseVersion: 0 })
  await write('put', `tasks/${shared.taskId}/attributions`, { baseVersion: 1, attributions: [{ goalId: otherId }] })
  await page.setViewportSize({ width: 390, height: 844 })
  await openGoal(mainId)
  const afterRows = (await rows()).map(row => row.replace(longName, '<长标题>'))
  const afterProgress = await progress()
  const currentProgress = await goalProgress(mainId)
  const horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  await screenshot('窄屏关联任务')

  expect(snapshot({ firstRows, firstProgress, openedTask, plainRows, phaseRows, milestoneRows, afterRows, afterProgress,
    currentProgress, horizontalOverflow,
    sameTaskIds: [goalLinks, taskPage.map(item => item.href).sort(), apiList.items.map(item => '/tasks/' + item.taskId).sort()]
      .map(ids => ids.join(',')).every(ids => ids === goalLinks.join(',')),
  })).toMatchSnapshot('goal-tasks-detail.json')
})

test('目标关联任务仅在受阻行显示当前未满足的直接前置任务', async ({ page, service }, info) => {
  await prepareWorkspace(page, service.url)
  const api = service.url + '/api/'
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const cookie = (await page.context().cookies()).find(item => item.name === 'XSRF-TOKEN')!
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(cookie.value) }
  const write = <T>(method: 'post' | 'patch', path: string, input: object, headers = mcp as Record<string, string>) =>
    page.request[method](api + path, { headers: { ...headers, 'Idempotency-Key': randomUUID() }, data: input }).then(data<T>)
  const createGoal = (input: object) => write<{
    goal: GoalDetail; idMappings: { clientRef: string; id: string }[];
  }>('post', 'goals', input)
  const main = await createGoal({
    name: '发布接口',
    phases: [{ clientRef: 'build', name: '开发' }, { clientRef: 'check', name: '核对', predecessorRefs: ['build'] }],
    milestones: [{ clientRef: 'release', phaseRef: 'check', name: '接口通过验收' }],
  })
  const mainId = main.goal.goal.goalId
  const refs = new Map(main.idMappings.map(item => [item.clientRef, item.id]))
  const externalId = (await createGoal({ name: '外部协作' })).goal.goal.goalId
  const createTask = async (input: object) => (await write<{ taskId: string }>('post', 'tasks', input)).taskId
  const a = await createTask({ name: '实现订单接口', attributions: [{ goalId: mainId, phaseId: refs.get('build') }] })
  const checkPath = [{ goalId: mainId, phaseId: refs.get('check'), milestoneId: refs.get('release') }]
  const b = await createTask({ name: '验证订单接口', attributions: checkPath, dependencies: [{ dependsOnTaskId: a }] })
  const listUrl = `${api}tasks?goalIds=${mainId}&status=ALL&includeArchived=true`
  const ordinary = await page.request.get(listUrl, { headers: web }).then(data<TaskList>)
  const area = page.getByRole('region', { name: '关联任务', exact: true })
  const listRequest = (url: URL) => url.pathname === '/api/tasks' && url.searchParams.get('goalIds') === mainId
  const browserRead = async (navigate: () => Promise<unknown>) => {
    const response = page.waitForResponse(response => listRequest(new URL(response.url())))
    await navigate()
    const result = await response
    const list = await data<TaskList>(result)
    await area.getByRole('list').waitFor({ timeout: 3000 })
    return {
      requested: new URL(result.url()).searchParams.get('includeUnmetPredecessors'),
      total: list.total,
      readBack: list.items.map(item => [item.name, item.status,
        item.unmetPredecessors?.map(ref => [ref.type, ref.name]) ?? '<未提供>']),
      rows: (await area.getByRole('listitem').allInnerTexts()).map(row => row.replace(/\n+/g, ' | ')),
    }
  }
  const screenshot = (name: string) => area.screenshot({ path: info.outputPath(name + '.png'), animations: 'disabled' })

  const before = await browserRead(() => page.goto(service.url + '/goals/' + mainId))
  await screenshot('前置任务未完成')
  const preview = await write<TaskCompletionPreview>('post', 'tasks/' + a + '/complete/preview', { baseVersion: 0 }, web)
  await write('post', 'tasks/' + a + '/complete', { baseVersion: 0, previewBasis: preview.previewBasis }, web)
  const after = await browserRead(() => page.reload())
  await screenshot('前置任务完成后刷新')

  await createTask({ name: '并行核对用例', attributions: checkPath })
  const outsidePath = [{ goalId: externalId }]
  const indirect = await createTask({ name: '整理外部原始材料', attributions: outsidePath })
  const cancelled = await createTask({ name: '核对旧服务规范', attributions: outsidePath })
  const external = await createTask({
    name: '确认跨目标测试环境的访问凭证和联调窗口',
    attributions: outsidePath, dependencies: [{ dependsOnTaskId: indirect }],
  })
  await write('patch', 'tasks/' + b, {
    baseVersion: 0, dependencies: [a, cancelled, external].map(dependsOnTaskId => ({ dependsOnTaskId })),
  })
  await write('post', 'tasks/' + cancelled + '/cancel', { baseVersion: 0 })
  await write('post', 'tasks/' + cancelled + '/archive', { baseVersion: 1 }, web)
  const detail = await page.request.get(api + 'tasks/' + b, { headers: web }).then(data<TaskDetail>)
  await page.setViewportSize({ width: 390, height: 844 })
  const multiple = await browserRead(() => page.reload())
  const linkedTasks = await area.getByRole('link').allTextContents()
  const horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  await screenshot('多项前置任务窄屏')

  const unexpanded = await page.request.get(listUrl, { headers: web })
  if (!unexpanded.ok()) throw new Error(`HTTP ${unexpanded.status()} ${await unexpanded.text()}`)
  await page.route(listRequest, route => route.fulfill({ response: unexpanded }))
  await page.reload()
  const warning = area.getByRole('alert')
  await warning.waitFor({ timeout: 3000 })
  const incompleteRead = {
    message: await warning.getByText('服务未返回完整的前置任务信息。', { exact: true }).textContent(),
    rows: await area.getByRole('listitem').count(),
  }
  await page.unroute(listRequest)
  await area.getByRole('button', { name: '重新读取' }).click()
  await area.getByRole('list').waitFor({ timeout: 3000 })
  const retryRows = await area.getByRole('listitem').count()

  expect(snapshot({
    ordinary: { total: ordinary.total, rows: ordinary.items.map(item =>
      [item.name, item.status, Object.hasOwn(item, 'unmetPredecessors')]) },
    before, after, multiple,
    predecessorsInDetail: detail.predecessors.map(item => [item.task.name, item.satisfied, item.cancelled]),
    linkedTasks, horizontalOverflow, incompleteRead, retryRows,
  })).toMatchSnapshot('goal-tasks-blockers.json')
})

test('目标内容保留，关联任务区显示加载、读取失败和重试后的可操作空状态', async ({ page, service }) => {
  await prepareWorkspace(page, service.url)
  const created = await data<{ goal: GoalDetail }>(await page.request.post(service.url + '/api/goals', {
    headers: { Authorization: 'Bearer ' + await service.mcpToken(), 'Idempotency-Key': 'new-empty-goal' },
    data: { name: '暂未拆解的目标' },
  }))
  const goalId = created.goal.goal.goalId
  const listRequest = (url: URL) => url.pathname === '/api/tasks' && url.searchParams.get('goalIds') === goalId
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.route(listRequest, async route => {
    await gate
    await route.fulfill({ status: 503, contentType: 'application/problem+json', json: { detail: '暂时无法读取关联任务' } })
  })
  await page.goto(service.url + '/goals/' + goalId)
  const area = page.getByRole('region', { name: '关联任务', exact: true })
  const heading = page.getByRole('heading', { name: '暂未拆解的目标' })
  const goalContent = page.getByRole('region', { name: '阶段路线', exact: true })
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
  const filtered = page.waitForResponse(response => {
    const url = new URL(response.url())
    return listRequest(url) && !url.searchParams.has('includeUnmetPredecessors')
  })
  await goToTasks.click()
  await page.getByRole('heading', { name: '任务', exact: true }).waitFor()
  const destination = new URL((await filtered).url()).searchParams

  expect(snapshot({ busy, failed, empty, destination: [new URL(page.url()).pathname,
    destination.get('goalIds') === goalId, destination.get('status'), destination.get('includeArchived'),
  ] })).toMatchSnapshot('goal-tasks-states.json')
})
