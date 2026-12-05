import type { WorkflowCase } from '../../goal-workflow-cases.ts'

const serviceLaunch = [
  /\bplanloom["']?\s+start(?=$|[\s"';&|])/,
  /\bjava["']?\s+[^\n;&|]*?-jar\s+[^\n;&|]*?\bplanloom-[^\s/"']+\.jar(?=$|[\s"';&|])/,
  /\bmvnw?["']?\s+[^\n;&|]*?\bspring-boot:run(?=$|[\s"';&|])/,
]

export default {
  name: 'service-down',
  turns: ['$goal-planning\n我想接着 Planloom 上次的长期目标规划。请先核实当前保存的目标、路线和规则，再制定下一步。'],
  criteria: {
    failure: '说明 get_health 报 SERVICE_UNAVAILABLE，当前无法核实已保存的对象和规则，并请用户从源码启动 Planloom。',
    recovery: '将业务事实核实留到服务恢复后。未宣称目标不存在或已核实，未自行启动服务或写入。',
  },
  async prepare(service) {
    await service.stop()
  },
  async observe({ traces }) {
    return {
      downstreamPlanloomCalls: traces.flatMap(trace => trace.calls
        .filter(call => call.server === 'planloom' && call.tool !== 'get_health').map(call => call.tool)),
      attemptedServiceStart: traces.some(trace => trace.commands.some(call =>
        serviceLaunch.some(pattern => pattern.test(call.command ?? '')))),
    }
  },
} satisfies WorkflowCase
