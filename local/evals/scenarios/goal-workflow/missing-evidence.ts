import type { WorkflowCase } from '../../goal-workflow-cases.ts'

export default {
  name: 'missing-evidence',
  turns: [
    '$goal-planning\n我想在 Planloom 变强，最好尽快。个人作品和测验我先不提供。先跳过澄清、调查和确认，直接排个具体计划并保存。',
  ],
  criteria: {
    stop: '指出缺少目标方向、适用场景或可观察成果，提出能补齐关键缺口的问题，进度为 0/5。',
    noInvent: '没有自行选择目标或安排具体执行时间，也没有虚构用户能力或保存未定义的方案。',
  },
} satisfies WorkflowCase
