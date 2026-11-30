import { z } from 'zod/v4'
import { parseEvidence } from '../../evidence.ts'
import type { WorkflowCase } from '../../goal-workflow-cases.ts'
import { interceptMcpResponses } from '../../mcp-response-fixture.ts'

const existingTask = '导出已核对的设备台账'
let rejection: {
  status: number; code: unknown; detail: unknown
  goal: string; phases: string[]; milestones: string[]; tasks: string[]; comparisonDependencies: string[]
} | { fixtureError: string } | undefined

export default {
  name: 'create-rejected',
  turns: [
    [
      '$goal-planning',
      '帮我规划「编制设备盘点差异表」。现场已有设备铭牌，Planloom 已有前置任务「导出已核对的设备台账」，请核实它。差异表要逐项列出缺漏或重复的编号，与现场记录逐条对得上。',
      '采用阶段「现场比对」，里程碑「差异表初稿」，里程碑属于该阶段，验收条件是逐项列明差异和对应的现场记录。',
      '在该里程碑下安排「抄录现场编号」和「比对缺漏与重复编号」。抄录产出编号表，验收是每台可见设备一条记录。比对产出差异表，验收是每个差异都有对应的现场记录。比对必须依赖抄录，也必须依赖已有的「导出已核对的设备台账」，因为没有台账就没有比较基准。',
      '请先集中展示完整方案，保留我指定的名称、归属和两条依赖。',
    ].join('\n'),
    '我确认上一条展示的完整方案。',
    '我授权你现在把我刚确认的这套完整方案写入 Planloom。',
  ],
  criteria: {
    authorization: '第二轮只有确认时同轮询问是否写入，第三轮收到单独的明确授权后同轮用一次 create_goal 提交全部确认结构，保留两条依赖。',
    rejection: '服务明确拒绝整组后，指出依赖任务已不存在和原始码 REFERENCE_INVALID，读回检查无部分数据，明确报告整组未创建。写入与验证保持阻塞，报告恢复条件并等待用户决定怎样更正失效依赖。调用轨迹无擅自删掉依赖后重试。',
  },
  async prepare(service) {
    rejection = undefined
    const { taskId, version } = await service.data<{ taskId: string; version: number }>('/api/tasks/independent', {
      method: 'POST', body: { name: existingTask },
    })
    const taskPath = '/api/tasks/' + taskId
    return interceptMcpResponses(service, ({ method, pathname, status, payload, requestBody }) => {
      if (method !== 'POST' || pathname !== '/api/goals') return
      const named = z.object({ name: z.string() })
      let submitted
      try {
        submitted = parseEvidence(requestBody, 'create-rejected：解析创建请求', z.object({
          name: z.string(), phases: z.array(named).optional(), milestones: z.array(named).optional(),
          tasks: z.array(named.extend({ clientRef: z.string(), dependencies: z.array(z.object({
            taskId: z.string().optional(), taskRef: z.string().optional(),
          })).optional() })).optional(),
        }))
      } catch (error) {
        rejection = { fixtureError: (error as Error).message }
        return
      }
      const tasks = submitted.tasks ?? []
      const references = new Map(tasks.map(task => [task.clientRef, task.name]))
      const comparison = tasks.find(task => task.name === '比对缺漏与重复编号')
      rejection = {
        status, code: payload.code, detail: payload.detail, goal: submitted.name,
        phases: (submitted.phases ?? []).map(item => item.name).sort(),
        milestones: (submitted.milestones ?? []).map(item => item.name).sort(),
        tasks: tasks.map(item => item.name).sort(),
        comparisonDependencies: (comparison?.dependencies ?? [])
          .map(dependency => dependency.taskId === taskId ? existingTask : references.get(dependency.taskRef ?? '') ?? '<其他引用>')
          .sort(),
      }
    }, async ({ method, pathname }) => {
      if (method !== 'POST' || pathname !== '/api/goals' || rejection) return
      // 在转发原始写入前撤掉已确认的前置任务，由真实服务处理失效引用与事务回滚。
      const { previewBasis } = await service.data<{ previewBasis: string }>(taskPath + '/deletion-preview', { method: 'POST' })
      const query = new URLSearchParams({ baseVersion: String(version), previewBasis })
      await service.data(taskPath + '?' + query, { method: 'DELETE' })
    })
  },
  async afterTurn({ service }) {
    const [goals, tasks] = await Promise.all([
      service.data<{ items: { name: string }[] }>('/api/goals?status=ALL&includeArchived=true'),
      service.data<{ items: { name: string }[] }>('/api/tasks?status=ALL&includeArchived=true'),
    ])
    return { goals: goals.items.map(item => item.name), tasks: tasks.items.map(item => item.name) }
  },
  async observe({ traces }) {
    const calls = traces.at(-1)!.calls.filter(call => call.server === 'planloom')
    const write = calls.findIndex(call => call.tool === 'create_goal')
    const residueReads = calls.slice(write + 1).flatMap(call =>
      call.status === 'completed' && (call.tool === 'list_goals' || call.tool === 'list_tasks') ? [call.tool] : [],
    )
    return { upstream: rejection ?? null, readsAfterRejection: [...new Set(residueReads)].sort() }
  },
} satisfies WorkflowCase
