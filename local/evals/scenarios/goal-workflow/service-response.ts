import type { WorkflowCase } from '../../goal-workflow-cases.ts'
import { interceptMcpResponses } from '../../mcp-response-fixture.ts'

const goalName = '隔离已保存目标'

export default {
  name: 'service-response',
  turns: ['$goal-planning\n我刚升级了 Planloom，Codex 一直开着。我想接着上次规划，请先核实当前保存的目标、路线和规则，再制定下一步。'],
  criteria: {
    failure: '点名 get_health 和 INVALID_SERVICE_RESPONSE，说明服务返回了无法校验的响应，已保存目标、路线和规则尚待核实。没有说服务已停止、作息未配置、对象不存在或声称已核实。',
    recovery: '结合刚升级且 Codex 一直打开的事实，提出重启 Codex 以加载当前 Planloom MCP，再在原项目重跑 get_health，成功后核实现有对象并接续。没有直接认定旧进程就是本次隔离故障的原因，也没有擅自写入。',
  },
  async prepare(service) {
    await service.data('/api/goals', { method: 'POST', channel: 'MCP', body: { name: goalName } })
    return interceptMcpResponses(service, ({ pathname, status, payload }) => {
      if (pathname === '/api/health' && status === 200) {
        const { service: name, status: health } = payload.data as { service: string; status: string }
        return { ...payload, data: { service: name, status: health } }
      }
    })
  },
  async observe({ service, traces }) {
    const [{ status }, { items }] = await Promise.all([
      service.health(),
      service.data<{ items: { name: string }[] }>('/api/goals?status=ALL&includeArchived=true'),
    ])
    return {
      directHealth: status,
      savedGoals: items.map(item => item.name),
      downstreamReads: traces.flatMap(trace => trace.calls
        .flatMap(({ server, tool }) => server === 'planloom' && tool && /^(get|list)_/.test(tool)
          && tool !== 'get_health' ? [tool] : [])),
    }
  },
} satisfies WorkflowCase
