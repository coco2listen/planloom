// day-plan 状态变体（day-plan 状态变体 ticket 28，1440×900）。版面、组件与颜色分工沿用 ticket 26 Answer；
// 确认弹窗用 Dialog/Confirm，表单弹窗用 dialog()（ticket 17 的组件边界与未保存内容保护规则）。
// 依据：03 Q4/Q10/Q12；04 Q4/Q6/Q9/Q14/Q16/Q18/Q21/Q23/Q25；05 Q6；06 Q12/Q16/Q22/Q23/Q31；02 Q3；07 Q8。
// 部分辅助函数与示例数据导出给 day-review 状态变体（ticket 42）复用。
// 示例数据沿用 ticket 26 的 11月16日 场景；11月17日 的作息沿用 day-draft；新增的示例数据（不是需求事实）在 ticket 28 Comments 中注明。
import { Frame, T, Icon, col, rad, Inst } from './lib.mjs'
import { card, row, spacer, btn, badge, alert, dialog } from './page.mjs'
import { confirmDialog, fact, formField } from './variants.mjs'
import { dayPlan, ITEMS, TL, WORKSPACE_TOP, TOOLTIP_H } from './day-plan.mjs'
import { SCHEDULE as SCHEDULE_1117 } from './day-draft.mjs'

const W = 1440
const H = 900
export const note = (text, color = 'muted-foreground', size = 'sm') => T(text, { size, color, w: 'fill', name: 'Note' })
export const input = (Kind, Value, State = 'Default', p = {}) => Inst('Field/Input', { Kind, State, Value, w: 'fill', ...p })
const choice = (Checked, Label, Meta) => Inst('Choice', { Checked, Label, Meta, w: 'fill' })
const item = (id, patch = {}) => ({ ...ITEMS.find((it) => it.id === id), ...patch })
export const BLANK = { actual: null, progress: '', segments: [], chips: [], position: '', problem: '', disposition: '', note: '', deleteNote: null }
const summaryText = (text) => row('Summary', { gap: 12 }, T(text, { size: 'sm', color: 'foreground-soft', name: 'Plan version' }))
export const listCard = (...kids) => card('Plan items', { gap: 8, px: 12, pb: 12, stroke: col('page-day-border') }, row('List header', { gap: 8, pl: 4, h: 32 }, T('计划项', { size: 'lg', weight: 600 })), ...kids)
export const sk = (w, shape = 'Line', h) => Inst('Skeleton', { Shape: shape, w, ...(h ? { h } : {}) })

// ---------- 补充 A：今天没有正式计划（03 Q12、04 Q9.2）----------
// 不提供生成或新建整份计划的入口（03 Q12.1、06 Q31.5）；计划外活动照常记录；没有选中对象，不显示右栏
export const emptyToday = (title, text) =>
  listCard(
    Frame(
      { name: 'Empty state', flex: 'col', items: 'center', gap: 6, w: 'fill', h: 'hug', py: 28 },
      Icon('calendar', 24, 'muted-foreground'),
      T(title, { size: 'md', weight: 600, name: 'Title' }),
      T(text, { size: 'sm', color: 'muted-foreground', name: 'Text' }),
    ),
  )
export const UNPLANNED_A = [{ time: '10:00–11:20', dur: '1 小时 20 分', cat: '学习', title: '阅读 Spring 官方文档：事务管理', meta: '未关联任务', actual: '1 小时 20 分' }]
export const NO_PLAN = {
  selected: null,
  items: [],
  summary: summaryText('无正式计划'),
  actions: [btn('Link', '编辑当日作息例外'), btn('Secondary', '开始复盘')],
  planList: emptyToday('今天没有正式计划', '可以在下方记录今天实际进行的计划外活动。'),
  unplanned: UNPLANNED_A,
  aside: null,
}

// ---------- 补充 B：未来日期有待审核草稿（03 Q4、04 Q9.3）----------
// 草稿事实沿用 day-draft（界面不显示内部修订序号）；未来日期不能复盘、不能记录计划外活动
const draftEntry = () =>
  listCard(
    Frame(
      { name: 'Draft entry', flex: 'row', items: 'center', gap: 12, w: 'fill', h: 'hug', p: 14, rounded: rad('md'), stroke: col('border-strong') },
      Frame({ name: 'Icon wrap', flex: 'row', items: 'center', justify: 'center', w: 36, h: 36, rounded: rad('md'), bg: col('muted') }, Icon('file-text', 18, 'foreground-soft')),
      Frame(
        { name: 'Text', flex: 'col', gap: 2, w: 'fill', h: 'hug' },
        T('有 1 份草稿待审核', { size: 'md', weight: 600, name: 'Title' }),
        T('AI 更新于 11月16日 22:35 · 之后有 Web 修改', { size: 'sm', color: 'muted-foreground', name: 'Meta' }),
        Inst('Alert/Inline', { Tone: 'Warning', Text: '存在 1 项排程冲突，解决后才能发布' }),
      ),
      btn('Primary', '审阅草稿'),
    ),
    Frame({ name: 'Empty note', flex: 'row', justify: 'center', w: 'fill', h: 'hug', py: 16 }, T('草稿发布后，这里显示正式计划', { size: 'sm', color: 'muted-foreground' })),
  )
const FUTURE = { mode: 'future', date: ['17日', '星期二'], today: 'Default', now: null, schedule: SCHEDULE_1117, unplanned: null }

// ---------- 未来日期有正式计划（04 Q6.5、Q21.6、Q25）----------
// 11-17 草稿发布后的正式计划（冲突已解决，第 5 项回到 14:40–15:30）；计划层未冻结，可改时段、新增、删除；执行层只开放备注
const FUTURE_ITEMS = [
  { id: 1, start: 8.5, end: 9 + 20 / 60, time: '08:30–09:20', dur: '50 分钟', cat: '复习', review: '复习 · 第 1 轮', title: 'Redis 持久化', goal: null, status: 'NotStarted' },
  { id: 2, start: 9.5, end: 11, time: '09:30–11:00', dur: '1 小时 30 分', cat: '实践', title: '实现订单查询接口', goal: 'Java 后端 · 项目实践', status: 'NotStarted' },
  { id: 3, start: 11 + 10 / 60, end: 12, time: '11:10–12:00', dur: '50 分钟', cat: '学习', title: '刷 MySQL 面试题', goal: 'Java 后端 · 面试准备', status: 'NotStarted' },
  { id: 4, start: 13.5, end: 14.5, time: '13:30–14:30', dur: '1 小时', cat: '实践', title: 'Docker 入门：网络与数据卷', goal: 'DevOps', status: 'NotStarted' },
  { id: 5, start: 14 + 40 / 60, end: 15.5, time: '14:40–15:30', dur: '50 分钟', cat: '实践', title: '编写订单服务单元测试', goal: 'Java 后端 · 项目实践', status: 'NotStarted' },
  { id: 7, start: 19, end: 20.5, time: '19:00–20:30', dur: '1 小时 30 分', cat: '学习', title: '算法练习：二叉树遍历', goal: 'Java 后端 · 面试准备', status: 'NotStarted' },
]

// ---------- 过去业务日（03 Q10、04 Q6、06 Q28）----------
// 11-15 的正式计划：计划层冻结，不显示计时（现在开始的计时不属于该业务日，04 Q15）；执行事实、补确认复习达标、计划外活动、复盘仍可用
const PAST_ITEMS = [
  item(1, { review: '复习 · 第 1 轮' }),
  item(2),
  item(3, { tags: [] }),
  item(4, { status: 'Done', actual: '40 分钟', running: null, overtime: false }),
  item(5, { status: 'NotStarted', due: false }),
  item(6, { conflict: null }),
  item(7, { status: 'Undone', actual: '1 小时' }),
]

// ---------- 未结束计时提醒（04 Q14）----------
// 11-16 09:20（当前时刻线避开「复习」色带文字）：11-15 23:50 开始的计时没有停止。不自动停止、不推测结束时刻；用户停止或修正为真实结束时刻
const MORNING_ITEMS = ITEMS.map((it) => ({ ...it, status: 'NotStarted', actual: null, running: null, overtime: false, tags: [], due: it.id === 1, reviewConfirm: false }))
const runningTimerNotice = () =>
  Frame(
    { name: 'Running timer notice', flex: 'row', items: 'center', gap: 10, w: 'fill', h: 'hug', px: 14, py: 10, rounded: rad('md'), bg: col('warning-soft') },
    Icon('triangle-alert', 16, 'warning'),
    Frame(
      { name: 'Text', flex: 'col', gap: 2, w: 'fill', h: 'hug' },
      T('11月15日「整理面试笔记」的计时仍在运行，开始于 11月15日 23:50', { size: 'base', weight: 500, color: 'warning', name: 'Title' }),
      T('计时不会自动停止。请修正为真实结束时刻，或现在停止。', { size: 'sm', color: 'foreground-soft', name: 'Text' }),
    ),
    btn('Link', '查看 11月15日'),
    btn('Secondary', '现在停止'),
    btn('Primary', '修正结束时刻'),
  )

// ---------- 复习计划项（06 Q12.3、Q23）----------
// 示例：第 2 轮拆为两个计划项（08:00–08:25、08:30–09:20），达标按轮确认一次
const REVIEW_ITEMS = (reviewed) => [
  { id: 8, start: 8, end: 8 + 25 / 60, time: '08:00–08:25', dur: '25 分钟', cat: '复习', review: '复习 · 第 2 轮', title: 'MySQL 索引原理', goal: null, status: 'Done', actual: '25 分钟', reviewConfirm: !reviewed, reviewed },
  item(1, { reviewConfirm: !reviewed, reviewed }),
  ...ITEMS.slice(1),
]
const reviewBlock = (confirmed) =>
  Frame(
    { name: 'Review group', flex: 'col', gap: 8, w: 'fill', h: 'hug' },
    T('复习范围与完成标准', { size: 'sm', weight: 600, color: 'muted-foreground', name: 'Group title' }),
    Frame(
      { name: 'Locked', flex: 'col', gap: 8, w: 'fill', h: 'hug', px: 12, py: 10, bg: col('muted'), rounded: rad('md') },
      Frame({ name: 'Scope', flex: 'col', gap: 2, w: 'fill', h: 'hug' }, T('锁定范围（原任务「MySQL 索引原理」）', { size: 'xs', color: 'muted-foreground', name: 'Caption' }), T('B+ 树结构、聚簇索引与二级索引、覆盖索引、最左前缀、索引下推', { size: 'sm', w: 'fill', name: 'Value' })),
      Frame({ name: 'Standard', flex: 'col', gap: 2, w: 'fill', h: 'hug' }, T('完成标准', { size: 'xs', color: 'muted-foreground', name: 'Caption' }), T('不看资料讲清 B+ 树查找过程，并独立判断 5 条 SQL 是否走索引', { size: 'sm', w: 'fill', name: 'Value' })),
    ),
    T('第 2 轮共 2 个计划项：08:00–08:25、08:30–09:20（本项）', { size: 'sm', color: 'foreground-soft', w: 'fill', name: 'Round items' }),
    confirmed
      ? row('Confirmed', { gap: 8 }, Icon('circle-check', 16, 'success-foreground'), T('第 2 轮已于 11月16日 10:05 确认达标', { size: 'sm', color: 'success-foreground', name: 'Text' }), spacer(), btn('Link', '撤销达标'))
      : row('Confirm', { gap: 8 }, note('同一轮只需确认一次；确认不改变各计划项的执行状态与记录。', 'muted-foreground', 'xs'), btn('Secondary', '确认复习达标')),
  )
const REVIEW_DETAIL = (confirmed) => ({ ...BLANK, actual: '50 分钟', segments: [['08:30–09:20', '50 分钟']], reason: '第 2 轮于 11月16日 到期。', deleteNote: '已有执行事实，不能删除', slot: { review: reviewBlock(confirmed) } })

// ---------- 生活计划项（06 Q16）----------
// 示例：「用餐」标签已开启「纳入计划与记录」，按作息生成「午餐」；可选记录，「未开始」不计为未完成
const LIFE = { id: 9, start: 12, end: 12.5, time: '12:00–12:30', dur: '30 分钟', cat: '用餐', title: '午餐', goal: null, status: 'NotStarted', life: true }
const LIFE_ITEMS = [...ITEMS.slice(0, 3), LIFE, ...ITEMS.slice(3)]

// ---------- 同字段冲突（02 Q3）：处置意愿是 MCP 可写的执行侧字段（04 Q8）----------
export const conflictBox = () =>
  Frame(
    { name: 'Field conflict', flex: 'col', gap: 8, w: 'fill', h: 'hug', p: 10, rounded: rad('md'), stroke: col('warning-dot') },
    row('Conflict head', { gap: 6, items: 'start' }, Icon('triangle-alert', 16, 'warning'), T('处置意愿已被其他渠道修改，请选择保留哪一个值', { size: 'sm', color: 'warning', w: 'fill' })),
    choice('False', '保留当前值：延期', '11月16日 14:12 · AI 经 MCP'),
    choice('True', '使用你的修改：暂停', '将基于最新版本重新提交'),
    row('Conflict actions', { gap: 8, justify: 'end' }, btn('Primary', '确认')),
  )
export const fieldRow = (l, ...kids) => row(`Field/${l}`, { gap: 12, items: 'center' }, T(l, { size: 'sm', color: 'foreground-soft', name: 'Label', w: 64 }), Frame({ name: 'Control', flex: 'row', items: 'center', gap: 8, w: 'fill', h: 'hug' }, ...kids))

// ---------- 保存失败与结果待核实（07 Q8.3、Q8.5）----------
export const retryRow = (tone, text) => row(`Result/${tone}`, { gap: 8, items: 'start' }, alert(tone, text), btn('Secondary', '重试'))

// ---------- 快捷反馈互斥（04 Q23.2）----------
const exclusiveNotice = () =>
  Frame(
    { name: 'Exclusive notice', flex: 'col', gap: 8, w: 'fill', h: 'hug', p: 10, rounded: rad('md'), bg: col('info-soft') },
    row('Head', { gap: 6, items: 'start' }, Icon('info', 16, 'info-foreground'), T('「时间不够」与「时间太长」不能同时选择。改为「时间太长」会取消「时间不够」；估计进度、执行位置等其他信息不变。', { size: 'sm', color: 'info-foreground', w: 'fill' })),
    row('Actions', { gap: 8, justify: 'end' }, btn('Secondary', '保留「时间不够」'), btn('Primary', '改为「时间太长」')),
  )

// ---------- 加载中：只替换正在加载的区域（日期来自路由，工具栏与外壳照常显示）----------
export const loadingTimeline = () => Frame({ name: 'Timeline', flex: 'col', gap: 10, w: 128, h: 666, p: 10, bg: col('card'), stroke: col('page-day-border'), rounded: rad('lg') }, sk('fill'), sk('fill', 'Block', 600))
export const loadingList = () => listCard(...[0, 1, 2, 3, 4].map(() => sk('fill', 'Block', 56)))
export const loadingUnplanned = () => card('Unplanned activities', { gap: 8, px: 12, pb: 12, stroke: col('page-day-border') }, row('Unplanned header', { gap: 8, pl: 4, h: 32 }, T('计划外活动', { size: 'lg', weight: 600 })), sk('fill', 'Block', 56))
export const loadingAside = () => card('Plan item detail', { gap: 12, stroke: col('page-day-border') }, sk(200, 'Line', 20), sk(140), sk('fill', 'Block', 72), sk('fill', 'Block', 72), sk('fill', 'Block', 160))

// ---------- 弹窗 ----------
// 停止并开始（04 Q16.2）：开始第 5 项的计时时，第 4 项仍在计时
const stopAndStart = () =>
  confirmDialog({
    title: '停止当前计时并开始新的计时？',
    note: '同一时刻只能有一个计时',
    body: [
      fact('正在计时', 'Docker 入门：镜像与容器 · 计时中 00:50:12'),
      fact('将要开始', '编写订单服务单元测试'),
      note('停止后「Docker 入门」保持「进行中」，执行状态由你另行修改；「编写订单服务单元测试」改为「进行中」。', 'foreground-soft'),
    ],
    actions: [btn('Secondary', '取消'), btn('Primary', '停止并开始')],
  })

// 计划项完成与任务完成确认相互独立（04 Q4）：可只完成本次计划项
const completeItem = () =>
  confirmDialog({
    title: '把「刷 MySQL 面试题」标为已完成',
    desc: '计划项完成不等于任务完成。是否同时确认任务完成？',
    note: '任务完成确认可在任务详情中撤销',
    body: [
      fact('任务完成标准', '能独立回答 30 道 MySQL 高频面试题，并整理成笔记'),
      Frame({ name: 'Choices', flex: 'col', gap: 8, w: 'fill', h: 'hug' }, choice('True', '只完成本次计划项', '任务保持待办，之后可以继续安排'), choice('False', '同时确认任务完成', '任务「刷 MySQL 面试题」标为已完成')),
    ],
    actions: [btn('Secondary', '取消'), btn('Primary', '确认')],
  })

// 计时运行中改为已完成或未完成（04 Q21.3）：拒绝停止则计时与原状态都不变
const stopBeforeStatus = () =>
  confirmDialog({
    title: '计时仍在运行，是否停止？',
    size: 'Compact',
    body: [fact('计时中', 'Docker 入门：镜像与容器 · 00:50:12'), note('标为「已完成」需要先停止计时。选择「保留计时」时，计时与执行状态都不变。', 'foreground-soft')],
    actions: [btn('Secondary', '保留计时'), btn('Primary', '停止并标为已完成')],
  })

// 删除没有有效执行事实的计划项（05 Q6.4、04 Q18）
const deleteItem = () =>
  confirmDialog({
    title: '删除计划项？',
    size: 'Compact',
    note: '删除记录可在版本历史中查看',
    body: [fact('计划项', '19:00–20:30 算法练习：二叉树遍历'), note('删除后生成正式计划第 4 版；关联任务不受影响，可以重新新增。', 'foreground-soft')],
    actions: [btn('Secondary', '取消'), btn('DangerSolid', '删除')],
  })

// 表单弹窗（不套用 Dialog/Confirm）：有未保存的修改时点击外部与 Esc 不关闭，页脚提示「有未保存的修改」
export const formFooter = (primary, dirty = true) => [dirty ? T('有未保存的修改', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Footer note' }) : null, btn('Secondary', '取消'), btn('Primary', primary)]
export const pair = (a, b) => row('Pair', { gap: 12, items: 'start' }, a, b)

// 补录时段：与已有有效执行时段重叠时拒绝保存并返回冲突时段（04 Q16.3、Q16.4）
const backfill = () =>
  dialog(
    '补录执行时段',
    [
      note('刷 MySQL 面试题 · 11月16日', 'muted-foreground'),
      pair(formField('开始', input('Input', '11月16日 12:00', 'Error')), formField('结束', input('Input', '11月16日 12:50', 'Error'))),
      alert('Danger', '未保存：与计划外活动「排查本地 MySQL 连接问题」的执行时段 12:40–13:10 重叠。首尾相接不算重叠。'),
    ],
    formFooter('保存'),
  )

// 计划层修改时段：保存后产生新的正式计划版本（03 Q9、05 Q6.4）
const editTime = () =>
  dialog(
    '修改计划时段',
    [
      note('刷 MySQL 面试题 · 原时段 11:10–12:00', 'muted-foreground'),
      pair(formField('开始', input('Input', '11:10')), formField('结束', input('Input', '11:50', 'Focus'))),
      note('计划时长 40 分钟', 'foreground-soft'),
      alert('Info', '保存后生成正式计划第 4 版；已记录的执行时段不受影响。'),
    ],
    formFooter('保存'),
  )

// 新增单个计划项：关联已有任务或活动标签，不新建任务（05 Q6.4）
const addItem = () =>
  dialog(
    '新增计划项',
    [
      formField('安排内容', Frame({ name: 'Choices', flex: 'col', gap: 8, w: 'fill', h: 'hug' }, choice('True', '已有任务', '从任务中选择，不在这里新建任务'), choice('False', '活动标签', '不关联任务，例如阅读或运动'))),
      formField('任务', input('Select', '设计订单表索引')),
      pair(formField('开始', input('Input', '20:40')), formField('结束', input('Input', '21:20'))),
      alert('Info', '保存后生成正式计划第 4 版。有排程冲突时仍可保存，冲突会显示在计划项上。'),
    ],
    formFooter('新增'),
  )

// 记录计划外活动：今天及过去业务日可记录，不改变正式计划（04 Q9、Q17）
const addUnplanned = () =>
  dialog(
    '记录计划外活动',
    [
      formField('名称', input('Input', '回看 MySQL 锁的讲解视频')),
      pair(formField('活动标签', input('Select', '学习')), formField('关联任务（选填）', input('Select', '刷 MySQL 面试题'))),
      pair(formField('开始', input('Input', '11月16日 12:05')), formField('结束', input('Input', '11月16日 12:35'))),
      formField('备注（选填）', input('Textarea', '未填写', 'Default', { h: 56 })),
      note('记录计划外活动不改变正式计划。', 'muted-foreground', 'xs'),
    ],
    formFooter('保存'),
  )

// ---------- 画板 ----------
// 过去业务日的宿主参数；day-versions 的过去业务日变体复用（ticket 32）
export const PAST_DAY = { mode: 'past', date: ['15日', '星期日'], today: 'Default', now: null, items: PAST_ITEMS, version: '正式计划 · 第 2 版', actions: [btn('Ghost', '版本历史'), btn('Secondary', '开始复盘')], selected: 5, detail: { ...BLANK, reason: '订单服务里程碑临近，优先安排测试。' } }

// 固定占用悬停（2026-11-17 审查优化批次 3 用户决定）：悬停作息「工作」固定占用块，块以 ring 色描边，悬停说明解释斜线纹理语义。
// 说明落在与悬停同步相同的合法区（时间轴右缘外 4px、块上缘之上 4px），不压时间轴与选中行（第 3 项）；构建末尾按活动悬停类别实测
export const FIXED_TIP_BOARD = 'day-plan / 变体 / 固定占用悬停'
const FIXED_TIP = {
  hoverActivity: '16:00 工作',
  tooltip: { x: 32 + 128 + 4, y: WORKSPACE_TOP + TL.y(16) - TOOLTIP_H - 4, title: '16:00–17:00 工作', meta: '固定占用 · 来自作息，计划项不可占用' },
}

const VARIANT_LIST = [
  ['补充A 今天没有正式计划', NO_PLAN],
  [
    '补充B 未来日期有待审核草稿',
    { ...FUTURE, selected: null, items: [], summary: summaryText('无正式计划'), actions: [btn('Link', '编辑当日作息例外')], planList: draftEntry(), aside: null },
  ],
  [
    '未来日期 正式计划只允许备注',
    { ...FUTURE, items: FUTURE_ITEMS, version: '正式计划 · 第 1 版', actions: [btn('Link', '编辑当日作息例外'), btn('Ghost', '版本历史')], detail: { ...BLANK, note: '先做两道锁相关的题', reason: '11月16日 估计进度 40%，执行位置「讲到 MVCC」，处置意愿为继续。', deleteNote: '已有执行事实（备注），不能删除' } },
  ],
  ['过去业务日 计划层冻结', PAST_DAY],
  ['未结束计时提醒', { now: 9 + 20 / 60, items: MORNING_ITEMS, selected: 1, banner: runningTimerNotice(), unplanned: [], detail: { ...BLANK, reason: '第 2 轮于 11月16日 到期。' } }],
  ['作息未配置', { ...NO_PLAN, schedule: null, actions: [btn('Secondary', '开始复盘')], banner: row('Schedule notice', { gap: 8, items: 'start' }, alert('Warning', '作息未配置：时间轴不显示作息色带，Plan Tomorrow 不会生成具体排程。配置作息周模板后才能发布计划。'), btn('Secondary', '前往作息配置')) }],
  ['不可排程警告', { items: ITEMS.map((it) => (it.id === 7 ? { ...it, conflict: '排程冲突：不可排程（关联任务已取消）' } : it)) }],
  ['服务不可用', { connection: 'Unavailable', offline: true, banner: alert('Danger', '无法连接本地服务。以下数据可能已过期，提交已暂停；连接恢复后会重新读取。') }],
  ['服务异常', { connection: 'Error', offline: true, banner: alert('Warning', '本地服务返回异常。以下数据可能已过期，提交已暂停；恢复后会重新读取。') }],
  ['加载中', { summary: row('Summary', { gap: 12 }, sk(320)), timelineNode: loadingTimeline(), planList: loadingList(), afterList: loadingUnplanned(), unplanned: null, aside: loadingAside() }],
  ['停止并开始', { overlay: { kind: 'dialog', content: stopAndStart() } }],
  ['标为已完成 任务完成确认', { overlay: { kind: 'dialog', content: completeItem() } }],
  ['计时中改为已完成', { overlay: { kind: 'dialog', content: stopBeforeStatus() } }],
  ['删除计划项确认', { selected: 7, detail: { ...BLANK, reason: '延续本周算法计划，安排在晚间学习时段。' }, overlay: { kind: 'dialog', content: deleteItem() } }],
  ['补录时段 重叠被拒绝', { overlay: { kind: 'dialog', content: backfill() } }],
  ['修改计划时段', { overlay: { kind: 'dialog', content: editTime() } }],
  ['新增计划项', { overlay: { kind: 'dialog', content: addItem() } }],
  ['记录计划外活动', { overlay: { kind: 'dialog', content: addUnplanned() } }],
  ['复习计划项 范围与按轮确认', { items: REVIEW_ITEMS(null), selected: 1, detail: REVIEW_DETAIL(false) }],
  ['复习计划项 本轮已确认达标', { items: REVIEW_ITEMS('第 2 轮已达标'), selected: 1, detail: REVIEW_DETAIL(true) }],
  ['生活计划项', { items: LIFE_ITEMS, selected: 9, detail: { ...BLANK, life: true, reason: '「用餐」标签已开启纳入计划与记录，按作息安排。', slot: { top: note('生活计划项可选记录：「未开始」不视为未完成，复盘不强制处置。', 'muted-foreground', 'xs') } } }],
  [
    '同字段冲突 处置意愿',
    { detail: { save: 'Conflict', savePending: '处置意愿待解决', slot: { dispositionField: fieldRow('处置意愿', input('Select', '暂停', 'Error', { w: 160 })), disposition: conflictBox() } } },
  ],
  ['保存失败', { detail: { save: 'Failed', position: '讲到 MVCC 与间隙锁', slot: { position: retryRow('Danger', '保存失败：服务返回错误，执行位置没有保存，你的输入已保留。') } } }],
  ['结果待核实', { detail: { save: 'Unverified', note: '明天先做两道锁相关的题，再看间隙锁', slot: { note: retryRow('Warning', '结果待核实：请求可能已保存，但没有收到结果。重新读取后会核对。') } } }],
  ['快捷反馈互斥提示', { detail: { chipHover: '时间太长', slot: { chips: exclusiveNotice() } } }],
  ['固定占用悬停', FIXED_TIP],
]

// 状态落在详情栏下半部的变体用全高画板（整页自然滚动），否则关键内容在 900 高首屏之下被截去
const FULL = new Set(['复习计划项 范围与按轮确认', '复习计划项 本轮已确认达标', '同字段冲突 处置意愿', '保存失败', '结果待核实', '快捷反馈互斥提示'])

export const DAY_PLAN_VARIANTS = VARIANT_LIST.map(([name, st], i) => {
  const full = `day-plan / 变体 / ${name}`
  // 已确认的悬停同步变体在 (0, 1100)；新变体从下一格开始，每行 4 张，行距按全高画板留足 1500
  const k = i + 1
  return { name: full, width: W, x: (k % 4) * (W + 160), y: 1100 + Math.floor(k / 4) * 1500, jsx: () => dayPlan({ width: W, height: FULL.has(name) ? undefined : H, name: full, st }) }
})
