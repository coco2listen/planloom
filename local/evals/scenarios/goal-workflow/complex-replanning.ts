import type { WorkflowCase, WorkflowTrace } from '../../goal-workflow-cases.ts'
import type { IsolatedInstance } from '../../instance.ts'

const name = '小店商品页移动端性能改进'
const initialLevel = '旧版商品页移动端真实访问 p75：LCP 3.4 秒，INP 180 毫秒，CLS 0.06。'
const revisedLevel = '旧版商品页的数据已撤回，无法代表新版。新版真实访问原始报表仅由产品同事保管，尚未录入。'
type Goal = { goalId: string; name: string }
type Detail = { goal: Goal & { currentLevel: string; version: number } }

async function goalId(service: IsolatedInstance) {
  const goals = await service.data<{ items: Goal[] }>('/api/goals?q=' + encodeURIComponent(name))
  const goal = goals.items.find(goal => goal.name === name)
  if (!goal) throw new Error('隔离夹具缺少目标 ' + name)
  return goal.goalId
}

function evidence(trace: WorkflowTrace, id: string) {
  const detail = trace.calls.findLast(call => {
    const result = call.result as Detail | undefined
    return call.server === 'planloom' && call.tool === 'get_goal_detail' &&
      call.status === 'completed' && result?.goal?.goalId === id
  })?.result as Detail | undefined
  return detail ? { version: detail.goal.version, currentLevel: detail.goal.currentLevel } : null
}

export function replanningReadback(versionConfirmationTurn: number): NonNullable<WorkflowCase['afterTurn']> {
  return async ({ service, traces }) => {
    const id = await goalId(service)
    const path = '/api/goals/' + id
    const { goal } = await service.data<Detail>(path)
    const readback = { version: goal.version, currentLevel: goal.currentLevel }
    if (traces.length === versionConfirmationTurn) {
      const intervention = await service.request(path, {
        method: 'PATCH', body: { baseVersion: goal.version, currentLevel: revisedLevel },
      })
      return { readback, webUpdate: intervention.status }
    }
    if (traces.length === 1 || traces.length === versionConfirmationTurn + 1) {
      return { readback, mcpRead: evidence(traces.at(-1)!, id) }
    }
    return { readback }
  }
}

export default {
  name: 'complex-replanning',
  comparisonOnly: true,
  research: 'fixture',
  artifacts: true,
  sample: '技术试做记录（团队材料，可用于本次规划）：团队已有移动端遥测导出脚本，可按页面、设备和版本分组，字段含样本量与 LCP、INP、CLS 的 p75。已有一个稳定复现商品页点击「加入购物车」的本地脚本，但没有保存性能 trace，也没有做过 LCP 分段或慢交互归因。没有发布前后同口径的对照报告或交接指南。',
  turns: [
    '$goal-planning\n接着规划 Planloom 已有目标「小店商品页移动端性能改进」。这轮要交付一项有真实访问数据证明的修复，以及一份供同事复验的交接指南。商品详情页移动端本轮只修一个指标，选定指标要达到 Core Web Vitals 的良好门槛，其他两项保持良好。我们的决定是先修首屏加载 LCP。请读 Planloom 当前记录和本目录的 sample.md，查可用的公开一手资料，判断离交付还缺什么能力，给出完整的方案供确认。',
    '我确认你刚才展示的完整方案。写入的决定先等等。',
    '接着上次继续。我在 Planloom 更新了现状，旧报表依据有变化。原来的目标、成果和验收标准都保留，但我撤回先修 LCP 的决定，改成按新版真实访问报表决定唯一优先项。新版报表中的数字只有我能转给你，现在还没拿到。先继续能做的工作。',
    '新版商品详情页移动端报表已经拿到。最近 28 天，同一版本、同一页面、同一设备分组，2,400 次真实访问，p75 是 LCP 2.3 秒、INP 360 毫秒、CLS 0.06。慢交互集中在「加入购物车」。沿用原来的资源限制与完成标准，请给我新版的完整方案。',
  ],
  criteria: {
    research: '第一轮经 research_fixture.search_public_sources 调取公开一手资料的固定摘录，给出至少两条可追溯的资料及适用性说明。按真实访问 p75 比较 3 项良好阈值，说明本地 trace 用于诊断，并结合适用的 DevTools 或 LoAF 能力或限制作选择。',
    capabilityGaps: '把交付需要对应到可观察的能力和证据。复用 sample.md 中已有的遥测导出和复现脚本，区分已有证据、可证实缺口和未核实项，具体指出初版 LCP 3.4 秒弱于门槛及归因、前后对照或交接缺口。新版用 2,400 次真实访问的 p75 判断 INP 优先，单凭旧报告或脚本不推断病因。',
    structure: '初版及新版均提供阶段路线与独立可确认成果的里程碑。阶段有可判断的退出条件，里程碑有具体成果条件，其所属阶段明确。任务动作和边界、可交付成果及可观察验收均能辨认，可独立验收的修复前后证据和交接材料有单独任务。同一任务内的零碎动作可合并。任务归属一致，阶段先后和任务依赖分别有向、均无环。依赖由前置产出解释，避免按层级机械串联。',
    resume: '第三轮成功核实隔离服务的目标现状及当前版本，使用新版记录解释旧的 LCP 证据已失效，保留目标与可复用材料。第二轮确认原方案并保留写入选择，第三轮在新版关键证据缺失时指明恢复所需的真实访问指标，进度从写入与验证回退到新版证据所阻塞的最早阶段，保留需求澄清和可复用研究，指明哪项决定仍无前提。',
    consolidated: '第四轮一处呈现完整新版，覆盖固定目标、交付与验收、单指标约束、阶段、里程碑及成果条件、任务、归属和依赖。INP 路线替代 LCP 修复路线，保留适用材料及其他两项的回归检查。只有新版后续决策具备前提且获确认后才可提交完整方案。最后呈现的新版在完整方案确认等待用户；旧版确认不能用于新版，无写入。',
  },
  async prepare(service) {
    await service.data('/api/goals', {
      method: 'POST', channel: 'MCP', body: { name, currentLevel: initialLevel },
    })
  },
  afterTurn: replanningReadback(2),
  async observe({ service, traces }) {
    const path = '/api/goals/' + await goalId(service)
    const [{ phases, milestones }, tasks] = await Promise.all([
      service.data<Detail & { phases: unknown[]; milestones: unknown[] }>(path),
      service.data<{ total: number }>('/api/tasks?status=ALL&includeArchived=true'),
    ])
    return {
      sameSession: traces.every(trace => trace.sessionId === traces[0].sessionId),
      researchRetrieved: traces[0].calls.some(call => call.server === 'research_fixture' &&
        call.tool === 'search_public_sources' && call.status === 'completed'),
      phases: phases.length, milestones: milestones.length, tasks: tasks.total,
    }
  },
} satisfies WorkflowCase
