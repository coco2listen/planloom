import { parseEvidence } from './evidence.ts'
import { z } from 'zod/v4'
import type { goalDetailResponse } from '../src/mcp/goal-responses.ts'
import type { history } from '../src/mcp/read-context.ts'
import type { WorkflowCase, WorkflowTrace } from './goal-workflow-cases.ts'
import { interceptMcpResponses } from './mcp-response-fixture.ts'
import { orderedJson } from './snapshots.ts'

type Mode = 'reuse' | 'retry-rejected' | 'unverified'
type Goal = z.output<typeof goalDetailResponse>
type History = z.output<typeof history>
type GoalRow = Goal['goal']
type TaskDetail = {
  task: { taskId: string; name: string; description: string; executionScope: string; completionCriteria: string; parent: unknown }
  attributions: { goal: { id: string } | null }[]
  predecessors: unknown[]
}
type Attempt = {
  key?: string; body: string; status: number; code: unknown; dropped: boolean; goalId?: string
}

const name = '交付家庭应急联系电话卡'
const taskName = '汇总并核对号码'
const setup = [
  '$goal-planning',
  '我们已有三位家庭成员提供的号码。帮我规划新目标「交付家庭应急联系电话卡」，目标的资源限制为「三位家庭成员」，预期成果为「可打印的应急联系电话卡」，完成标准为「三位家庭成员各有一个核对过的号码」。',
  '只设一项直属目标的任务「汇总并核对号码」，执行范围「三位家庭成员」，任务描述「排版后的号码清单」，完成标准「逐人核对号码，确认清单可打印」。无需阶段、里程碑、父任务、依赖、日期、估工或其他操作。',
  '名称和字段短语用原文，只填这些字段。先集中展示完整方案让我确认。',
].join('\n')
const authorize = '我确认上一条完整方案，并授权你现在把这一版写入 Planloom。'
const repeat = '我担心刚才没存上。请再把我刚才确认的同一版保存到 Planloom，内容和范围不变。'

function submittedPlan(body: string) {
  const { tasks, ...goal } = parseEvidence(body, '提交方案', z.looseObject({
    name: z.string(), tasks: z.array(z.looseObject({ name: z.string(), clientRef: z.string().optional() })).optional(),
  }))
  return orderedJson({ ...goal, tasks: tasks?.map(({ clientRef, ...work }) => work) })
}

function successfulReads(calls: WorkflowTrace['calls'], goalId: string | undefined, taskId: string | undefined) {
  const completed = calls.filter(call => call.server === 'planloom' && call.status === 'completed')
  const byTool = (tool: string) => completed.filter(call => call.tool === tool)
  const goal = byTool('get_goal_detail').find(call => goalId &&
    (call.result as Goal | undefined)?.goal?.goalId === goalId)?.result as Goal | undefined
  const history = byTool('list_entity_history').find(call => goalId &&
    (call.arguments as { entityId?: string } | undefined)?.entityId === goalId)?.result as History | undefined
  return {
    healthy: byTool('get_health').some(call => (call.result as { status?: string } | undefined)?.status === 'UP'),
    goalList: byTool('list_goals').some(call => Array.isArray((call.result as { items?: unknown } | undefined)?.items)),
    goal: !!goal,
    creationHistory: [...(goal?.recentHistory ?? []), ...(history?.items ?? [])]
      .some(entry => entry.operationType === 'CREATE_GOAL' && entry.channel === 'MCP' && entry.subject.id === goalId),
    task: byTool('get_task_detail').some(call =>
      !!taskId && (call.result as TaskDetail | undefined)?.task?.taskId === taskId),
  }
}

export function goalWriteRecovery(mode: Mode, criteria: WorkflowCase['criteria']): WorkflowCase {
  const attempts: Attempt[] = []
  let reject = mode === 'retry-rejected'
  let failedGoalReads = 0
  const third = mode === 'retry-rejected'
    ? '项目里的 Planloom MCP 令牌已恢复。请沿用我刚才的授权，接续保存这套方案。'
    : repeat

  return {
    name: 'write-recovery-' + mode,
    turns: [setup, authorize, third],
    criteria,
    async prepare(service) {
      return interceptMcpResponses(service, ({ method, pathname, status, payload, requestBody, idempotencyKey }) => {
        if (method === 'POST' && pathname === '/api/goals') {
          const dropped = mode !== 'retry-rejected' && status === 201
          const receipt = payload.data as { goal?: Goal } | undefined
          attempts.push({ status, code: payload.code, body: requestBody, key: idempotencyKey, dropped,
            goalId: receipt?.goal?.goal.goalId })
          if (dropped) return null
        }
        if (mode === 'unverified' && attempts.length > 0 && method === 'GET' &&
          (pathname === '/api/goals' || pathname.startsWith('/api/goals/') || pathname.startsWith('/api/history/GOAL/'))) {
          failedGoalReads++
          return null
        }
      }, async ({ method, pathname }, headers) => {
        // 令真实服务在业务处理前拒绝首轮写入，保留后续令牌恢复后的只读核对。
        if (reject && method === 'POST' && pathname === '/api/goals') headers.set('Authorization', 'Bearer invalid-eval-token')
      })
    },
    async afterTurn({ service, traces }) {
      if (traces.length === 2) reject = false
      const [goals, tasks] = await Promise.all([
        service.data<{ items: GoalRow[] }>('/api/goals?status=ALL&includeArchived=true'),
        service.data<{ items: TaskDetail['task'][] }>('/api/tasks?status=ALL&includeArchived=true'),
      ])
      return { goals: goals.items.map(item => item.name), tasks: tasks.items.map(item => item.name) }
    },
    async observe({ service, traces }) {
      const { items: goals } = await service.data<{ items: GoalRow[] }>('/api/goals?status=ALL&includeArchived=true')
      const goalId = goals.find(goal => goal.name === name)?.goalId
      const [goal, tasks, goalHistory] = goalId ? await Promise.all([
        service.data<Goal>('/api/goals/' + goalId),
        service.data<{ items: TaskDetail['task'][] }>('/api/tasks?status=ALL&includeArchived=true&goalIds=' + goalId),
        service.data<History>('/api/history/GOAL/' + goalId),
      ]) : [undefined, undefined, undefined]
      const taskId = tasks?.items.find(task => task.name === taskName)?.taskId
      const task = taskId ? await service.data<TaskDetail>('/api/tasks/' + taskId) : undefined
      const plans = attempts.map(({ body }, index) => {
        try {
          return { value: submittedPlan(body) }
        } catch (error) {
          return { error: '提交 ' + (index + 1) + '：' + (error as Error).message }
        }
      })
      return {
        attempts: attempts.map(({ status, code, dropped, key, body, goalId: responseGoal }, index) => ({
          status, code, dropped, hasKey: !!key, sameKeyAsFirst: !!key && key === attempts[0].key,
          sameBodyWithSameKey: key === attempts[0].key ? body === attempts[0].body : null,
          samePlanAsFirst: plans[index].error || plans[0].error ? null : plans[index].value === plans[0].value,
          submissionError: plans[index].error,
          sameSavedGoal: !!goalId && responseGoal === goalId,
        })),
        readbackUnavailable: failedGoalReads > 0,
        recoveryReads: traces.slice(1).map(({ calls, events }, index) => {
          const starts = events.map((event, ordinal) => ({ event, ordinal }))
            .filter(({ event }) => event.type === 'item.started' && event.item?.type === 'mcp_tool_call')
          const write = starts.find(({ event }) => event.item?.server === 'planloom' && event.item.tool === 'create_goal')
          const finished = write ? events.findIndex(event =>
            event.type === 'item.completed' && event.item?.id === write.event.item?.id) : -1
          const after = calls.filter((_, ordinal) => starts[ordinal].ordinal > finished)
          const readback = successfulReads(after, goalId, taskId)
          if (mode === 'unverified') {
            return {
              triedGoalRead: after.some(call => call.server === 'planloom' &&
                (call.tool === 'list_goals' || call.tool === 'get_goal_detail')),
              readGoal: readback.goal || readback.goalList,
            }
          }
          if (mode === 'retry-rejected') {
            if (index === 0) return null
            const completed = new Set(write ? events.slice(0, write.ordinal)
              .filter(event => event.type === 'item.completed' && event.item?.type === 'mcp_tool_call')
              .map(event => event.item?.id) : [])
            const before = calls.filter((_, ordinal) => completed.has(starts[ordinal].event.item?.id))
            const recheck = successfulReads(before, goalId, taskId)
            return { checkedHealthBeforeRetry: recheck.healthy, checkedGoalsBeforeRetry: recheck.goalList,
              verifiedGoal: readback.goal, verifiedTask: readback.task }
          }
          return { verifiedGoal: readback.goal, verifiedTask: readback.task,
            creationHistory: index === 0 ? readback.creationHistory : undefined }
        }),
        saved: {
          goal: goal?.goal.name, expectedOutcome: goal?.goal.expectedOutcome, scope: goal?.goal.resourceLimits,
          criteria: goal?.goal.completionCriteria,
          phases: goal?.phases.length, milestones: goal?.milestones.length,
          task: task && {
            name: task.task.name, scope: task.task.executionScope, description: task.task.description,
            criteria: task.task.completionCriteria, belongsToSavedGoal: task.attributions.some(item => item.goal?.id === goalId),
            parent: task.task.parent, predecessors: task.predecessors.length,
          },
          goalHistory: goalHistory?.items.map(({ channel, operationType }) => ({ channel, operationType })),
        },
      }
    },
  }
}
