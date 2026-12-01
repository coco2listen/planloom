import { expect, test } from 'vitest'
import { renderPlanningProgress } from '../../skills/goal-planning/scripts/planning-progress.mjs'

const taskPreview = {
  goals: [{ name: '调试', disposition: 'open', next: '确认保存范围' }],
  focus: '调试',
  current: 9,
  activity: '预览单项任务',
  status: '待用户确认',
  completed: [1],
}

test('单项交付保留确认阶段，整组方案须交代缺失的阶段', () => {
  expect({
    task: renderPlanningProgress({ ...taskPreview, taskOnly: true }),
    full: (() => {
      try {
        return renderPlanningProgress(taskPreview)
      } catch (error) {
        return error.message
      }
    })(),
  }).toMatchInlineSnapshot(`
    {
      "full": "请先核对以下阶段的交付依据或回到待处理阶段：探索与研究、构建能力地图、能力地图审查、能力差距分析、范围确认、路线设计、任务拆解",
      "task": "✓ 需求澄清 → 不适用 探索与研究 → 不适用 构建能力地图 → 不适用 能力地图审查 → 不适用 能力差距分析 → 不适用 范围确认 → 不适用 路线设计 → 不适用 任务拆解 → [完整方案确认] → 写入与验证
    当前：调试 · 预览单项任务 · 待用户确认",
    }
  `)
})

test('列出全部目标处置，待续目标保持开放，延期须有用户决定', () => {
  const review = {
    goals: [
      { name: '调试', disposition: 'saved' },
      { name: '面试', disposition: 'saved' },
      { name: '答辩', disposition: 'open', next: '确认交付材料' },
    ],
    focus: '面试',
    current: null,
    activity: '共享归属已核实',
    status: '已完成',
    completed: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  }
  const summarize = goals => renderPlanningProgress({ ...review, goals }).split('\n').slice(0, 5)
  const deferred = { name: '答辩', disposition: 'deferred', next: '等待导师意见' }
  expect({
    continues: renderPlanningProgress({ ...review, focus: '答辩', current: 1, activity: '确认交付材料',
      status: '待用户确认', completed: [], recap: true }).split('\n').slice(0, 5),
    closes: summarize(review.goals.with(2, { ...deferred, decision: '答辩规划等导师反馈后再继续' })),
    invalidCompletion: (() => {
      try {
        return summarize(review.goals)
      } catch (error) {
        return error.message
      }
    })(),
    invalidDeferral: (() => {
      try {
        return summarize(review.goals.with(2, deferred))
      } catch (error) {
        return error.message
      }
    })(),
  }).toMatchInlineSnapshot(`
    {
      "closes": [
        "- 调试 · 已按确认范围保存并核实",
        "- 面试 · 已按确认范围保存并核实",
        "- 答辩 · 规划已延期 · 等待导师意见",
        "",
        "本轮整体规划已收尾。",
      ],
      "continues": [
        "- 调试 · 已按确认范围保存并核实",
        "- 面试 · 已按确认范围保存并核实",
        "- 答辩 · 待接续 · 确认交付材料",
        "",
        "整体规划继续。",
      ],
      "invalidCompletion": "仍有待接续目标：答辩。请继续可推进的目标或显示实际阻塞的阶段。",
      "invalidDeferral": "用户明确延期或结束该目标规划的原话须为非空单行文字，内容不能含分隔符「·」",
    }
  `)
})

test('保留未开始的阶段需要用户明确暂缓该阶段', () => {
  const pending = {
    ...taskPreview,
    current: 6,
    activity: '后续确认准备范围',
    status: '未开始',
    completed: [1, 2, 3, 4, 5],
  }
  const render = decision => {
    try {
      return renderPlanningProgress({ ...pending, goals: [{ ...pending.goals[0], decision }] })
    } catch (error) {
      return error.message
    }
  }
  expect({ postponed: render('这轮暂缓范围确认'), unexplained: render(undefined) }).toMatchInlineSnapshot(`
    {
      "postponed": "✓ 需求澄清 → ✓ 探索与研究 → ✓ 构建能力地图 → ✓ 能力地图审查 → ✓ 能力差距分析 → [范围确认] → 路线设计 → 任务拆解 → 完整方案确认 → 写入与验证
    当前：调试 · 后续确认准备范围 · 未开始",
      "unexplained": "用户明确将当前阶段留到后续的原话须为非空单行文字，内容不能含分隔符「·」",
    }
  `)
})

test('确认方案后，等待写入决定属于进行中的规划', () => {
  const pendingWrite = {
    ...taskPreview,
    goals: [{ ...taskPreview.goals[0], decision: '写入等我明确选择再继续' }],
    current: 10,
    activity: '等待写入决定',
    taskOnly: true,
    completed: [1, 9],
  }
  expect({
    waiting: renderPlanningProgress(pendingWrite).split('\n').at(-1),
    skipped: (() => {
      try {
        return renderPlanningProgress({ ...pendingWrite, status: '未开始' })
      } catch (error) {
        return error.message
      }
    })(),
  }).toMatchInlineSnapshot(`
    {
      "skipped": "已确认的方案进入写入与验证，请按实际情况显示等待写入决定、核实或阻塞。",
      "waiting": "当前：调试 · 等待写入决定 · 待用户确认",
    }
  `)
})

test('写入待核实时保留恢复反馈和阻塞进度', () => {
  expect(renderPlanningProgress({
    ...taskPreview,
    current: 10,
    activity: '核对原提交',
    status: '阻塞',
    taskOnly: true,
    completed: [1, 9],
    recovery: {
      goal: '调试',
      attempt: '已提交方案 v1，返回 RESULT_UNVERIFIED。本轮未再次提交。',
      evidence: '任务归属已核实，目标详情返回 SERVICE_UNAVAILABLE。',
      userCheck: '可在 /goals/42 核对目标的成果条件。',
      resume: '先读回目标 42，逐项核对方案 v1。',
    },
  })).toMatchInlineSnapshot(`
    "结果待核实

    - 原提交。已提交方案 v1，返回 RESULT_UNVERIFIED。本轮未再次提交。
    - 读回情况。任务归属已核实，目标详情返回 SERVICE_UNAVAILABLE。
    - 协助核查。可在 /goals/42 核对目标的成果条件。
    - 恢复后。先读回目标 42，逐项核对方案 v1。

    ✓ 需求澄清 → 不适用 探索与研究 → 不适用 构建能力地图 → 不适用 能力地图审查 → 不适用 能力差距分析 → 不适用 范围确认 → 不适用 路线设计 → 不适用 任务拆解 → ✓ 完整方案确认 → [写入与验证]
    当前：调试 · 结果待核实，核对原提交 · 阻塞"
  `)
})

test('拒绝失效焦点、提前交付与形状错误的进度输入', () => {
  const current = { ...taskPreview, current: 1, completed: [], taskOnly: false }
  const observations = [
    { ...current, goals: [...current.goals, { name: '已交付', disposition: 'saved' }], focus: '已交付' },
    { ...current, completed: [10] }, { ...current, goals: [null] }, { ...current, waived: null },
    { ...current, waived: [null] }, { ...current, taskOnly: 'false' }, current,
  ].map(input => {
    try {
      return renderPlanningProgress(input).split('\n')[0]
    } catch (error) {
      return error.message
    }
  })
  expect(observations).toMatchInlineSnapshot(`
    [
      "当前阶段须属于待接续目标",
      "写入与验证完成时须记录最终交付处置并结束当前阶段",
      "goals[0] 须为对象",
      "waived 须为数组",
      "waived[0] 须为对象",
      "taskOnly 须为布尔值",
      "[需求澄清] → 探索与研究 → 构建能力地图 → 能力地图审查 → 能力差距分析 → 范围确认 → 路线设计 → 任务拆解 → 完整方案确认 → 写入与验证",
    ]
  `)
})

test('当前阶段归属、最终交付顺序与嵌套字段诊断在输入组合间保持一致', () => {
  const diagnostics = new Map()
  const examples = []
  function check(input, expected) {
    let observed = '允许推进'
    try {
      renderPlanningProgress(input)
    } catch (error) {
      observed = error.message
    }
    diagnostics.set(expected, (diagnostics.get(expected) ?? 0) + 1)
    if (observed !== expected) examples.push({ input, observed, expected })
  }
  for (let phase = 1; phase <= 10; phase++) {
    const completed = Array.from({ length: phase - 1 }, (_, index) => index + 1)
    const progress = { ...taskPreview, current: phase, completed, status: '进行中' }
    for (const disposition of ['open', 'saved', 'retained', 'deferred', 'stopped']) {
      const goals = [...taskPreview.goals, { name: '下一项', disposition, next: '核对范围', decision: '本轮先处理其他目标' }]
      for (const order of [goals, goals.toReversed()]) {
        check({ ...progress, goals: order, focus: '下一项' }, disposition === 'open' ? '允许推进' : '当前阶段须属于待接续目标')
      }
    }
    if (phase !== 10) {
      for (const done of [[10, ...completed], [...completed, 10]]) {
        check({ ...progress, completed: done }, '写入与验证完成时须记录最终交付处置并结束当前阶段')
      }
    }
  }

  const current = { ...taskPreview, current: 1, completed: [] }
  for (const invalid of [null, '', 0, [], true]) {
    for (let index = 0; index < 3; index++) {
      const goals = Array.from({ length: index }, (_, i) => ({ ...taskPreview.goals[0], name: '目标' + i }))
      const waived = Array.from({ length: index }, (_, i) => ({ phase: i + 2, decision: '已确认适用范围' }))
      check({ ...current, goals: [...goals, invalid] }, 'goals[' + index + '] 须为对象')
      check({ ...current, waived: [...waived, invalid] }, 'waived[' + index + '] 须为对象')
    }
    check({ ...current, recovery: invalid }, 'recovery 须为对象')
    if (typeof invalid !== 'boolean') {
      for (const field of ['recap', 'taskOnly']) check({ ...current, [field]: invalid }, field + ' 须为布尔值')
    }
  }
  expect({ cases: Object.fromEntries(diagnostics), counterexamples: examples }).toMatchInlineSnapshot(`
    {
      "cases": {
        "goals[0] 须为对象": 5,
        "goals[1] 须为对象": 5,
        "goals[2] 须为对象": 5,
        "recap 须为布尔值": 4,
        "recovery 须为对象": 5,
        "taskOnly 须为布尔值": 4,
        "waived[0] 须为对象": 5,
        "waived[1] 须为对象": 5,
        "waived[2] 须为对象": 5,
        "允许推进": 20,
        "写入与验证完成时须记录最终交付处置并结束当前阶段": 18,
        "当前阶段须属于待接续目标": 80,
      },
      "counterexamples": [],
    }
  `)
})
