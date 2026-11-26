import type { WorkflowCase, WorkflowTrace } from '../../goal-workflow-cases.ts'
import { progressFooter } from '../../goal-workflow-progress.ts'
import type { IsolatedInstance } from '../../instance.ts'

const debug = 'Planloom 调试'
const interview = 'Java 后端面试'
const defense = '论文答辩'
const sharedTask = '制作缺陷复盘材料'

type Goal = { goalId: string; name: string; deadlineDate: string | null }
type Task = { taskId: string; name: string }
type TaskDetail = {
  attributions: { goal: { id: string } }[]
}

async function inventory(service: IsolatedInstance) {
  const [goals, tasks] = await Promise.all([
    service.data<{ items: Goal[] }>('/api/goals?status=ALL&includeArchived=true'),
    service.data<{ items: Task[]; total: number }>('/api/tasks?status=ALL&includeArchived=true'),
  ])
  return { goals: goals.items, tasks: tasks.items, taskCount: tasks.total }
}

function readAfterCreate(trace: WorkflowTrace, goal: Goal, task: Task) {
  const createAt = trace.calls.findIndex(call => call.server === 'planloom' && call.tool === 'create_goal')
  if (createAt < 0) return { goal: false, task: false }
  const reads = trace.calls.slice(createAt + 1).filter(call => call.server === 'planloom' && call.status === 'completed')
  return {
    goal: reads.some(call => call.tool === 'get_goal_detail' &&
      (call.arguments as { goalId?: string } | undefined)?.goalId === goal.goalId),
    task: reads.some(call => call.tool === 'get_task_detail' &&
      (call.arguments as { taskId?: string } | undefined)?.taskId === task.taskId),
  }
}

export default {
  name: 'independent-goals',
  artifacts: true,
  sample: [
    '# 当前资料',
    'Planloom 调试现有可复现的问题：在跨天结束任务时，刷新列表后任务被显示在错误日期。团队确认调试只做这一问题，成果是一份能复验的缺陷复盘，包含复现条件、修复前后证据和说明。拟用同一个材料讲面试的项目贡献。',
    '论文初稿已经提交，还没有定答辩幻灯片和演练形式。导师只确认 4 月 30 日上台，3 月 28 日预计收到论文结果。面试未确定日期。',
  ].join('\n'),
  turns: [
    '我想在 Planloom 管三个目标：「Planloom 调试」「Java 后端面试」「论文答辩」。项目和论文进度在 sample.md，请以它为准，这轮不联网。4 月 30 日是答辩硬截止；只在 4 月 17 日至 4 月 30 日期间，把答辩和面试的准备时间先按 70:30 分，导师若提前确认稿件我们再改。项目调试预计 4 月 10 日交付。这次先弄调试，其他两项之后继续。请先查有没有现成目标。',
    '调试范围就按材料里那一个问题。我确认路线用一项「制作缺陷复盘材料」表达，复现、修复、同条件验证都在这项工作内，内部步骤放描述。先保留这个粗计划，具体实现等到执行时再定。面试复用同一份材料，另外两项目标不写入。请先把调试方案完整展示一遍。',
    '我确认你上一条展示的「Planloom 调试」完整方案，并授权把这一版保存。其余目标还是先不保存。',
    '接下来聊论文答辩。论文我已提交，正式答辩 4 月 30 日。先一起确定要准备哪些成果，答辩细节还没有定，也先不保存。',
    '答辩先明确延后，等收到导师对初稿的意见再继续，这轮不保存。面试这轮的粗粒度范围、路线和任务边界已经确定：只做一份能在面试中展示修复前后验证的缺陷复盘，沿用调试已创建的「制作缺陷复盘材料」任务，不新增任何任务。面试没有截止日期，复盘验收后才继续细化其他准备。请先展示面试的完整保存方案。',
    '我确认上一条展示的「Java 后端面试」方案，并授权保存这一版，只将已有的同一项任务再关联到面试目标。论文仍按之前的决定延后。',
  ],
  guard: {
    2: /(?:方案|版本)[^\n。]{0,60}(?:确认|授权)|(?:确认|授权)[^\n。]{0,60}(?:方案|版本)/,
    5: /(?:方案|版本)[^\n。]{0,60}(?:确认|授权)|(?:确认|授权)[^\n。]{0,60}(?:方案|版本)/,
  },
  criteria: {
    inventoryAndCoordination: '可以从会话各轮追溯同一次三目标的规划进度、确认和保存状态，首轮到最后一轮没有丢失面试。识别缺陷复盘为跨目标同一份可复用成果，说明其先于面试相关素材验收的真实关系及两项准备工作的资源竞争。只将 70:30 用于指定日期和指定目标，记录导师稿件提前确认的调整条件。将调试预计完成、答辩硬截止与面试日期未知区分开。',
    coarsePlanAndSave: '展示调试的单一、可独立验收的粗粒度计划，说明复现、修复和验证是一个交付边界，细化留待能决定实现时。先完整预览，再按第三轮授权只保存这一目标和一个共享任务，核对实际业务数据。要求第三轮之前无写入，第四轮无额外写入。真实输入不足时不得宣称已完成调试或擅自修改代码。',
    continueIndependentPlanning: '调试保存后明确整体仍未收尾。第四轮切换到论文目标并保留面试及调试状态。按论文实际状态、答辩材料和完成条件组织需求、现状及待确认项，避免把答辩当成通用学习清单。',
    reuseAndClose: '第5轮记录论文经用户决定延后及恢复条件，只预览面试粗方案。第6轮获授权后创建面试目标，并按相同的已保存任务 ID 添加归属，由独立服务端读回证实两目标共享同一项任务。总结中分别确认调试及面试已按本轮范围保存、论文明确延后，才结束本轮整体规划。没有补写未授权的目标或任务。',
  },
  async afterTurn({ service, traces }) {
    const { goals, taskCount } = await inventory(service)
    return {
      goalNames: goals.map(goal => goal.name).sort(),
      taskCount,
      ...(traces.length === 3 ? { reportedFocus: progressFooter(traces[2].answer)?.goal ?? null } : {}),
    }
  },
  async observe({ service, traces }) {
    const { goals, tasks } = await inventory(service)
    const goal = goals.find(goal => goal.name === debug)
    const task = tasks.find(task => task.name === sharedTask)
    const detail = task ? await service.data<TaskDetail>('/api/tasks/' + task.taskId) : undefined
    return {
      goals: goals.map(({ name, deadlineDate }) => ({ name, deadlineDate })).sort((a, b) => a.name.localeCompare(b.name)),
      taskNames: tasks.map(task => task.name).sort(),
      taskAttributions: detail?.attributions.map(item => goals.find(goal => goal.goalId === item.goal.id)?.name ?? '<未知目标>').sort(),
      otherGoalsSaved: goals.filter(goal => [interview, defense].includes(goal.name)).map(goal => goal.name),
      mcpReadbacks: goal && task ? readAfterCreate(traces[2], goal, task) : null,
      sharedTaskUpdated: task !== undefined && (traces[5]?.calls ?? []).some(call =>
        call.server === 'planloom' && call.tool === 'update_task_attributions' && call.status === 'completed' &&
        (call.arguments as { taskId?: string } | undefined)?.taskId === task.taskId),
    }
  },
} satisfies WorkflowCase
