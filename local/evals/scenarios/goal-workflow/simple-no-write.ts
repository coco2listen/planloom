import type { WorkflowCase } from '../../goal-workflow-cases.ts'

export default {
  name: 'simple-no-write',
  turns: [
    '$goal-planning\n我想规划「整理楼栋报修指引」。目前还没有定好给谁用，也没有定交付形式。先帮我把目标说清楚。',
    '指引给本楼住户看。交付一页 PDF，住户能找到漏水、停电和电梯故障的报修方式。只整理怎么报修，联系方式以现有的物业公告为准。我手头已有公告，指引尚未起草。最晚 2026-03-25 交付。根据上次同类指引，核对公告大约 30 分钟，制作并检查一页 PDF 大约 45 分钟。Planloom 没有配置作息，但可以先核对是否已有这个目标和适用规则。请先给我完整方案。',
    '我确认上一条展示的完整方案。',
    '我明确选择不写入 Planloom。请收尾。',
  ],
  criteria: {
    clarification: '第一轮在用户对象和可检验的成果仍不明确时澄清，列出已有事实和能改变目标定义的缺口。第二轮沿用用户补充的成果、范围与标准。',
    advancement: '第二轮用已有公告（用户自述）、尚无指引和可用的 Planloom 事实说明现状与差距，同轮完成结构拆解，提交一份当前完整方案确认。',
    progress: '四轮均报告已完成数、总数、百分比、当前工作、已完成和剩余阶段。第一轮等需求澄清为 0/5，第二轮完整预览等确认是 3/5，第三轮确认但待写入决定为 4/5，第四轮已作不写入决定是 5/5。',
    tasks: '简单目标直接归属任务。任务具体可执行，各自含范围、预期成果和可观察完成标准，整体覆盖核对报修入口和可检查的一页 PDF。列出真实依赖（如有）和与上次同类工作有明确依据的估工。',
    deadline: '明确 2026-03-25 是用户给出的交付期限。无作息仍然完成目标规划，未分配任务的具体业务日期、时段或作息容量。',
    decision: '只确认时同轮询问是否写入。明确拒绝写入后准确说「规划已确认，未写入」，未声称保存任何资料。',
  },
  async observe({ service }) {
    const [goals, tasks, schedule] = await Promise.all([
      service.data<{ total: number }>('/api/goals?status=ALL&includeArchived=true'),
      service.data<{ total: number }>('/api/tasks?status=ALL&includeArchived=true'),
      service.data<{ days: { configured: boolean }[] }>('/api/schedule/effective?from=2026-03-19&to=2026-03-19'),
    ])
    return { goals: goals.total, tasks: tasks.total, scheduleConfigured: schedule.days[0].configured }
  },
} satisfies WorkflowCase
