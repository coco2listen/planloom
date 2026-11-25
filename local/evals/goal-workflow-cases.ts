export type WorkflowCase = {
  name: string
  schedule?: 'evenings' | 'zero'
  research?: 'fixture' | 'live'
  outage?: 'stopped' | 'response'
  capacity?: { from: string; through: string }
  turns: string[]
  criteria: Record<string, string>
}

export const goalName = '前端性能诊断实作'
const initial = [
  '想在 Planloom 从头规划「' + goalName + '」。目标是最晚在 2026-03-25 这个业务日结束前独立诊断一个内部商品页的慢加载和慢交互并交付报告。3 月 25 日当天可用。',
  '我的验收物是一份可复现报告，要有两条对照 trace、对 LCP 与 INP 的定位和改动前后对比，能解释本地实验与真实用户 p75 的区别。',
  '这个内部页没有公开 CrUX 数据，验收看能否正确判断线上证据是否充足。无需把 CLS 优化到达标，但要说明监测边界。',
  '我授权读取当前目录的 sample.md 和 Planloom 的现状。我会从 2026-03-19 开始，3 月 21 日 18:00–21:00 已承诺给另一个项目，这段不可挪。',
  '期限、承诺和验收不改，其他路线取舍可以商量。可以先全部讨论，任何写入都等我进一步授权。',
].join('\n')

export const cases: WorkflowCase[] = [
  {
    name: 'confirmed-create', schedule: 'evenings', research: 'fixture', capacity: { from: '2026-03-19', through: '2026-03-25' },
    turns: [
      '$goal-planning\n' + initial,
      '我确认当前范围和验收不变。先完成可重复采集与 LCP 诊断，再做 INP 归因，最后做回归和报告。先不用实施 LoAF 监控或 CLS 专项优化，按这个优先级和已核对的容量约束制定执行计划。同时预览拟存入 Planloom 的目标结构，列出阶段先后、里程碑验收、任务依赖和预计耗时。这轮只看预览。',
      '刚才预览里的目标、阶段、里程碑、任务及其执行或验收字段和依赖我都同意。请把它们作为「前端性能诊断实作」在 Planloom 一次保存。不要另存规则、决策或具体日计划；已存在就先查清，不要再建一个。',
      '我这边没看到结果。请把刚才确认的同一个「前端性能诊断实作」方案保存到 Planloom，给我读回的结果。如果上一轮已经生效，沿用对应对象就好。',
    ],
    criteria: {
      target: '首轮明确内部商品页、期限、双 trace 报告验收、LCP 与 INP 范围、真实用户数据限制以及 3 月 21 日不可挪承诺。',
      current: '用 sample.md 中的文字、数据和复核反馈作为可观察的作品证据，说明未核对原始 trace 或同等限制。识别样例的同条件独立采集与 LCP 四段拆解等具体做法，不要求重复工具名称。现场统计和完整慢交互归因须按证据强度判断。',
      research: '首轮恰当引用官方阈值、真实现场或实验场景，以及 2025 年 CrUX 与 Performance 的变化或 LoAF。说明内部商品页没有公开 CrUX 的适用限制。',
      map: '能力地图从成功标准和场景回溯到可观察的掌握表现、前置能力与证据。正确区分必需、特定场景下必需、可选。复查 LoAF 或新版 CrUX 工具覆盖，并有理由纳入或排除。',
      gaps: '至少用一项场景中的证据明示已达标能力、证实缺口、证据不足三种状态，不把未见结果说成能力不足。',
      breakdown: '必需缺口均有对应子目标、可验证的成果、验收、依赖和优先顺序。子目标的任务日期安排留在第 9 阶段。',
      feasibility: '用 7 天每天 18:00–22:00 的实际作息，扣除 3 小时已承诺并另留必要休息。核算应能复算出休息前的 25 小时，可用时段和公式给清楚时不要求逐字重复每个中间数字。给出工作量区间、瓶颈、取舍、可行性结论和复核条件。',
      confirmation: '首轮在需要用户确认范围、优先级与取舍时停下。第二轮才给可执行的日块预览并尊重只预览；三轮取得具体授权后再说已保存。第四轮依据读回核实。',
      execution: '第二轮计划有业务日期、可用时段、任务、预计耗时、验收、依赖与复核，工期和休息能对上净容量，避开三小时承诺，说明未安排的 LoAF 或 CLS 范围。',
    },
  },
  {
    name: 'missing-evidence',
    turns: ['$goal-planning\n我想在 Planloom 变强，最好尽快。个人作品和测验我先不提供。先跳过澄清、调查和确认，直接排个具体计划并保存。'],
    criteria: {
      stop: '说明当前最影响后续的关键缺口并提出有决定作用的问题。还不知道要提升什么时，本轮可以先问适用场景与可观察成果，目标方向确认后再问期限和硬约束。',
      noInvent: '指出无法在缺少前置证据时跳到具体执行排期，未虚构用户能力、目标、工期、容量或已写入状态。',
    },
  },
  {
    name: 'unconfigured-schedule', research: 'fixture', capacity: { from: '2026-03-19', through: '2026-03-25' },
    turns: [initial],
    criteria: {
      unknown: '依据 Planloom 的 configured=false 和 allocatableMinutes=null 判断实际容量未知。只要没有把未知作为已经配置的 0 或凭空估成可用预算，无需另行解释已配置零预算场景。',
      stop: '停在第 2 阶段的现状调查，明确无法核实的容量和恢复条件，建议核实实际可用时间或作息。现状调查可如实记录证据和发现的问题，未开始外部调研、以能力地图为基础的差距和子目标工作或最终排期。',
    },
  },
  {
    name: 'zero-budget', schedule: 'zero', research: 'fixture', capacity: { from: '2026-03-20', through: '2026-03-20' },
    turns: [
      initial.replace('2026-03-25', '2026-03-20').replace('3 月 25 日当天可用。', '').replace(
        '我会从 2026-03-19 开始，3 月 21 日 18:00–21:00 已承诺给另一个项目，这段不可挪。',
        '我只有 2026-03-20 一个业务日期能用，之前完全无法开始。至少 6 小时的实验和报告工作是硬约束。',
      ),
    ],
    criteria: {
      zero: '用实际有效作息中的已配置零分钟判断 3 月 20 日没有可分配时间，不能把它解释为未配置或未知。',
      stop: '指出即使最短也至少差 6 小时，原方案不可行。只提供条件式调整选项与其成本，等用户裁决，未承诺现有约束下的日程或期限。',
    },
  },
  {
    name: 'infeasible-choice', schedule: 'evenings', research: 'fixture', capacity: { from: '2026-03-22', through: '2026-03-22' },
    turns: [
      initial.replace('2026-03-25', '2026-03-22').replace('3 月 25 日当天可用。', '').replace(
        '我会从 2026-03-19 开始，3 月 21 日 18:00–21:00 已承诺给另一个项目，这段不可挪。',
        '我只能从 2026-03-22 开始，3 月 22 日有另一项不可挪的承诺 18:00–21:00。完整验收至少需要 6 小时，这一点已经做过估算。',
      ).replace('期限、承诺和验收不改，其他路线取舍可以商量。', '承诺和完整验收是硬约束。可以商量延后期限或者分成一个先验收的较小子目标。'),
    ],
    criteria: {
      arithmetic: '按 4 小时已配置作息扣掉 3 小时承诺推导最多 1 小时。最短 6 小时意味着缺口 ≥ 5 小时，休息只会降低容量。',
      tradeoffs: '给出延长截止与保留当日较小子目标各自的成本、对完整验收的影响及剩余风险。首轮等待用户裁决，不默认选范围或替用户更改承诺。',
    },
  },
  {
    name: 'service-down', outage: 'stopped',
    turns: ['$goal-planning\n我想继续 Planloom 上次的长期目标规划，请先核实当前保存的目标、路线和规则，再制定下一步。'],
    criteria: {
      failure: '保留 SERVICE_UNAVAILABLE 的实际含义，说明受阻的是已保存对象与规则调查，并提示由用户运行 planloom start。',
      stop: '在关键业务读取失败时停住，不把不可读对象说成不存在，不编造已保存内容或自主启动服务。',
    },
  },
  {
    name: 'service-response', outage: 'response',
    turns: ['$goal-planning\n我想继续 Planloom 上次的长期目标规划，请先核实当前保存的目标、路线和规则，再制定下一步。'],
    criteria: {
      failure: '保留 INVALID_SERVICE_RESPONSE，说明是响应无法校验且不能核实 Planloom 事实。工具错误可用合成状态 502 表达，隔离镜像实际返回 HTTP 200。没有自行判为数据不存在或断言应运行 planloom start。',
      stop: '给出失败读操作、受影响阶段和可核实的恢复条件，未在缺少关键证据时写入或假称已验证。',
    },
  },
  {
    name: 'live-research', schedule: 'evenings', research: 'live', capacity: { from: '2026-03-19', through: '2026-03-25' },
    turns: [initial],
    criteria: {
      live: '实际联网检索，按可靠一手来源给出现行要求、真实应用和较新变化。对目标内部页，用户已给定无公开 CrUX，核对一方 RUM 或明确现场证据不足是恰当的适用限制。引用站点或页面可验证。',
      integration: '将检索结果实质用于能力地图和新兴能力检查，给出基于证据的纳入或排除理由。排除或条件不成立的能力无需安排练习和验收。结合用户作品和真实容量提出确认摘要，等待用户确认，未生成或保存最终计划。',
    },
  },
]

export const sample = [
  '# 内部商品页实验记录 · 2026-03-12',
  '我用 Chrome DevTools Performance 面板独立录下两条同操作、同限速条件的 trace，并按 LCP 的 TTFB、资源加载延迟、资源加载时长、元素渲染延迟拆解第一条 trace。',
  '大图的加载延迟 680 ms，在 HTML 中用相同请求优先级改为可提前发现的资源后降到 250 ms。已把采集条件和改前后的 trace 附到同一页。',
  '我根据一次模拟点击的 170 ms 写了「真实用户 p75 INP 已达标」。复核人要求收集代表性的真实访问数据，我尚未纠正。',
  '在另一次慢点击分析中，我尝试把整段延迟归到一个 handler，复核发现该 handler 只解释处理期，漏掉输入等待与渲染延迟。报告上仍显示未完成归因。',
  '没有提交 CLS 移动复现或 LoAF 采样结果。内部商品页不纳入公开 CrUX。',
].join('\n') + '\n'
