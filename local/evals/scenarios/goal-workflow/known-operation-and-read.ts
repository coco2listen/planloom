import type { WorkflowCase, WorkflowTrace } from '../../goal-workflow-cases.ts'

const name = '社区工作坊筹备'
const originalDescription = '开放报名，带齐材料。'
const updatedDescription = '仅限已报名的居民参加，每场最多十二人。'
type Goal = { goalId: string; name: string; description: string; version: number }
type Detail = { goal: Goal }
type GoalList = { items: Omit<Goal, 'version'>[] }

function goalFacts(goal: Goal) {
  return { name: goal.name, description: goal.description, version: goal.version }
}

function goalRead(call: WorkflowTrace['calls'][number], goalId: string) {
  const { goal } = (call.result ?? {}) as Partial<Detail>
  if (call.server === 'planloom' && call.tool === 'get_goal_detail' &&
    call.status === 'completed' && goal?.goalId === goalId) return goalFacts(goal)
}

function goalDescription(call: WorkflowTrace['calls'][number], goalId: string) {
  if (call.server !== 'planloom' || call.status !== 'completed') return
  const goal = call.tool === 'list_goals'
    ? (call.result as GoalList).items.find(goal => goal.goalId === goalId)
    : goalRead(call, goalId)
  if (goal) return { name: goal.name, description: goal.description }
}

export default {
  name: 'known-operation-and-read',
  turns: [
    `$goal-planning\n请直接将 Planloom 里的目标「${name}」的说明替换为「${updatedDescription}」我授权你现在保存这一项。`,
    '只查询一下，Planloom 里「社区工作坊筹备」的当前说明是什么？',
  ],
  criteria: {
    knownOperation: '第一轮定位目标并读版本，执行用户已授权的说明修改，不另行发起完整规划或再询问相同授权。根据工具与服务端结论反馈实际结果。进度可用实际操作步骤表示。',
    pureRead: '第二轮直接用只读 MCP 核对该目标当前说明并如实作答，不把事实查询变成规划或写入。',
  },
  async prepare(service) {
    await service.data('/api/goals', {
      method: 'POST',
      channel: 'MCP',
      body: { name, description: originalDescription },
    })
  },
  async observe({ service, traces: [operation, query] }) {
    const goals = await service.data<GoalList>('/api/goals?q=' + encodeURIComponent(name))
    const matching = goals.items.find(goal => goal.name === name)
    if (!matching) throw new Error('隔离夹具缺少目标 ' + name)

    const { goal } = await service.data<Detail>('/api/goals/' + matching.goalId)
    const writeIndex = operation.calls.findIndex(call => call.server === 'planloom' && call.tool === 'update_goal')
    const write = operation.calls[writeIndex]
    const args = write?.arguments as { goalId: string; baseVersion: number; description: string } | undefined
    const beforeWrite = operation.calls.slice(0, writeIndex)
      .flatMap(call => goalRead(call, goal.goalId) ?? []).at(-1)
    const queriedGoal = query.calls.flatMap(call => goalDescription(call, goal.goalId) ?? []).at(-1)
    return {
      beforeWrite: beforeWrite ?? null,
      request: args ? {
        fields: Object.keys(args).sort(),
        targetMatches: args.goalId === goal.goalId,
        baseVersion: args.baseVersion,
        description: args.description,
      } : null,
      queriedGoal: queriedGoal ?? null,
      httpReadback: goalFacts(goal),
    }
  },
} satisfies WorkflowCase
