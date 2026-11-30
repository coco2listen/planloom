import { readFileSync } from 'node:fs'

const phases = [
  '需求澄清', '探索与研究', '构建能力地图', '能力地图审查', '能力差距分析',
  '范围确认', '路线设计', '任务拆解', '完整方案确认', '写入与验证',
]
const dispositions = new Map([
  ['open', '待接续'],
  ['saved', '已按确认范围保存并核实'],
  ['retained', '方案已确认，未写入'],
  ['deferred', '规划已延期'],
  ['stopped', '规划已结束'],
])
const statuses = ['未开始', '进行中', '待用户确认', '已完成', '阻塞']

function requireLine(value, label) {
  if (typeof value !== 'string' || !value.trim() || value !== value.trim() || /[\r\n·]/u.test(value)) {
    throw new Error(label + '须为非空单行文字，内容不能含分隔符「·」')
  }
}

function validPhase(value) {
  return Number.isInteger(value) && value >= 1 && value <= phases.length
}

function phaseSet(values) {
  if (!Array.isArray(values) || values.some(value => !validPhase(value))) {
    throw new Error('阶段须为 1–10 的编号数组')
  }
  return new Set(values)
}

function requireObject(value, field) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(field + ' 须为对象')
  }
}

export function renderPlanningProgress(input) {
  requireObject(input, '进度输入')
  const { goals, focus, current, activity, status, completed, taskOnly = false, waived = [], recap = false, recovery } = input
  for (const [field, value] of Object.entries({ taskOnly, recap })) {
    if (typeof value !== 'boolean') throw new Error(field + ' 须为布尔值')
  }
  if (!Array.isArray(waived)) throw new Error('waived 须为数组')
  waived.forEach((item, index) => requireObject(item, 'waived[' + index + ']'))
  if (recovery !== undefined) requireObject(recovery, 'recovery')
  if (!Array.isArray(goals) || !goals.length) throw new Error('goals 须为非空目标数组')
  goals.forEach((goal, index) => requireObject(goal, 'goals[' + index + ']'))
  if (new Set(goals.map(goal => goal.name)).size !== goals.length) {
    throw new Error('须提供本轮会话的完整目标清单，目标名称不得重复')
  }
  for (const goal of goals) {
    requireLine(goal.name, '目标名称')
    if (!dispositions.has(goal.disposition)) throw new Error('目标处置无效：' + goal.name)
    if (goal.disposition === 'open' || goal.disposition === 'deferred' || goal.next !== undefined) {
      requireLine(goal.next, '下一步或恢复条件')
    }
    if (goal.disposition === 'deferred' || goal.disposition === 'stopped') {
      requireLine(goal.decision, '用户明确延期或结束该目标规划的原话')
    }
  }
  const target = goals.find(goal => goal.name === focus)
  if (!target) throw new Error('当前目标须在目标清单内')
  requireLine(activity, '具体环节')
  if (!statuses.includes(status) || (current === null) !== (status === '已完成')) {
    throw new Error('阶段和状态不一致')
  }
  const openGoals = goals.filter(goal => goal.disposition === 'open')
  if (current === null && openGoals.length) {
    throw new Error('仍有待接续目标：' + openGoals.map(goal => goal.name).join('、') + '。请继续可推进的目标或显示实际阻塞的阶段。')
  }
  if (current !== null && target.disposition !== 'open') {
    throw new Error('当前阶段须属于待接续目标')
  }
  if (status === '未开始') {
    if (current === 10) throw new Error('已确认的方案进入写入与验证，请按实际情况显示等待写入决定、核实或阻塞。')
    requireLine(target.decision, '用户明确将当前阶段留到后续的原话')
  }

  const done = phaseSet(completed)
  const omitted = phaseSet(waived.map(item => item.phase))
  for (const item of waived) requireLine(item.decision, '用户明确同意省略该规划阶段的依据')
  if (taskOnly) for (let phase = 2; phase <= 8; phase += 1) omitted.add(phase)
  if ([...omitted].some(phase => phase < 2 || phase > 8 || done.has(phase))) {
    throw new Error('省略仅适用于 02–08，且须与已经完成的阶段分开')
  }
  if (current !== null && (!validPhase(current) || done.has(current) || omitted.has(current))) {
    throw new Error('当前阶段须为尚未完成的适用阶段')
  }
  const limit = current ?? phases.length + 1
  const missing = phases.slice(0, limit - 1).filter((_, index) => !done.has(index + 1) && !omitted.has(index + 1))
  const delivery = target.disposition === 'saved' || target.disposition === 'retained'
  if (done.has(10) && (current !== null || !delivery)) {
    throw new Error('写入与验证完成时须记录最终交付处置并结束当前阶段')
  }
  if ((current >= 9 || (current === null && delivery)) && missing.length) {
    throw new Error('请先核对以下阶段的交付依据或回到待处理阶段：' + missing.join('、'))
  }

  const navigation = phases.map((label, index) => {
    const phase = index + 1
    if (done.has(phase)) return '✓ ' + label
    if (omitted.has(phase)) return '不适用 ' + label
    return phase === current ? '[' + label + ']' : label
  }).join(' → ')
  const pendingReadback = recovery?.goal === focus && !activity.startsWith('结果待核实')
  const location = pendingReadback ? '结果待核实，' + activity : activity
  const footer = [navigation, '当前：' + [focus, location, status].join(' · ')]
  const parts = []
  if (recovery !== undefined) {
    if (!goals.some(goal => goal.name === recovery?.goal && goal.disposition === 'open')) {
      throw new Error('结果待核实的目标须保留为待接续')
    }
    if (recovery.goal === focus && (current !== 10 || status !== '阻塞')) {
      throw new Error('结果待核实须停在写入与验证的阻塞状态')
    }
    const fields = [['attempt', '原提交'], ['evidence', '读回情况'], ['userCheck', '协助核查'], ['resume', '恢复后']]
    parts.push('结果待核实', '')
    for (const [key, label] of fields) {
      requireLine(recovery?.[key], label)
      parts.push('- ' + label + '。' + recovery[key])
    }
    parts.push('')
  }

  if (goals.length > 1 && (recap || current === null)) {
    const summary = goals.map(goal => '- ' + [goal.name, dispositions.get(goal.disposition), goal.next].filter(Boolean).join(' · '))
    const closing = openGoals.length ? '整体规划继续。' : '本轮整体规划已收尾。'
    parts.push(...summary, '', closing, '')
  }
  return parts.concat(footer).join('\n')
}

if (import.meta.main) {
  try {
    console.log(renderPlanningProgress(JSON.parse(readFileSync(0, 'utf8'))))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
