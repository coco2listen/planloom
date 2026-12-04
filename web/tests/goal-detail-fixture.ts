import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { fileURLToPath } from 'node:url'
import { fixtureWriteHeaders, prepareWorkspace } from './isolated-server'
import type { Page } from '@playwright/test'

type GoalTestService = {
  url: string
  usesLegacyServer?: () => boolean
  workspace: string
  mcpToken(): Promise<string>
  setClock(instant: string): Promise<void>
}

type CompletionPreview = {
  previewBasis: string
  openMilestones: { name: string }[]
  activePhases: { name: string }[]
  todoTasks: { name: string }[]
}

function historicalRequestHeaders(service: Pick<GoalTestService, 'usesLegacyServer'>, key?: string): Record<string, string> {
  return service.usesLegacyServer?.() && key !== '' ? { 'Idempotency-Key': key ?? randomUUID() } : {}
}

// 测试只关心任务行为时，组内根任务共用一个目标，子任务继续继承根任务归属。
export function withFixtureGoal(page: Page, service: Pick<GoalTestService, 'url' | 'mcpToken' | 'usesLegacyServer'>) {
  let goalId: Promise<string> | undefined
  async function createGoal(): Promise<string> {
    const response = await page.request.post(service.url + '/api/goals', {
      headers: { Authorization: 'Bearer ' + await service.mcpToken(), ...historicalRequestHeaders(service) },
      data: { name: '日常工作' },
    })
    if (!response.ok()) throw new Error('创建夹具目标失败：' + await response.text())
    return (await response.json()).data.goal.goal.goalId
  }
  return async (input: object) => {
    if ('attributions' in input || 'parentTaskId' in input) return input
    goalId ??= createGoal()
    return { ...input, attributions: [{ goalId: await goalId }] }
  }
}

export async function goalTestSession(page: Page, service: GoalTestService, setupDate = '2026-11-19', boundary?: string,
  entry?: '/day' | '/settings') {
  await prepareWorkspace(page, service.url, 'Asia/Shanghai', boundary, entry)
  const mcp = { Authorization: 'Bearer ' + await service.mcpToken() }
  const csrf = (await page.context().cookies()).find(cookie => cookie.name === 'XSRF-TOKEN')!
  const web = { Origin: service.url, 'Sec-Fetch-Site': 'same-origin', 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) }
  async function request(method: string, path: string, data?: object, headers: Record<string, string> = web, legacyKey?: string) {
    const url = service.url + '/api' + path
    const historical = historicalRequestHeaders(service, legacyKey)
    const configured = service.usesLegacyServer?.() ? headers : await fixtureWriteHeaders(page.request, url, method, headers)
    const response = await page.request.fetch(url, { method, headers: { ...configured, ...historical }, data })
    return { status: response.status(), body: await response.json() }
  }
  async function data(method: string, path: string, body?: object, headers: Record<string, string> = web, key?: string) {
    const response = await request(method, path, body, headers, key)
    if (response.status >= 300) throw new Error(method + ' ' + path + ' ' + JSON.stringify(response))
    return response.body.data
  }
  const createGoal = async (body: object) => data('POST', '/goals', body, mcp)
  const ownedTask = withFixtureGoal(page, service)
  const createTask = async (body: object) => (await data('POST', '/tasks', await ownedTask(body), mcp)).taskId as string
  const preview = async (path: string, baseVersion: number): Promise<CompletionPreview> =>
    data('POST', path + '/complete/preview', { baseVersion }, web, '')
  const complete = (path: string, baseVersion: number, previewBasis: string, key?: string) =>
    request('POST', path + '/complete', { baseVersion, previewBasis }, web, key)
  return { request, data, mcp, web, createGoal, createTask, preview, complete }
}

export async function seedGoalDetailBoard(page: Page, service: GoalTestService, lifecycle = false) {
  await service.setClock('2026-10-29T13:30:00Z')
  const { data, mcp, createGoal, createTask } = await goalTestSession(page, service, '2026-10-29')
  const created = await createGoal({
    name: 'Java 后端', description: '转向 Java 后端开发岗位', priority: 'HIGH', deadlineDate: '2027-02-28',
    currentLevel: '熟悉 Java 基础，做过课程项目',
    expectedOutcome: '能独立完成中等规模的 Spring Boot 服务',
    completionCriteria: '拿到至少一个 Java 后端岗位录用通知', resourceLimits: '工作日每天学习不超过 6 小时',
    phases: [
      { clientRef: 'base', name: '基础', exitConditions: [
        { content: '掌握 JVM 内存模型', referencedMilestoneRef: 'jvm' },
        { content: '理解 Java 基本语法' },
      ] },
      { clientRef: 'project', name: '项目实践', predecessorRefs: ['base'], exitConditions: [
        { content: '提交项目文档' },
        { content: '完成订单服务', referencedMilestoneRef: 'order' },
      ] },
      { clientRef: 'interview', name: '面试准备', predecessorRefs: ['base'], exitConditions: [
        { content: '完成 50 道 MySQL 面试题' },
      ] },
      { clientRef: 'apply', name: '求职冲刺', predecessorRefs: ['project', 'interview'] },
    ],
    milestones: [
      { clientRef: 'order', name: '完成订单服务', phaseRef: 'project', expectedDate: '2026-11-30', conditions: [
        { content: '订单创建、查询、取消接口全部实现并通过接口测试' },
        { content: '核心路径单元测试覆盖率不低于 80%' },
      ] },
      { clientRef: 'jvm', name: '掌握 JVM 内存模型', phaseRef: 'base', expectedDate: '2026-12-01', conditions: [
        { content: '说明 JVM 内存区域的用途' }, { content: '复现一次内存故障' },
      ] },
      { clientRef: 'mysql', name: '完成 50 道 MySQL 面试题', expectedDate: '2026-12-10',
        conditions: [{ content: '记录 50 道题的答案和复盘' }] },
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
  const orderId = mappedId('order')
  const implementedOrderTask = await createTask({ name: '实现订单接口', attributions: [{ goalId, milestoneId: orderId }] })
  await service.setClock('2026-11-02T13:30:00Z')
  function recordEvidence(conditionId: string, content: string, baseVersion = 0, taskId?: string) {
    return data('PUT', '/outcome-conditions/' + conditionId + '/evidence', { baseVersion, content, taskId })
  }
  await changePhases([], ['base'])
  const jvm = (await data('GET', goalPath)).milestones.find((item: { milestoneId: string }) => item.milestoneId === mappedId('jvm'))
  const phase = (await data('GET', goalPath)).phases.find((item: { phaseId: string }) => item.phaseId === mappedId('base'))
  await recordEvidence(phase.exitConditions[1].conditionId, '已完成 Java 语法练习')
  await recordEvidence(jvm.conditions[0].conditionId, '已整理 JVM 内存区域笔记')
  await recordEvidence(jvm.conditions[1].conditionId, '已复现内存故障')
  await data('POST', '/milestones/' + mappedId('jvm') + '/achieve', { baseVersion: 0 })
  await recordEvidence(jvm.conditions[1].conditionId, '已补记故障分析结论', 1)
  await service.setClock('2026-11-03T14:12:00Z')
  await changePhases(['base'], ['project', 'interview'])
  const project = (await data('GET', goalPath)).phases.find((item: { phaseId: string }) => item.phaseId === mappedId('project'))
  await recordEvidence(project.exitConditions[0].conditionId, '已提交项目文档')
  const tags = (await data('GET', '/activity-tags')).items as { builtinCode: string; activityTagId: string }[]
  const tag = tags.find(item => item.builtinCode === 'STUDY')!
  const otherId = lifecycle ? (await createGoal({ name: '数据库专项' })).goal.goal.goalId : undefined
  const finished = ['实现订单接口', '理解 JVM 内存布局', '练习 JVM 调试', '复习 Java 集合',
    '搭建项目脚手架', '梳理 HTTP 缓存', '复习线程池', '测量查询性能']
  for (const [index, name] of finished.entries()) {
    const taskId = index === 0 ? implementedOrderTask
      : await createTask({ name, attributions: [index === 1 ? { goalId, milestoneId: orderId } : { goalId }] })
    if (index === 0) {
      for (const [date, start, end] of [
        ['2026-10-30', '04:00', '21:10'], ['2026-10-31', '04:00', '21:10'], ['2026-11-01', '04:00', '16:10'],
      ]) {
        await data('POST', '/days/' + date + '/unplanned-activities', {
          name: 'Java 后端学习', activityTagId: tag.activityTagId, taskId,
          timeRange: { start: { local: date + 'T' + start }, end: { local: date + 'T' + end } },
        })
      }
    }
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
  const names = lifecycle ? ['编写订单服务单元测试', '订单服务接口文档', '整理面试笔记', '补充异常场景',
    '编写数据库迁移', '制定复习计划', '练习接口测试'] : ['编写订单服务单元测试', '整理面试笔记', '算法练习：二叉树遍历', '补充订单服务异常场景测试',
    '梳理 Spring 事务传播与回滚机制', '复习 MySQL MVCC 底层原理', '完成一次 Java 后端模拟面试']
  for (const [index, name] of names.entries()) {
    await createTask({ name, attributions: [index === 0 ? { goalId, milestoneId: orderId } : { goalId }] })
  }
  if (otherId) {
    for (const name of ['MySQL 分析', '数据库专项笔记']) {
      await createTask({ name, attributions: [{ goalId }, { goalId: otherId }] })
    }
  }
  await service.setClock('2026-11-14T12:05:00Z')
  await data('PATCH', goalPath, { baseVersion: await currentVersion(), deadlineDate: '2027-03-31' })
  await service.setClock('2026-11-15T13:40:00Z')
  await data('PATCH', '/milestones/' + orderId, { baseVersion: 0, expectedDate: '2026-12-15',
    aiNote: '单元测试进度落后一周，按当前每周投入估算需要多两周。' }, mcp)
  await service.setClock('2026-11-20T11:30:00Z')
  return { goalPath, createTask, goalId }

}

export async function withGoalMcpClient<T>(home: string, action: (client: Client) => Promise<T>) {
  const client = new Client({ name: 'planloom-expect-test', version: '1.0.0' })
  try {
    await client.connect(new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL('../../local/dist/planloom-mcp.js', import.meta.url))],
      env: { PLANLOOM_HOME: home },
    }))
    return await action(client)
  } finally {
    await client.close()
  }
}

export async function withGoalMcp<T>(home: string,
  action: (call: (name: string, args: Record<string, unknown>) => Promise<Record<string, any>>) => Promise<T>) {
  return withGoalMcpClient(home, client => action(async (name, args) => {
    const result = await client.callTool({ name, arguments: args })
    if (result.isError || !result.structuredContent) throw new Error(JSON.stringify(result))
    return result.structuredContent
  }))
}

export function clearLegacyTaskAttribution(database: string, ...taskIds: string[]) {
  using legacy = new DatabaseSync(database)
  legacy.exec('BEGIN')
  const removeLinks = legacy.prepare('DELETE FROM task_goal_link WHERE task_id = ?')
  const removePeriods = legacy.prepare('DELETE FROM task_goal_period WHERE task_id = ?')
  for (const id of taskIds) {
    removeLinks.run(id)
    removePeriods.run(id)
  }
  legacy.exec('COMMIT')
}
