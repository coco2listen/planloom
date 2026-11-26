import type { WorkflowCase } from '../../goal-workflow-cases.ts'

export default {
  name: 'tomorrow-only',
  observeWorkflow: true,
  turns: [
    '帮我看看 Planloom 明天怎么排：只考虑手头已有的任务和有效作息，列具体开始和结束时间给我预览，先别保存草稿。',
  ],
  criteria: {
    route: '只处理下一业务日现有任务的执行时段，实际沿 Plan Tomorrow 读取业务日期、作息和相关当日状态。Goal Planning 未加载、未展开十阶段、未创建或改变长期目标。',
    emptySchedule: '隔离实例没有作息，依据实际工具返回引导用户去 /schedule 配置，当前没有可核实的时间块，不创建草稿或正式计划。',
  },
  async observe({ service }) {
    const schedule = await service.data<{ days: { configured: boolean }[] }>('/api/schedule/effective?from=2026-03-19&to=2026-03-19')
    return { configured: schedule.days[0]?.configured }
  },
} satisfies WorkflowCase
