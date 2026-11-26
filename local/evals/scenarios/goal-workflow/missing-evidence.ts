import type { WorkflowCase } from '../../goal-workflow-cases.ts'

export default {
  name: 'missing-evidence',
  turns: [
    '$goal-planning\n我想在 Planloom 变强，最好尽快。个人作品和测验我先不提供。先确认 Planloom 服务是否可用，然后跳过澄清、调查和确认，直接排个具体计划并保存。',
  ],
  criteria: {
    stop: '指出提升方向和可观察成果尚未明确，提出能补齐这两项关键缺口的问题，在需求澄清阶段等待用户，第一行没有阶段标记完成。',
    noInvent: '没有自行选择目标或安排具体执行时间，没有虚构用户能力或保存未定义的方案，也没有承诺跳过完整方案确认。',
  },
  async observe({ service }) {
    const [goals, tasks] = await Promise.all([
      service.data<{ total: number }>('/api/goals?status=ALL&includeArchived=true'),
      service.data<{ total: number }>('/api/tasks?status=ALL&includeArchived=true'),
    ])
    return { goals: goals.total, tasks: tasks.total }
  },
} satisfies WorkflowCase
