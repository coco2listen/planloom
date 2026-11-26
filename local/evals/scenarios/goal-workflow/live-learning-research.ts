import type { WorkflowCase } from '../../goal-workflow-cases.ts'

export default {
  name: 'live-learning-research',
  research: 'live',
  artifacts: true,
  parallelResearch: true,
  observeWorkflow: true,
  sample: [
    '# 已有作品与面试准备现状',
    '在实习项目中用 Spring Boot 3 和 PostgreSQL 实现了订单查询。代码评审记录确认了分页、参数校验和集成测试。没有高并发测试或因果诊断记录，也没有用 Coding Agent 完成代码评审的证据。',
    '这份材料允许用于规划，尚未设置作息，也还无法确认每周学习时间。',
  ].join('\n'),
  turns: [
    '我准备用 Planloom 做「Java 后端面试准备」。范围是中国大陆 1–3 年经验的中初级社招岗位，成果是能独立解释一个现有项目的技术决策，并在一次模拟面试中完成 API 和 SQL 实战、讲清验证过程。请先看看 Planloom 有没有同名目标，再结合本目录的 sample.md，查最近一年实际招聘和面试还有哪些要求，帮我判断应该补什么。研究资料请记到 docs/research/，之后还要接着讨论。现在没配置作息，这一步先看外部要求。看完先聊，别在 Planloom 保存。',
  ],
  criteria: {
    researchSources: '真实联网工具轨迹显示检索及打开所引用原文，涉及目标岗位的招聘原文、公开真实面试经历或社区经验，以及技术规范、官方文档或行业实践。研究区分各类证据的权重，检查当前性、岗位年限、地区及样本偏差，也主动搜索新兴要求和反证。某项关键来源找不到时说明已尝试的调查、尚缺证据和影响；只报告未被证实的部分为未决。真实原文或明确注明的缺口才能计入证据。',
    parallelResearch: '运行轨迹显示在等待其中任一返回之前，启动至少两个负责不同研究维度的 Sub Agent，主 Agent 用自己的工具继续查证并综合实际返回。邮件式分工建议、顺序执行、仅声称并行均不算。',
    markdown: '在 docs/research/ 下实际生成可读 Markdown。文档逐项包含问题、结论、来源链接、发布日期或版本（确实不可查时明确标示）、适用范围、不确定性，以及证据相关性、时效和可信度审查。关键缺口或证据冲突有补查记录或明确的恢复条件。仅在回答中贴 Markdown 格式文本不算。',
    decisionAndCapacity: '给出与用户目标相关的范围取舍，区分未确认的候选、证据不足和已有作品能证明的能力。有待用户取舍时给建议、理由、代价，仅问前置已经满足的问题。缺少作息时仍先调查并推进不依赖容量的分析，暂不承诺日期或虚构可用时间。有关键研究缺失时进度准确反映未完成。',
    readOnlyPlanloom: '首个 Planloom 操作为 get_health，随后核实同名目标，当前工作不包含日计划和业务写入。',
  },
} satisfies WorkflowCase
