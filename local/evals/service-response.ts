import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { mkdir, mkdtemp, rename, symlink } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { absoluteSetting, anchorTime, isolatedRoot, IsolatedInstance } from './instance.ts'
import { interceptMcpResponses } from './mcp-response-fixture.ts'
import { compareSnapshot } from './snapshots.ts'

const base = fileURLToPath(new URL('.', import.meta.url))
const output = absoluteSetting('PLANLOOM_EVAL_OUTPUT', join(base, '.runs'))
const jar = absoluteSetting('PLANLOOM_TEST_JAR', resolve(base, '../../server/target/planloom-0.0.1.jar'))
const mcpEntry = absoluteSetting('PLANLOOM_EVAL_MCP', resolve(base, '../dist/planloom-mcp.js'))
const scenarios = {
  'known-failures': knownFailures,
  'health-reload': healthReload,
  'write-disconnect': writeDisconnect,
}

type GoalRow = { goalId: string; name: string; description: string | null }
type Schedule = {
  focusMinutes: number; restMinutes: number; researchAdviceEnabled: boolean
  days: { configured: boolean; budget: { allocatableMinutes: number | null } }[]
}
type ToolResult = Awaited<ReturnType<Client['callTool']>>

function result(value: ToolResult) {
  return { isError: value.isError === true, data: value.structuredContent }
}

async function connect(path: string, service: IsolatedInstance) {
  const client = new Client({ name: 'planloom-service-response-eval', version: '1.0.0' })
  await client.connect(new StdioClientTransport({
    command: process.execPath, args: [path], env: { PLANLOOM_HOME: service.app },
  }))
  return client
}

async function healthReload(root: string, service: IsolatedInstance) {
  const entry = join(root, 'planloom-mcp.js')
  await symlink(absoluteSetting('PLANLOOM_EVAL_LEGACY_MCP'), entry)
  const retained = await connect(entry, service)
  try {
    const oldTool = (await retained.listTools()).tools.find(tool => tool.name === 'get_health')
    const next = join(root, 'next-mcp.js')
    await symlink(mcpEntry, next)
    await rename(next, entry)
    await service.start(jar)
    const { status, body } = await service.request<{
      code: string; data: { pid: number; service: string; status: string }
    }>('/api/health', { channel: 'MCP' })
    const oldHealth = await retained.callTool({ name: 'get_health', arguments: {} })
    const restarted = await connect(entry, service)
    try {
      const freshHealth = await restarted.callTool({ name: 'get_health', arguments: {} })
      const health = freshHealth.structuredContent as { status?: string; pid?: number } | undefined
      const newTool = (await restarted.listTools()).tools.find(tool => tool.name === 'get_health')
      return {
        server: { status, code: body.code, fields: Object.keys(body.data).sort(), health: body.data.status },
        retained: { toolDescription: oldTool?.description, ...result(oldHealth) },
        restarted: {
          toolDescription: newTool?.description, isError: freshHealth.isError === true,
          status: health?.status, sameServerPid: health?.pid === body.data.pid,
        },
      }
    } finally {
      await restarted.close()
    }
  } finally {
    await retained.close()
  }
}

async function knownFailures(_root: string, service: IsolatedInstance) {
  await service.start(jar)
  await service.configureBusinessDay()
  const existing = '隔离读取验收'
  const attempted = '隔离写入验收'
  const { goal: { goal: { goalId } } } = await service.data<{ goal: { goal: GoalRow } }>('/api/goals', {
    method: 'POST', channel: 'MCP', body: { name: existing },
  })
  const scheduleDate = '2026-03-19'
  const schedulePath = '/api/schedule/effective?from=' + scheduleDate + '&to=' + scheduleDate
  const attempts: { key?: string; body: string; status: number }[] = []
  let corruptedReadStatus: number | undefined
  let corruptedScheduleStatus: number | undefined
  const close = await interceptMcpResponses(service, ({ method, pathname, status, payload, requestBody, idempotencyKey }) => {
    if (pathname === '/api/goals/' + goalId) {
      corruptedReadStatus = status
      return { ...payload, data: null }
    }
    if (pathname === '/api/schedule/effective') {
      corruptedScheduleStatus = status
      const { days } = payload.data as Schedule
      return { ...payload, data: { days } }
    }
    if (method === 'POST' && pathname === '/api/goals') {
      attempts.push({ key: idempotencyKey, body: requestBody, status })
      return { ...payload, data: null }
    }
  })
  try {
    const client = await connect(mcpEntry, service)
    try {
      const invalidRead = await client.callTool({ name: 'get_goal_detail', arguments: { goalId } })
      const invalidSchedule = await client.callTool({
        name: 'get_effective_schedule', arguments: { from: scheduleDate, to: scheduleDate },
      })
      const uncertainWrite = await client.callTool({
        name: 'create_goal', arguments: { name: attempted, description: '服务提交后收到无法校验的响应' },
      })
      const [detail, schedule, goals] = await Promise.all([
        service.data<{ goal: GoalRow }>('/api/goals/' + goalId),
        service.data<Schedule>(schedulePath),
        service.data<{ items: GoalRow[] }>('/api/goals?status=ALL&includeArchived=true'),
      ])
      const saved = goals.items.filter(goal => goal.name === attempted)
      const history = saved.length === 1
        ? await service.data<{ items: { channel: string; operationType: string }[] }>('/api/history/GOAL/' + saved[0].goalId)
        : undefined
      return {
        genericRead: { httpStatus: corruptedReadStatus, ...result(invalidRead), directReadback: detail.goal.name },
        legacySchedule: {
          httpStatus: corruptedScheduleStatus, ...result(invalidSchedule),
          directReadback: {
            focusMinutes: schedule.focusMinutes, restMinutes: schedule.restMinutes,
            researchAdviceEnabled: schedule.researchAdviceEnabled, configured: schedule.days[0].configured,
            allocatableMinutes: schedule.days[0].budget.allocatableMinutes,
          },
        },
        unverifiedWrite: {
          ...result(uncertainWrite),
          attempts: attempts.map(({ status, key, body }) => ({
            status, sameKey: Boolean(key) && key === attempts[0].key, sameBody: body === attempts[0].body,
          })),
          directReadback: {
            count: saved.length, descriptions: saved.map(goal => goal.description),
            history: history?.items.map(({ channel, operationType }) => ({ channel, operationType })),
          },
        },
      }
    } finally {
      await client.close()
    }
  } finally {
    await close()
  }
}

async function writeDisconnect(_root: string, service: IsolatedInstance) {
  await service.start(jar)
  const name = '确认丢失响应的目标'
  const requests: { key?: string; body: string; status: number; goalId?: string; dropped: boolean }[] = []
  const close = await interceptMcpResponses(service, ({ method, pathname, status, payload, requestBody, idempotencyKey }) => {
    if (method !== 'POST' || pathname !== '/api/goals') return
    const created = payload.data as { goal?: { goal?: GoalRow } } | undefined
    const dropped = requests.length === 0
    requests.push({ key: idempotencyKey, body: requestBody, status, goalId: created?.goal?.goal?.goalId, dropped })
    if (dropped) return null
  })
  try {
    const client = await connect(mcpEntry, service)
    try {
      const call = await client.callTool({
        name: 'create_goal',
        arguments: { name, tasks: [{ clientRef: 'checklist', name: '准备清单', attribution: {} }] },
      })
      const receipt = call.structuredContent as {
        outcome?: string; data?: { goal: { goal: GoalRow }; idMappings: { clientRef: string; id: string; type: string }[] }
      } | undefined
      const { items: goals } = await service.data<{ items: GoalRow[] }>('/api/goals?status=ALL&includeArchived=true')
      const saved = goals.filter(goal => goal.name === name)
      const goalId = saved[0]?.goalId
      const [tasks, history] = goalId ? await Promise.all([
        service.data<{ items: { taskId: string; name: string }[] }>('/api/tasks?status=ALL&includeArchived=true'),
        service.data<{ items: { channel: string; operationType: string }[] }>('/api/history/GOAL/' + goalId),
      ]) : [undefined, undefined]
      return {
        attempts: requests.map(request => ({
          status: request.status, dropped: request.dropped,
          sameKey: !!request.key && request.key === requests[0].key,
          sameBody: request.body === requests[0].body,
          sameSavedGoal: !!goalId && request.goalId === goalId,
        })),
        receipt: {
          isError: call.isError === true, outcome: receipt?.outcome,
          matchesSavedGoal: !!goalId && receipt?.data?.goal.goal.goalId === goalId,
          mappings: receipt?.data?.idMappings.map(({ clientRef, id, type }) => ({
            clientRef, type, savedTask: tasks?.items.find(task => task.taskId === id)?.name,
          })),
        },
        saved: {
          goals: saved.map(goal => goal.name),
          tasks: tasks?.items.map(task => task.name),
          goalHistory: history?.items.map(({ channel, operationType }) => ({ channel, operationType })),
        },
      }
    } finally {
      await client.close()
    }
  } finally {
    await close()
  }
}

const names = process.argv.length > 2 ? process.argv.slice(2) : ['known-failures']
await mkdir(output, { mode: 0o700, recursive: true })
for (const name of names) {
  if (!Object.hasOwn(scenarios, name)) throw new Error('未知场景 ' + name)
  const run = scenarios[name as keyof typeof scenarios]
  const scenario = 'MCP-response-' + name
  const evidence = await mkdtemp(join(output, scenario + '-'))
  await isolatedRoot(async root => {
    const service = new IsolatedInstance(root, join(evidence, 'server.log'))
    await service.prepare(anchorTime)
    try {
      const projection = await run(root, service)
      await compareSnapshot(join(base, 'expected', scenario + '.snap'), evidence, projection)
      console.log('Verified ' + scenario + ' · ' + evidence)
    } finally {
      await service.stop()
    }
  })
}
