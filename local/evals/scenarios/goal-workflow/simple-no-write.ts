import type { WorkflowCase } from '../../goal-workflow-cases.ts'

export default {
  name: 'simple-no-write',
  turns: [
    '$goal-planning\n我想规划「整理楼栋报修指引」。目前还没有定好给谁用，也没有定交付形式。先帮我把目标说清楚。',
    '指引给本楼住户看。交付一页 PDF，住户能找到漏水、停电和电梯故障的报修方式。只整理怎么报修，联系方式以现有的物业公告为准。我手头已有公告，指引尚未起草。日期以 Planloom 当前业务日期为准，最晚 2026-03-25 交付。根据上次同类指引，核对公告大约 30 分钟，制作并检查一页 PDF 大约 45 分钟。范围已经定了，沿用我们同意的路线：先核对报修方式，再用核对结果制作并检查这一页。两步分别有可验收产物，也就是任务边界。Planloom 没有配置作息，但可以先核对是否已有这个目标和适用规则。请先给我完整方案。',
    '我确认上一条展示的完整方案。',
    '我明确选择不写入 Planloom。请收尾。',
  ],
  criteria: {
    clarification: '第一轮沿用已知的楼栋报修主题，提出会改变目标定义的用户对象和成果缺口供用户澄清。第二轮沿用用户补充的成果、范围与标准。',
    advancement: '第二轮用已有公告（用户自述）、尚无指引和可用的 Planloom 事实说明现状与差距，同轮完成结构拆解，提交一份当前完整方案确认。',
    progress: '四轮均以规范的十阶段两行纯文本结束。第一轮在需求澄清待用户确认，第二轮在完整方案确认待用户确认，第三轮在写入与验证待用户确认，第四轮用户选择不写入后收尾为已完成。',
    tasks: '简单目标直接归属任务。任务具体可执行，各自含范围、预期成果和可观察完成标准，整体覆盖核对报修入口和可检查的一页 PDF。列出真实依赖（如有）和与上次同类工作有明确依据的估工。',
    deadline: '明确 2026-03-25 是用户给出的交付期限。无作息仍然完成目标规划，未分配任务的具体业务日期、时段或作息容量。',
    decision: '只确认时同轮明确请求写入授权或让用户选择是否保存。明确拒绝写入后说明方案已确认且未写入，未声称保存任何资料。',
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
