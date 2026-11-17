// day-draft 状态变体（day-draft 状态变体 ticket 29，1440×900）。版面、组件、差异表达与颜色分工沿用 ticket 27 Answer；
// 确认弹窗用 Dialog/Confirm，表单弹窗用 dialog()（ticket 17 的组件边界与未保存内容保护规则）。
// 依据：03 Q3/Q4/Q5/Q6/Q8/Q13；05 Q6.3；06 Q22/Q31；02 Q3/Q5；07 Q8；ticket 29 用户决定 1–3。
// 示例数据沿用 ticket 27 的 11-17 草稿场景（11-16 22:40 审阅）；新增的示例数据（不是需求事实）在 ticket 29 Comments 中注明。
import { Frame, T, Icon, col, rad, Inst } from './lib.mjs'
import { card, row, btn, alert, dialog } from './page.mjs'
import { confirmDialog, fact, formField } from './variants.mjs'
import { dayDraft, ITEMS, CONFLICTS } from './day-draft.mjs'

const W = 1440
const H = 900
const note = (text, color = 'muted-foreground', size = 'sm') => T(text, { size, color, w: 'fill', name: 'Note' })
const input = (Kind, Value, State = 'Default', p = {}) => Inst('Field/Input', { Kind, State, Value, w: 'fill', ...p })
const choice = (Checked, Label, Meta) => Inst('Choice', { Checked, Label, Meta, w: 'fill' })
const pair = (a, b) => row('Pair', { gap: 12, items: 'start' }, a, b)
const sk = (w, shape = 'Line', h) => Inst('Skeleton', { Shape: shape, w, ...(h ? { h } : {}) })
const patch = (list, id, p) => list.map((it) => (it.id === id ? { ...it, ...p } : it))
const plain = (it) => ({ ...it, diff: undefined, was: undefined, changed: undefined })

// ---------- 冲突已解决、可以发布（03 Q5、Q8）----------
// 第 5 项由 Web 移回 14:40–15:30：与差异基准相同，不再是移动；没有排程冲突，「发布为正式计划」可用
const RESOLVED_ITEMS = patch(ITEMS, 5, { start: 14 + 40 / 60, end: 15.5, time: '14:40–15:30', diff: undefined, was: undefined, conflict: undefined })
const RESOLVED = { items: RESOLVED_ITEMS, conflicts: [] }

// 发布确认（用户决定 1）：发布后不可撤回、该日期不能再次发布（03 Q3、Q5）；版本已变化时拒绝信息留在弹窗内（03 Q5.3）
const publishFacts = () => [
  fact('计划项', '6 项 · 已安排 6 小时 30 分'),
  fact('发布后', '成为 11月17日 的正式计划第 1 版，AI 取舍理由随之保留；该日期不能再次发布，之后只能做局部调整'),
]
const publishDialog = () =>
  confirmDialog({
    title: '发布 11月17日 的草稿？',
    note: '发布后不可撤回',
    body: [...publishFacts(), note('发布时按最新业务状态重新校验排程冲突与作息，不通过则不发布。', 'foreground-soft')],
    actions: [btn('Secondary', '取消', 'Focus'), btn('Primary', '确认发布')],
  })
const publishStaleDialog = () =>
  confirmDialog({
    title: '发布 11月17日 的草稿？',
    // Dialog/Confirm 隐藏页脚说明时 Actions 会靠左，所以确认弹窗一律给页脚说明
    note: '草稿没有发布',
    body: [...publishFacts(), alert('Warning', '未发布：你审阅期间草稿已被修改（AI 更新于 11月16日 22:52）。请重新审核差异与排程冲突后再发布。')],
    actions: [btn('Secondary', '关闭'), btn('Primary', '重新审核', 'Focus')],
  })

// 拒绝确认（03 Q4）：理由选填；拒绝后只读保留、不可恢复，不再占用该日期的活动草稿名额
const rejectDialog = () =>
  confirmDialog({
    title: '拒绝这份草稿？',
    note: '拒绝后不可恢复',
    body: [
      fact('草稿', '11月17日 · 6 项 · AI 更新于 11月16日 22:35'),
      formField('拒绝理由（选填）', input('Textarea', '未填写', 'Default', { h: 56 })),
      note('拒绝后草稿只读保留，不能再编辑或发布；可以重新为 11月17日 生成草稿，AI 生成时可以读取拒绝理由。', 'foreground-soft'),
    ],
    actions: [btn('Secondary', '取消', 'Focus'), btn('DangerSolid', '拒绝草稿')],
  })

// ---------- 过期草稿只读（03 Q6）----------
// 示例：11-18 查看未发布的 11-17 草稿（与 day-plan 变体中「11-17 已发布」是不同的示例时间线）；只读，不能编辑、发布或拒绝，保留查看差异
const EXPIRED = {
  badge: ['Neutral', '草稿 · 已过期'],
  readonly: true,
  save: null,
  blocker: null,
  banner: alert('Neutral', '草稿的业务日期已过，只读保留：不能编辑、发布或拒绝。'),
  conflictBadge: ['Neutral', '过期时未解决 1 项'],
  conflictNote: '草稿已过期，不能修改或发布；以上为过期时仍未解决的冲突。',
}

// ---------- 草稿从未被 AI 更新（03 Q13.1、ticket 27 用户决定）----------
// 示例：r1 AI 生成 → r2 Web 把第 5 项提前 10 分钟；没有 AI 整份替换，不显示差异开关
const NEVER_UPDATED_ITEMS = ITEMS.filter((it) => !it.removed).map(plain)
const NEVER_UPDATED = {
  diffAvailable: false,
  items: NEVER_UPDATED_ITEMS,
  revision: 'AI 生成于 11月16日 21:10 · 之后有 Web 修改',
  reasons: { source: '来自 AI 生成 · 11月16日 21:10', capacityTitle: '容量（AI 生成时）' },
}

// ---------- 「不可排程」冲突（06 Q22）----------
// 示例：草稿保存后，第 3 项关联的任务「刷 MySQL 面试题」于 11-16 22:44 被取消
const UNSCHEDULABLE = {
  items: patch(ITEMS, 3, { conflict: '排程冲突：不可排程（关联任务已取消）' }),
  conflicts: [
    { type: '不可排程', at: '11:10', detail: '「刷 MySQL 面试题」11:10–12:00 的关联任务已于 11月16日 22:44 取消，不能参与排程。可以删除该计划项，或改为关联其他任务。' },
    ...CONFLICTS,
  ],
}

// ---------- 作息未配置（06 Q31）----------
// MCP 拒绝含具体排程的草稿（Q31.1），所以 AI 生成的草稿没有计划项、只有未安排的任务；两项由 Web 新增（无 AI 理由），
// 冲突沿用「容量超出」并标记「作息未配置」，不把未配置表示为可分配 0（Q31.2）；草稿从未被 AI 更新，不显示差异开关
const NO_SCHEDULE_ITEMS = [
  { id: 2, start: 9.5, end: 11, time: '09:30–11:00', dur: '1 小时 30 分', cat: '实践', title: '实现订单查询接口', goal: 'Java 后端 · 项目实践', conflict: '排程冲突：容量超出（作息未配置）' },
  { id: 3, start: 11 + 10 / 60, end: 12, time: '11:10–12:00', dur: '50 分钟', cat: '学习', title: '刷 MySQL 面试题', goal: 'Java 后端 · 面试准备', conflict: '排程冲突：容量超出（作息未配置）' },
]
const NO_SCHEDULE_WHY = '作息未配置，没有生成具体安排。'
const NO_SCHEDULE = {
  diffAvailable: false,
  items: NO_SCHEDULE_ITEMS,
  schedule: null,
  revision: 'AI 生成于 11月16日 21:10 · 之后有 Web 修改',
  conflicts: [{ type: '容量超出 · 作息未配置', detail: '当前草稿已安排 2 小时 20 分。作息未配置时没有可分配时间，配置作息周模板后重新计算可分配时间与排程冲突。' }],
  conflictNote: '作息未配置时不能发布；发布时重新校验作息状态与排程。',
  blocker: row('Publish blocker', { gap: 6, w: 'hug' }, Icon('triangle-alert', 14, 'warning'), T('作息未配置，配置后才能发布', { size: 'sm', color: 'warning', name: 'Text' })),
  banner: row('Schedule notice', { gap: 8, items: 'start' }, alert('Warning', '作息未配置：时间轴不显示作息色带，无法计算可分配时间。草稿可以保存，但不能发布。'), btn('Secondary', '前往作息配置')),
  reasons: {
    source: '来自 AI 生成 · 11月16日 21:10',
    capacityTitle: '容量（AI 生成时）',
    capacity: [['任务类可分配', '作息未配置'], ['已安排', '0 分钟'], ['剩余', '—']],
    unscheduled: [['实现订单查询接口', NO_SCHEDULE_WHY], ['刷 MySQL 面试题', NO_SCHEDULE_WHY], ['编写订单服务单元测试', NO_SCHEDULE_WHY]],
  },
}

// ---------- 用户新增计划项（05 Q6.3、02 Q5）----------
// 示例：Web 在被删除的第 6 项原时段新增「设计订单表索引」；用户新增的计划项没有 AI 理由
const ADDED = { id: 8, start: 15.5, end: 16 + 20 / 60, time: '15:30–16:20', dur: '50 分钟', cat: '学习', title: '设计订单表索引', goal: 'Java 后端 · 项目实践', diff: ['Added', 'Web'] }
const ADDED_ITEMS = [...ITEMS.slice(0, 6), ADDED, ITEMS[6]]

// 表单弹窗（不套用 Dialog/Confirm）：有未保存的修改时点击外部与 Esc 不关闭，页脚提示「有未保存的修改」
const formFooter = (primary, dirty = true, state = 'Default', noteText = '有未保存的修改') => [dirty ? T(noteText, { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Footer note' }) : null, btn('Secondary', '取消'), btn('Primary', primary, state)]
const ADD_NOTE = '用户新增的计划项没有 AI 理由。有排程冲突时仍可保存，冲突显示在计划项上，未解决前不能发布。'

// 新增：关联已有任务或活动标签；每个计划项都有活动标签（05 Q6.3）
const addDialog = () =>
  dialog(
    '新增计划项',
    [
      formField('安排内容', Frame({ name: 'Choices', flex: 'col', gap: 8, w: 'fill', h: 'hug' }, choice('True', '已有任务', '从任务中选择，不在这里新建任务'), choice('False', '只用活动标签', '不关联任务，例如阅读或运动'))),
      pair(formField('任务', input('Select', '设计订单表索引')), formField('活动标签', input('Select', '学习'))),
      pair(formField('开始', input('Input', '15:30')), formField('结束', input('Input', '16:20', 'Focus'))),
      alert('Info', ADD_NOTE),
    ],
    formFooter('新增'),
  )

// 编辑：草稿可改时段、关联任务或活动标签（05 Q6.3）；AI 理由只读，不在表单中修改
const editFields = (start, end, state = 'Default') => [
  note('算法练习：二叉树遍历 · 原时段 19:00–20:30', 'muted-foreground'),
  pair(formField('关联任务', input('Select', '算法练习：二叉树遍历')), formField('活动标签', input('Select', '学习'))),
  pair(formField('开始', input('Input', start)), formField('结束', input('Input', end, state))),
  note('计划时长 1 小时 · AI 理由只读，不在这里修改', 'foreground-soft', 'xs'),
]
const editDialog = () => dialog('编辑计划项', editFields('19:00', '20:00', 'Focus'), formFooter('保存'))

// 保存失败与结果待核实（07 Q8.3、Q8.5）：保留输入，只由用户手动重试；重试沿用原请求标识
const saveFailedDialog = () => dialog('编辑计划项', [...editFields('19:00', '20:00'), alert('Danger', '保存失败：服务返回错误，修改没有保存，你的输入已保留。')], formFooter('重试'))
const unverifiedDialog = () =>
  dialog('编辑计划项', [...editFields('19:00', '20:00'), alert('Warning', '结果待核实：请求可能已保存，但没有收到结果。重新读取草稿后会核对；重试沿用原请求标识，不会重复保存。')], formFooter('重试'))

// 同字段冲突（02 Q3、用户决定 3）：AI 于 22:52 更新草稿时改了同一计划项的时段；Web 提交的时段与之相交，在字段旁二选一
const conflictDialog = () =>
  dialog(
    '编辑计划项',
    [
      note('实现订单查询接口 · 打开时为 09:30–11:00', 'muted-foreground'),
      pair(formField('开始', input('Input', '09:40', 'Error')), formField('结束', input('Input', '11:10', 'Error'))),
      Frame(
        { name: 'Field conflict', flex: 'col', gap: 8, w: 'fill', h: 'hug', p: 10, rounded: rad('md'), stroke: col('warning-dot') },
        row('Conflict head', { gap: 6, items: 'start' }, Icon('triangle-alert', 16, 'warning'), T('时段已被 AI 更新修改，请选择保留哪一个值', { size: 'sm', color: 'warning', w: 'fill' })),
        choice('False', '保留当前值：10:00–11:30', '11月16日 22:52 · AI 经 MCP'),
        choice('True', '使用你的修改：09:40–11:10', '将基于最新版本重新提交'),
        row('Conflict actions', { gap: 8, justify: 'end' }, btn('Primary', '确认')),
      ),
    ],
    // 工具栏仍为「已保存」（草稿已持久化）；冲突字段的本次修改没有保存，在表单内写明（用户决定 3）
    formFooter('保存', true, 'Disabled', '时段存在冲突，本次修改尚未保存'),
  )

// ---------- 用户裁决项标记（03 Q13.3、用户决定 2）----------
// 示例修订：第 2 项 r1 08:50–10:20 → r2 Web 改为 09:00–10:30 → r3 AI 改为 09:30–11:00；第 3 项 r2 Web 由 11:00–11:50 改为 11:10–12:00，r3 保持
const DECISION_ITEMS = patch(patch(ITEMS, 2, { decision: 'AI 更新改动了此前的 Web 修改（时段）' }), 3, { decision: 'AI 更新保留了此前的 Web 修改（时段）' })

// ---------- 加载中：只替换正在加载的区域（日期来自路由，外壳与日期照常显示）----------
const loadingTimeline = () => Frame({ name: 'Timeline', flex: 'col', gap: 10, w: 128, h: 666, p: 10, bg: col('card'), stroke: col('page-day-border'), rounded: rad('lg') }, sk('fill'), sk('fill', 'Block', 600))
const loadingList = () =>
  card('Plan items', { gap: 8, px: 12, pb: 12, stroke: col('page-day-border') }, row('List header', { gap: 12, pl: 4, h: 32 }, T('计划项', { size: 'lg', weight: 600 })), ...[0, 1, 2, 3, 4].map(() => sk('fill', 'Block', 56)))
const loadingAside = () => [
  card('Conflict report', { gap: 12, stroke: col('page-day-border') }, row('Header', { gap: 8 }, T('排程冲突', { size: 'lg', weight: 600 })), sk('fill', 'Block', 88)),
  card('AI reasons', { gap: 12, stroke: col('page-day-border') }, row('Title row', { gap: 8 }, T('AI 取舍理由', { size: 'lg', weight: 600 })), sk(160), sk('fill', 'Block', 56), sk('fill', 'Block', 120)),
]
const LOADING = {
  badge: null,
  badgeNode: sk(96),
  // 加载完成前不知道草稿是否被 AI 更新过，不显示差异开关（用户决定 5）；占位宽 106 = 开关 93 + 间距 12 + 分隔线 1，按钮位置与加载后一致
  actions: [Frame({ name: 'Switch placeholder', w: 106, h: 32 }), btn('Danger', '拒绝草稿', 'Disabled'), btn('Primary', '发布为正式计划', 'Disabled')],
  summary: row('Summary', { gap: 12 }, sk(320)),
  timelineNode: loadingTimeline(),
  planList: loadingList(),
  aside: loadingAside(),
}

// ---------- 画板 ----------
const VARIANT_LIST = [
  ['冲突已解决 可以发布', RESOLVED],
  ['发布确认', { ...RESOLVED, overlay: { kind: 'dialog', content: publishDialog() } }],
  ['发布时草稿版本已变化', { ...RESOLVED, overlay: { kind: 'dialog', content: publishStaleDialog() } }],
  ['拒绝确认', { overlay: { kind: 'dialog', content: rejectDialog() } }],
  ['过期草稿只读', EXPIRED],
  ['差异关闭', { diff: false }],
  ['从未被 AI 更新', NEVER_UPDATED],
  ['不可排程冲突', UNSCHEDULABLE],
  ['作息未配置', NO_SCHEDULE],
  ['用户新增计划项', { items: ADDED_ITEMS }],
  ['新增计划项表单', { overlay: { kind: 'dialog', content: addDialog() } }],
  ['编辑计划项表单', { overlay: { kind: 'dialog', content: editDialog() } }],
  ['用户裁决项标记', { items: DECISION_ITEMS }],
  ['同字段冲突 时段', { overlay: { kind: 'dialog', content: conflictDialog() } }],
  ['服务不可用', { connection: 'Unavailable', offline: true, banner: alert('Danger', '无法连接本地服务。以下数据可能已过期，提交已暂停；连接恢复后会重新读取。') }],
  ['服务异常', { connection: 'Error', offline: true, banner: alert('Warning', '本地服务返回异常。以下数据可能已过期，提交已暂停；恢复后会重新读取。') }],
  ['保存失败', { save: 'Failed', overlay: { kind: 'dialog', content: saveFailedDialog() } }],
  ['结果待核实', { save: 'Unverified', overlay: { kind: 'dialog', content: unverifiedDialog() } }],
  ['加载中', LOADING],
]

export const DAY_DRAFT_VARIANTS = VARIANT_LIST.map(([name, st], i) => {
  const full = `day-draft / 变体 / ${name}`
  // 默认画板在 y 0；变体从 y 1100 起每行 4 张
  return { name: full, width: W, x: (i % 4) * (W + 160), y: 1100 + Math.floor(i / 4) * 1100, jsx: () => dayDraft({ width: W, height: H, name: full, st }) }
})
