import { once } from 'node:events'
import { mkdir, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { expect } from '@playwright/test'
import type { TaskDetail, TaskList } from '../src/features/task/types/task'
import { goalTestSession, withGoalMcp, withGoalMcpClient } from './goal-detail-fixture'
import { test } from './isolated-server'

const snapshot = (value: unknown) => JSON.stringify(value, null, 2) + '\n'

test('候选查询按目标取并集，同名交付保留各自范围', async ({ page, service }) => {
  const { createGoal, createTask, data, mcp } = await goalTestSession(page, service)
  const release = (await createGoal({ name: '产品发布' })).goal.goal.goalId as string
  const training = (await createGoal({ name: '内部培训' })).goal.goal.goalId as string
  const first = { goalId: release }
  const second = { goalId: training }
  const shared = await createTask({ name: '编写操作手册', description: '两个团队共用的成品',
    executionScope: '安装与升级', completionCriteria: '可随版本交付', attributions: [first, second] })
  const independent = await createTask({ name: '编写操作手册', executionScope: '讲师授课脚本', attributions: [second] })
  const params = new URLSearchParams([['goalIds', release], ['goalIds', training]])
  const aliases = new Map([[shared, '共享任务'], [independent, '独立交付']])
  const observe = (normal: TaskList, list: TaskList) => ({
    normalShape: normal.items.map(item => Object.hasOwn(item, 'scope')),
    list: {
      total: list.total,
      items: list.items.map(({ taskId, name, attributions, scope }) => ({
        task: aliases.get(taskId), name, goals: attributions.map(({ goal }) => goal.name).sort(), scope,
      })).sort((a, b) => Number(b.task === '共享任务') - Number(a.task === '共享任务')),
    },
  })
  const normal = await data('GET', '/tasks?' + params)
  const candidates = await data('GET', '/tasks?' + params + '&includeScope=true', undefined, mcp)
  expect(snapshot(observe(normal, candidates)))
    .toMatchSnapshot('shared-task-candidates.json')
  await withGoalMcp(service.home, async call => {
    const goalIds = [release, training]
    const defaults = await call('list_tasks', { goalIds }) as TaskList
    const scoped = await call('list_tasks', { goalIds, includeScope: true }) as TaskList
    expect(snapshot(observe(defaults, scoped))).toMatchSnapshot('shared-task-candidates.json')
  })
})

test('重挂已执行任务时两个目标复用同一状态，关系版本与原执行保留', async ({ page, service }) => {
  const { mcp, createGoal, createTask, data, request } = await goalTestSession(page, service)
  const goalWithRoute = async (name: string, phase: string, milestone: string) => {
    const result = await createGoal({ name,
      phases: [{ clientRef: 'phase', name: phase }],
      milestones: [{ clientRef: 'milestone', name: milestone, phaseRef: 'phase' }],
    })
    const ids = new Map<string, string>(result.idMappings.map(({ clientRef, id }: { clientRef: string; id: string }) => [clientRef, id]))
    return { goalId: result.goal.goal.goalId as string, phaseId: ids.get('phase')!, milestoneId: ids.get('milestone')! }
  }
  const release = await goalWithRoute('产品发布', '版本准备', '发布材料齐备')
  const training = await goalWithRoute('内部培训', '培训准备', '讲义可用')
  const taskId = await createTask({ name: '编写操作手册', executionScope: '安装与升级', attributions: [release] })
  const taskPath = '/tasks/' + taskId
  const tags: Array<{ builtinCode: string; activityTagId: string }> = (await data('GET', '/activity-tags')).items
  const activityTagId = tags.find(({ builtinCode }) => builtinCode === 'STUDY')!.activityTagId
  async function record(name: string, start: string, end: string) {
    return data('POST', '/days/2026-11-19/unplanned-activities', {
      name, taskId, activityTagId, timeRange: { start: { local: '2026-11-19T' + start }, end: { local: '2026-11-19T' + end } },
    })
  }
  async function goalTask(goalId: string) {
    const query = new URLSearchParams({ goalIds: goalId, status: 'ALL' })
    const result: TaskList = await data('GET', '/tasks?' + query)
    return result.items.map(task => [task.taskId === taskId, task.status, task.ownActualSeconds])
  }
  const paths = (detail: TaskDetail) => detail.attributions
    .map(({ goal, phase, milestone }) => [goal.name, phase?.name, milestone?.name]).sort()
  const taskDetail = () => data('GET', taskPath) as Promise<TaskDetail>
  const executions = (detail: TaskDetail) => detail.recentExecutionDays.flatMap(day => day.entries)
    .map(entry => [entry.title, entry.actualSeconds, ...entry.segments.map(segment => segment.segmentId)])
  await service.setClock('2026-11-19T05:00:00Z')
  await record('制定手册目录', '12:10', '12:40')
  const original = await taskDetail()
  await withGoalMcp(service.home, async call => {
    await call('update_task_attributions', { taskId, baseVersion: original.task.version, attributions: [release, training] })
  })
  await service.setClock('2026-11-19T06:00:00Z')
  await record('撰写升级指南', '13:10', '13:30')
  const { shared, current, stale } = await withGoalMcp(service.home, async call => {
    const afterShare = await call('get_task_detail', { taskId }) as TaskDetail
    await call('pause_task', { taskId, baseVersion: afterShare.task.version })
    const shared = await call('get_task_detail', { taskId }) as TaskDetail
    const current = await Promise.all([goalTask(release.goalId), goalTask(training.goalId)])
    await call('update_task_attributions', { taskId, baseVersion: shared.task.version, attributions: [release] })
    const stale = await request('PUT', taskPath + '/attributions', { baseVersion: shared.task.version,
      attributions: [release, training] }, mcp)
    return { shared, current, stale }
  })
  await service.restartInitialized()
  const after = await taskDetail()
  const historicalGoals = new Map([[release.goalId, '产品发布'], [training.goalId, '内部培训']])
  using db = new DatabaseSync((await service.readWorkspace()).database.path, { readOnly: true })
  const segments = db.prepare(`SELECT CAST(s.id AS TEXT) AS id, CAST(g.goal_id AS TEXT) AS goal_id
    FROM execution_segment s JOIN execution_segment_goal g ON g.execution_segment_id = s.id
    WHERE s.unplanned_activity_id IN (SELECT id FROM unplanned_activity WHERE task_id = ?)`).all(taskId)
  expect(snapshot({
    beforeSharing: { paths: paths(original), version: original.task.version, actual: original.investment.ownActualSeconds },
    beforeUnlinking: { paths: paths(shared), version: shared.task.version, bothGoalLists: current },
    staleWrite: [stale.status, stale.body.code, stale.body.versionConflict?.currentVersion,
      stale.body.versionConflict?.fields?.map((field: { field: string }) => field.field)],
    afterRestart: { paths: paths(after), version: after.task.version, status: after.task.status,
      taskId: after.task.taskId === taskId, taskSeconds: after.investment.ownActualSeconds,
      preservedExecution: JSON.stringify(executions(after)) === JSON.stringify(executions(shared)),
      originalSegment: executions(original)[0].at(-1) === executions(after).find(row => row[0] === '制定手册目录')?.at(-1),
      relatedGoalList: await goalTask(training.goalId), records: executions(after).map(([name, seconds, id]) => ({
        name, seconds, goals: segments.filter(segment => segment.id === id)
          .map(segment => historicalGoals.get(String(segment.goal_id))).sort(),
      })).sort((a, b) => String(a.name).localeCompare(String(b.name), 'zh-CN')),
    },
  })).toMatchSnapshot('shared-task-history.json')
})

test('窄屏可跨目标查看候选范围并在编辑前看到共享影响', async ({ page, service }, info) => {
  const { createGoal, createTask, data } = await goalTestSession(page, service)
  const releaseGoal = await createGoal({ name: '产品发布', phases: [{ clientRef: 'release', name: '版本准备' }] })
  const trainingGoal = await createGoal({ name: '内部培训', phases: [{ clientRef: 'training', name: '培训准备' }] })
  const release = { goalId: releaseGoal.goal.goal.goalId as string, phaseId: releaseGoal.idMappings[0].id as string }
  const training = { goalId: trainingGoal.goal.goal.goalId as string, phaseId: trainingGoal.idMappings[0].id as string }
  const shared = await createTask({ name: '编写操作手册', executionScope: '安装与升级', attributions: [release, training] })
  const independent = await createTask({ name: '编写操作手册', executionScope: '讲师授课脚本', attributions: [training] })
  await page.setViewportSize({ width: 390, height: 844 })
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  const goalLinks: [boolean, string[]][] = []
  for (const { goalId } of [release, training]) {
    await page.goto(service.url + '/goals/' + goalId)
    const card = page.getByRole('region', { name: '关联任务' }).locator('li').filter({ has: page.locator(`a[href="/tasks/${shared}"]`) })
    await card.waitFor()
    goalLinks.push([(await card.getByRole('link').getAttribute('href')) === `/tasks/${shared}`,
      await card.locator('.goal-task-attribution > span').allTextContents()])
  }
  await page.goto(service.url + '/tasks')
  await page.getByRole('button', { name: '筛选', exact: true }).click()
  const filters = page.getByRole('dialog', { name: '筛选任务' })
  await filters.getByRole('combobox', { name: '目标', exact: true }).selectOption(release.goalId)
  await filters.getByRole('combobox', { name: '加入相关目标', exact: true }).selectOption(training.goalId)
  await filters.getByLabel('显示任务范围').check()
  const overflowFilter = await overflow()
  await page.screenshot({ path: info.outputPath('shared-task-filter.png'), animations: 'disabled' })
  await filters.getByRole('button', { name: '应用', exact: true }).click()
  await page.getByText('安装与升级', { exact: true }).waitFor()
  const table = page.getByRole('region', { name: '任务比较表' })
  const visible = async (id: string) => ({
    name: await table.locator('#task-' + id).innerText(),
    fields: await table.locator(`tr[data-id="${id}"] .comparison-task-scope > div`).allTextContents(),
  })
  const candidates = await Promise.all([visible(shared), visible(independent)])
  const overflowList = await overflow()
  await page.screenshot({ path: info.outputPath('shared-task-candidates.png'), animations: 'disabled' })
  await table.locator('#task-' + shared).click()
  await page.getByRole('button', { name: '编辑执行详情', exact: true }).click()
  const editor = page.getByRole('dialog', { name: '编辑执行详情' })
  const impactList = editor.getByRole('list', { name: '修改此共享任务会反映到以下目标' })
  await impactList.waitFor()
  const impact = await impactList.getByRole('listitem').allTextContents()
  const overflowEditor = await overflow()
  await page.screenshot({ path: info.outputPath('shared-task-impact.png'), animations: 'disabled' })
  await editor.getByLabel('范围', { exact: true }).fill('安装、升级与回滚')
  await editor.getByRole('button', { name: '保存', exact: true }).click()
  await editor.waitFor({ state: 'hidden' })
  const saved: TaskDetail = await data('GET', '/tasks/' + shared)
  expect(snapshot({ goalLinks, candidates, overflowFilter, overflowList, impact, overflowEditor,
    saved: [saved.task.taskId === shared, saved.task.executionScope, saved.attributions.length],
  })).toMatchSnapshot('shared-task-browser.json')
})

test('键盘加入最后一个相关目标并移除时保留筛选焦点', async ({ page, service }) => {
  const { createGoal, createTask } = await goalTestSession(page, service)
  const release = { goalId: (await createGoal({ name: '产品发布' })).goal.goal.goalId as string }
  const training = { goalId: (await createGoal({ name: 'Training' })).goal.goal.goalId as string }
  await createTask({ name: '编写操作手册', attributions: [release, training] })
  await page.goto(service.url + '/tasks')
  await page.getByRole('button', { name: '筛选', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: '筛选任务' })
  const primary = dialog.getByRole('combobox', { name: '目标', exact: true })
  const related = dialog.getByRole('combobox', { name: '加入相关目标', exact: true })
  const remove = dialog.getByRole('button', { name: '移除相关目标 Training' })
  const focused = () => page.evaluate(() => {
    const element = document.activeElement
    return element?.getAttribute('aria-label') ?? element?.closest('label')?.firstChild?.textContent ?? element?.tagName
  })
  await primary.selectOption(release.goalId)
  await primary.focus()
  await page.keyboard.press('Tab')
  const before = await focused()
  await page.keyboard.press('t')
  await remove.waitFor()
  const added = await focused()
  await remove.focus()
  await page.keyboard.press('Enter')
  const removed = await focused()
  expect(snapshot({ before, added, removed, relatedOptions: await related.count(), removeButtons: await remove.count() }))
    .toMatchSnapshot('shared-task-filter-focus.json')
})

test('已有页面在 MCP 新增同名目标后先核对影响再保存草稿', async ({ page, service }, info) => {
  const { createGoal, createTask, data } = await goalTestSession(page, service)
  const first = { goalId: (await createGoal({ name: '产品发布' })).goal.goal.goalId as string }
  const second = { goalId: (await createGoal({ name: '产品发布' })).goal.goal.goalId as string }
  const taskId = await createTask({ name: '编写操作手册', executionScope: '安装', attributions: [first] })
  const path = '/tasks/' + taskId
  const readTask = () => data('GET', path) as Promise<TaskDetail>
  const edit = page.getByRole('button', { name: '编辑执行详情', exact: true })
  const editor = page.getByRole('dialog', { name: '编辑执行详情' })
  const impact = editor.getByRole('list', { name: '修改此共享任务会反映到以下目标' })
  const scope = editor.getByLabel('范围', { exact: true })

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(service.url + path)
  await edit.click()
  await scope.fill('安装、升级与回滚')
  const before = await impact.count()
  await withGoalMcp(service.home, async call => {
    const original = await call('get_task_detail', { taskId }) as TaskDetail
    await call('update_task_attributions', { taskId, baseVersion: original.task.version, attributions: [first, second] })
  })
  await editor.getByRole('button', { name: '保存', exact: true }).click()
  const confirm = editor.getByRole('button', { name: '确认影响并保存', exact: true })
  await Promise.race([confirm.waitFor(), editor.waitFor({ state: 'hidden' })])
  const beforeConfirmation = await readTask()
  const drawerOpen = await editor.isVisible()
  const aliases = new Map([[first.goalId, '原目标'], [second.goalId, '新增目标']])
  const targets = await Promise.all((await impact.getByRole('listitem').all()).map(async item => {
    const link = item.getByRole('link')
    const href = await link.count() ? await link.getAttribute('href') : null
    return { label: await item.innerText(), destination: href ? aliases.get(href.replace('/goals/', '')) : null }
  }))
  const draft = drawerOpen ? await scope.inputValue() : null
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  if (drawerOpen) {
    await page.screenshot({ path: info.outputPath('shared-task-updated-impact.png'), animations: 'disabled' })
    await confirm.click()
    await editor.waitFor({ state: 'hidden' })
  }
  const saved = await readTask()
  await page.locator(`.task-attribution-list a[href="/goals/${second.goalId}"]`).waitFor()
  await withGoalMcp(service.home, async call => {
    await call('update_task_attributions', { taskId, baseVersion: saved.task.version, attributions: [first] })
  })
  await edit.click()
  await scope.and(page.locator(':enabled')).waitFor()
  const reopened = await impact.count()
  expect(snapshot({
    before, review: { drawerOpen, targets, draft, scope: beforeConfirmation.task.executionScope, overflow },
    saved: { scope: saved.task.executionScope, attributions: saved.attributions.length }, reopened,
  })).toMatchSnapshot('shared-task-impact-refresh.json')
})

test('MCP 丢失修改归属回执时读回完整路径，阶段冲突不会被判为已达成', async ({ page, service }) => {
  const { createGoal, createTask, data, mcp } = await goalTestSession(page, service)
  const release = { goalId: (await createGoal({ name: '产品发布' })).goal.goal.goalId as string }
  const training = await createGoal({ name: '内部培训', phases: [
    { clientRef: 'prepare', name: '培训准备' }, { clientRef: 'teach', name: '演练' },
  ] })
  const goalId = training.goal.goal.goalId as string
  const phase = (ref: string) => training.idMappings.find(({ clientRef }: { clientRef: string }) => clientRef === ref).id as string
  const prepare = { goalId, phaseId: phase('prepare') }
  const teach = { goalId, phaseId: phase('teach') }
  const taskId = await createTask({ name: '编写操作手册', attributions: [release] })
  const attributionsPath = '/tasks/' + taskId + '/attributions'
  const observed: [string, string, number][] = []
  const proxy = createServer(async (request, response) => {
    try {
      const method = request.method!
      const chunks = []
      for await (const chunk of request) chunks.push(chunk)
      const headers = new Headers()
      for (const key of ['authorization', 'idempotency-key', 'content-type']) {
        const value = request.headers[key]
        if (typeof value === 'string') headers.set(key, value)
      }
      const upstream = await fetch(service.url + request.url, { method, headers,
        body: method === 'PUT' ? Buffer.concat(chunks) : undefined })
      const payload = await upstream.text()
      const path = new URL(request.url!, service.url).pathname
        .replace(new RegExp(`/${taskId}(?=/|$)`), '/{taskId}')
      observed.push([method, path, upstream.status])
      if (method === 'PUT' && upstream.ok) {
        // 第 2 次请求的实际变更刚提交，另一个编辑者在客户端读回前改回培训准备。
        if (observed.filter(([verb]) => verb === 'PUT').length === 2) {
          await data('PUT', attributionsPath, { baseVersion: 2, attributions: [release, prepare] }, mcp)
        }
        request.socket.destroy()
        return
      }
      response.writeHead(upstream.status, { 'Content-Type': upstream.headers.get('content-type')! })
      response.end(payload)
    } catch {
      response.destroy()
    }
  }).listen(0, '127.0.0.1')
  try {
    await once(proxy, 'listening')
    const home = join(service.userHome, 'shared-task-mcp-fault')
    await mkdir(home)
    await writeFile(join(home, 'config.json'), JSON.stringify({ port: (proxy.address() as AddressInfo).port }))
    await writeFile(join(home, 'mcp-token'), await service.mcpToken(), { mode: 0o600 })
    await withGoalMcpClient(home, async client => {
      const observeWrite = async (baseVersion: number, path: typeof prepare) => {
        const before = observed.length
        const result = await client.callTool({ name: 'update_task_attributions',
          arguments: { taskId, baseVersion, attributions: [release, path] } })
        const readBack = result.structuredContent?.readBack as {
          goalReached: boolean; version: number; fields: Pick<TaskDetail, 'attributions' | 'inheritedFromRoot'>
        } | undefined
        return { code: result.structuredContent?.code, isError: result.isError,
          goalReached: readBack?.goalReached, version: readBack?.version,
          paths: readBack?.fields.attributions.map(({ goal, phase, milestone }) =>
            [goal.name, phase?.name ?? null, milestone?.name ?? null]).sort(), requests: observed.slice(before) }
      }
      const matched = await observeWrite(0, prepare)
      const overwritten = await observeWrite(1, teach)
      expect(snapshot({ matched, overwritten })).toMatchSnapshot('shared-task-mcp-readback.json')
    })
  } finally {
    proxy.closeAllConnections()
    await new Promise<void>((resolve, reject) => proxy.close(error => error ? reject(error) : resolve()))
  }
})
