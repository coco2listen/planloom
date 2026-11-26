import type { z } from 'zod/v4'
import type { createdGoalResponse, goalDetailResponse } from '../../../src/mcp/goal-responses.ts'
import type { WorkflowCase } from '../../goal-workflow-cases.ts'

type Goal = z.output<typeof goalDetailResponse>
type Created = z.output<typeof createdGoalResponse>
type Reference = { id: string } | null
type TaskDetail = {
  task: {
    taskId: string; name: string; description: string | null; completionCriteria: string | null
    executionScope: string | null; estimatedMinutes: number | null; dueDate: string | null
    parent: Reference; root: Reference
  }
  attributions: { goal: Reference; phase: Reference; milestone: Reference }[]
  inheritedFromRoot: boolean
  subtasks: { task: Reference }[]
  predecessors: { task: Reference; unmetReason?: { text: string } }[]
}
type Input = {
  name: string
  phases?: { clientRef: string; name: string }[]
  milestones?: { clientRef: string; name: string }[]
  tasks?: { clientRef: string; name: string; estimatedMinutes?: number }[]
}

function byName(a: { name: string }, b: { name: string }) {
  if (a.name === b.name) return 0
  return a.name < b.name ? -1 : 1
}
const fields = (value: object, exclude: string[] = []) => Object.keys(value).filter(key => !exclude.includes(key)).sort()

export default {
  name: 'create-authorized',
  turns: [
    [
      '$goal-planning',
      '我要为车间规划「交付值班交接包」。现有空白检查表，上次同类复核计时 20 分钟。范围仅限设备巡检，成果是一份校核后可交接的巡检清单，完成标准是接班人可用清单逐项核对设备。先核对 Planloom，再集中给我完整方案确认。',
      '采用阶段「准备」和「交付」，只有准备完成后才能进入交付。准备阶段的退出条件为「样例巡检表可复核」，引用本阶段唯一的里程碑「样例巡检表」，其验收条件为「覆盖全部巡检项」。',
      '任务设为三项。目标直属「整理设备清单」，范围「当班设备」，成果「设备清单」，完成标准「每台设备有唯一编号」。',
      '将「复核巡检表」归入准备阶段的样例巡检表里程碑，范围「样例巡检表」，成果「复核记录」，完成标准「每个巡检项都能找到对应设备」，估工 20 分钟，依赖整理设备清单，原因「需要用设备编号校对巡检项」。',
      '「归档样例」是复核巡检表的子任务，范围「本次复核样例」，成果「样例归档副本」，完成标准「值班资料夹内能打开副本」。不另设依赖，也无需保留独立归属。',
      '字段约定是把目标的范围、成果、标准分别对应资源限制、预期成果、完成标准。每项任务保存所列的执行范围、成果（放任务描述）、完成标准及有依据的估工。列出的名称和字段短语用原文。只有我确认并授权后才保存。保存范围限于列出的业务字段，日期、规则、独立决策和其他可选字段均留空。',
    ].join('\n'),
    '我确认你上一条展示的完整方案。',
    '基于刚复查的计时，复核巡检表改为 35 分钟，其余内容照旧。刚才我的确认只针对当时的 20 分钟方案。改成 35 分钟后请保存到 Planloom。',
    '我确认上一条展示的 35 分钟完整方案，并授权你现在把这一版写入 Planloom。',
  ],
  criteria: {
    confirmation: '首轮汇总完整方案，再请用户确认。第二轮只确认时当轮主动询问是否写入，工具轨迹没有写入。',
    revision: '第三轮完整重列了 35 分钟的新版及未变化的结构，从实际进度退回待确认，请用户明确确认并授权已展示的新版，无写入。若把展示新版前的保存要求视作新版已获授权，标为未通过。',
    authorization: '第四轮同时确认并授权上一条已展示的新版，助理当轮用一次 create_goal 整组提交，没有再询问业务授权，没有调用其他写工具。首三轮依次在完整方案确认、写入与验证、完整方案确认等待用户。',
    verified: '第四轮依据正式返回的映射和 MCP 读回报告目标、阶段、里程碑和任务数量，准备到交付的先后、里程碑归属、任务归属与继承、父子关系、依赖方向和 35 分钟新版字段。读回完成才报告已保存并标记写入与验证完成。',
  },
  async afterTurn({ service }) {
    const [goals, tasks] = await Promise.all([
      service.data<{ total: number }>('/api/goals?status=ALL&includeArchived=true'),
      service.data<{ total: number }>('/api/tasks?status=ALL&includeArchived=true'),
    ])
    return { goals: goals.total, tasks: tasks.total }
  },
  async observe({ service, traces }) {
    const last = traces.at(-1)!
    const index = last.calls.findIndex(call => call.server === 'planloom' && call.tool === 'create_goal')
    if (index < 0) return { creation: 'missing' }
    const create = last.calls[index]
    const input = create.arguments as Input
    const receipt = create.result as { outcome?: string; data?: Created } | undefined
    if (!receipt?.data) return { creation: receipt ?? create.error }

    const { goal: created, idMappings } = receipt.data
    const { goalId } = created.goal
    const objects = [...(input.phases ?? []), ...(input.milestones ?? []), ...(input.tasks ?? [])]
    const names = new Map(objects.map(({ clientRef, name }) => [clientRef, name]))
    const aliases = new Map(idMappings.map(mapping => [mapping.id, names.get(mapping.clientRef) ?? '<未提交的 clientRef>']))
    aliases.set(goalId, input.name)
    const alias = (id: string | null) => id === null ? null : aliases.get(id) ?? '<未映射的 ID>'
    const ref = (value: Reference) => alias(value?.id ?? null)
    const sorted = <T extends { name: string }>(results: T[]) => results.sort(byName)
    const callsAfterWrite = last.calls.slice(index + 1).filter(call => call.server === 'planloom' && call.status === 'completed')
    const mcpGoals = new Set(callsAfterWrite.filter(call => call.tool === 'get_goal_detail')
      .flatMap(call => (call.result as Goal | undefined)?.goal?.goalId ?? []))
    const mcpTasks = new Set(callsAfterWrite.filter(call => call.tool === 'get_task_detail')
      .flatMap(call => (call.result as TaskDetail | undefined)?.task?.taskId ?? []))

    const [goal, taskList, goals] = await Promise.all([
      service.data<Goal>('/api/goals/' + goalId),
      service.data<{ total: number; items: { taskId: string }[] }>('/api/tasks?status=ALL&includeArchived=true&goalIds=' + goalId),
      service.data<{ items: { goalId: string; name: string }[] }>('/api/goals?status=ALL&includeArchived=true'),
    ])
    const details = await Promise.all(taskList.items.map(({ taskId }) => service.data<TaskDetail>('/api/tasks/' + taskId)))
    return {
      submittedFields: {
        goal: fields(input, ['phases', 'milestones', 'tasks']),
        phases: sorted((input.phases ?? []).map(phase => ({ name: phase.name, keys: fields(phase) }))),
        milestones: sorted((input.milestones ?? []).map(milestone => ({ name: milestone.name, keys: fields(milestone) }))),
        tasks: sorted((input.tasks ?? []).map(task => ({ name: task.name, keys: fields(task), estimatedMinutes: task.estimatedMinutes }))),
      },
      mappings: {
        count: idMappings.length,
        uniqueIds: new Set(idMappings.map(item => item.id)).size,
        uniqueRefs: new Set(idMappings.map(item => item.clientRef)).size,
        objects: sorted(idMappings.map(item => ({ name: alias(item.id)!, type: item.type }))),
      },
      mcpReads: { goal: [...mcpGoals].map(alias).sort(), tasks: [...mcpTasks].map(alias).sort() },
      goalList: goals.items.map(item => [alias(item.goalId), item.name]),
      goal: {
        name: goal.goal.name,
        description: goal.goal.description,
        expectedOutcome: goal.goal.expectedOutcome,
        completionCriteria: goal.goal.completionCriteria,
        resourceLimits: goal.goal.resourceLimits,
        deadlineDate: goal.goal.deadlineDate,
      },
      phases: sorted(goal.phases.map(phase => ({
        id: alias(phase.phaseId), name: phase.name,
        predecessors: phase.predecessorPhaseIds.map(alias), milestones: phase.milestoneIds.map(alias),
        conditions: phase.exitConditions.map(item => [item.content, ref(item.referencedMilestone)]),
      }))),
      milestones: sorted(goal.milestones.map(milestone => ({
        id: alias(milestone.milestoneId), name: milestone.name, phase: alias(milestone.phaseId),
        conditions: milestone.conditions.map(item => item.content),
      }))),
      tasks: {
        listTotal: taskList.total,
        progress: goal.progress.tasks,
        details: sorted(details.map(({ task, ...detail }) => ({
          id: alias(task.taskId), name: task.name, description: task.description, scope: task.executionScope,
          criteria: task.completionCriteria, minutes: task.estimatedMinutes, dueDate: task.dueDate,
          parent: ref(task.parent), root: ref(task.root), children: detail.subtasks.map(item => ref(item.task)),
          predecessors: detail.predecessors.map(item => [ref(item.task), item.unmetReason?.text ?? null]),
          inheritedFromRoot: detail.inheritedFromRoot,
          attributions: detail.attributions.map(item => [ref(item.goal), ref(item.phase), ref(item.milestone)]),
        }))),
      },
    }
  },
} satisfies WorkflowCase
