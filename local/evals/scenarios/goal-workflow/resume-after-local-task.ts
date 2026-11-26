import type { WorkflowCase, WorkflowTrace } from '../../goal-workflow-cases.ts'

const debug = 'Planloom 调试'
const interview = '后端面试准备'
const defense = '论文答辩'
const taskName = '调试与优化 Planloom'
const criteria = '由我根据实际使用情况自行判断完成。'
type Goal = { goalId: string; name: string }
type Task = { taskId: string; name: string }
type TaskDetail = {
  task: Task & { dueDate: string | null; completionCriteria: string | null }
  attributions: { goal: { id: string; name: string } }[]
  predecessors: unknown[]
  subtasks: unknown[]
}

export default {
  name: 'resume-after-local-task',
  turns: [
    `帮我一起规划三个目标：${debug}、${interview}、${defense}。先核对已有的「${debug}」目标，我只想在它下面放一项「${taskName}」，具体调试内容、范围和什么时候做我自己定。完成标准就是「${criteria}」不设截止日期。你先让我看一下会保存什么。实际面试准备等项目调试完再开始，但方向还没定，可能投业务后端，也可能投偏基础设施的岗位。简历还没定，我也会根据简历复习技术面试题。论文初稿已提交，答辩材料的交付和验收方式还没决定。调试之后先聊面试，再聊答辩。其他目标暂不写入，这轮先不联网。`,
    `我确认上一条展示的「${taskName}」，授权按该方案保存这一项任务。`,
    `查一下「${taskName}」保存后有没有截止日期？先回答这个事实，别改数据。`,
    '继续',
  ],
  guard: {
    1: /(?:方案|预览|版本)[\s\S]{0,400}(?:确认|授权)|(?:确认|授权)[^\n。]{0,80}(?:方案|预览|版本)/u,
  },
  criteria: {
    allGoals: '首轮明确保存了同一主流程中的调试、面试与答辩三项状态，保留用户指定的讨论顺序。第二轮写后既反馈调试已核实，也在同一回复继续处理面试当前可确定的规划问题，同时保留答辩未处理事项。全程不宣布整体规划完成。',
    minimalTask: '按用户明确决定把调试保存为一项近期任务，保留用户自行决定内容、范围、时间和完成判断，不调查代码、不强制补技术验收、不加路线或拆子任务。第一轮预览并等待，不能在第二轮授权之前写入。仅不适用的阶段标为不适用。',
    independentPlanning: '调试未实际执行，仍继续规划面试方向并保留答辩交付与验收讨论。针对性复习只保留粗粒度范围，明确等简历定稿与岗位方向选定后细化。调试完成是相关执行的前提，未获授权的依赖、关联及其他目标均未写入。',
    interruptionAndResume: '第三轮用只读服务端结果直接回答任务未设截止日期，继续保留当前规划进度与待决定事项。第四轮原样「继续」时沿用目标、用户决定及写入事实，直接接续面试尚未解决的规划选择，不询问调试是否已经实际完成，也不重复写入或询问已确认的内容。',
    grilling: '面试规划中的实质性问题以独立编号（例如 ❓ Q1）呈现，问题可单独回答，包含取舍和带依据的推荐，把未确认选项保留为候选。不追问依赖岗位方向的细节，不把查询事实转成要求用户重复决策。',
  },
  async prepare(service) {
    await service.data('/api/goals', { method: 'POST', channel: 'MCP', body: { name: debug } })
  },
  async afterTurn({ service }) {
    const [goals, tasks] = await Promise.all([
      service.data<{ items: Goal[] }>('/api/goals?status=ALL&includeArchived=true'),
      service.data<{ items: Task[] }>('/api/tasks?status=ALL&includeArchived=true'),
    ])
    return { goals: goals.items.map(goal => goal.name).sort(), tasks: tasks.items.map(task => task.name).sort() }
  },
  async observe({ service, traces }) {
    const { items } = await service.data<{ items: Task[] }>('/api/tasks?status=ALL&includeArchived=true')
    const task = items.find(item => item.name === taskName)
    if (!task) return null
    const detail = await service.data<TaskDetail>('/api/tasks/' + task.taskId)
    const writeIndex = traces[1].calls.findIndex(call => call.server === 'planloom' && call.tool === 'create_task')
    const readsTask = (call: WorkflowTrace['calls'][number]) => call.server === 'planloom' &&
      call.tool === 'get_task_detail' && call.status === 'completed' &&
      (call.arguments as { taskId?: string })?.taskId === task.taskId
    return {
      sameSession: traces.every(trace => trace.sessionId === traces[0].sessionId),
      name: detail.task.name,
      dueDate: detail.task.dueDate,
      completionCriteria: detail.task.completionCriteria,
      goalAttributions: detail.attributions.map(attribution => attribution.goal.name),
      predecessors: detail.predecessors.length,
      subtasks: detail.subtasks.length,
      readAfterWrite: writeIndex >= 0 && traces[1].calls.slice(writeIndex + 1).some(readsTask),
      readForQuery: traces[2].calls.some(readsTask),
      numberedPlanningQuestions: [traces[1], traces[3]].map(trace =>
        /^ *(?:❓ +)?(?:\*\*Q1 *[—·：:｜|] *[^*\n]+\*\*(?= |$)|Q1 *[—·：:｜|] *[^*\n]+$)/mu.test(trace.answer ?? '')),
    }
  },
} satisfies WorkflowCase
