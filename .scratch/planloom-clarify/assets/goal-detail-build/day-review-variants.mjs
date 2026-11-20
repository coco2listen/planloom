// day-review 状态变体与 day-plan 的计划外活动增补变体（day-review 状态变体 ticket 42，1440 宽）。版面、组件与颜色分工沿用 ticket 31 Answer；
// 确认弹窗用 Dialog/Confirm，表单弹窗用 dialog()（ticket 17 的组件边界与未保存内容保护规则）；计划外活动详情为 day-plan.mjs 的 unplannedDetail()，两页共用。
// 依据：04 Q6/Q7/Q9/Q10/Q11/Q12/Q13/Q14/Q16/Q17/Q22–Q24；06 Q12/Q21/Q24/Q27/Q28；03 Q10；02 Q3；07 Q8。
// 示例数据沿用 ticket 31 的 11月16日 22:30 场景；新增的示例数据（不是需求事实）在 ticket 42 Comments 中注明。
import { Frame, T, Icon, col, rad, Inst } from './lib.mjs'
import { card, row, spacer, btn, badge, alert, dialog } from './page.mjs'
import { confirmDialog, fact, formField, groups } from './variants.mjs'
import { unplannedDetail, ITEMS, TL, WORKSPACE_TOP, TOOLTIP_H } from './day-plan.mjs'
import { dayReview, ITEMS_REVIEW, UNPLANNED, OVERVIEW, ATTENTION, attention, overview } from './day-review.mjs'
import { dayPlan } from './day-plan.mjs'
import {
  note, input, sk, listCard, BLANK, NO_PLAN, UNPLANNED_A, conflictBox, fieldRow, retryRow,
  loadingTimeline, loadingList, loadingUnplanned, loadingAside, formFooter, pair, completionPreview, feedbackExtra, deleteResultDialog, noteMenu,
} from './day-plan-variants.mjs'

const W = 1440
const H = 900
const item = (id, patch = {}) => ({ ...ITEMS.find((it) => it.id === id), ...patch })
const statusText = (text) => T(text, { size: 'sm', color: 'muted-foreground', name: 'Review status note' })
const reviewed = (text) => T(text, { size: 'xs', color: 'success-foreground', name: 'Reviewed' })
const ACTIONS = (off) => [btn('Ghost', '返回日计划'), btn('Primary', '确认今日复盘', off ? 'Disabled' : 'Default')]

// ---------- 计划外活动（06 Q24）----------
// JVM：ticket 31 默认页面的第二条计划外活动，关联原任务并标记为复习第 1 轮（11月16日 到期）
const JVM = { ...UNPLANNED[1], task: 'JVM 内存模型', segments: [['17:20–17:50', '30 分钟']] }
const JVM_LOCK = {
  task: 'JVM 内存模型',
  scope: '运行时数据区（堆、栈、方法区）、对象分配与 TLAB、happens-before 规则',
  standard: '不看笔记画出运行时数据区，并讲清 volatile 的可见性与有序性保证',
}
const withJvm = (patch) => UNPLANNED.map((u) => (u.title === JVM.title ? { ...u, ...patch } : u))

// 复习范围与完成标准（计划外活动版）：展开原任务锁定的范围与完成标准（06 Q12.3）；state 为 pending / confirmed / rejected
function reviewBlock({ lock, round, date, state, confirmedAt, message, off }) {
  return Frame(
    { name: 'Review group', flex: 'col', gap: 8, w: 'fill', h: 'hug' },
    T('复习范围与完成标准', { size: 'sm', weight: 600, color: 'muted-foreground', name: 'Group title' }),
    Frame(
      { name: 'Locked', flex: 'col', gap: 8, w: 'fill', h: 'hug', px: 12, py: 10, bg: col('muted'), rounded: rad('md') },
      Frame({ name: 'Scope', flex: 'col', gap: 2, w: 'fill', h: 'hug' }, T(`锁定范围（原任务「${lock.task}」）`, { size: 'xs', color: 'muted-foreground', name: 'Caption' }), T(lock.scope, { size: 'sm', w: 'fill', name: 'Value' })),
      Frame({ name: 'Standard', flex: 'col', gap: 2, w: 'fill', h: 'hug' }, T('完成标准', { size: 'xs', color: 'muted-foreground', name: 'Caption' }), T(lock.standard, { size: 'sm', w: 'fill', name: 'Value' })),
    ),
    T(round, { size: 'sm', color: 'foreground-soft', w: 'fill', name: 'Round' }),
    state === 'confirmed'
      ? [
          row('Confirmed', { gap: 8 }, Icon('circle-check', 16, 'success-foreground'), T(confirmedAt, { size: 'sm', color: 'success-foreground', name: 'Text' }), spacer(), btn('Link', '撤销达标', off ? 'Disabled' : 'Default')),
          note('只能撤销该复习序列最近一次达标；之后的轮次已达标时，不能撤销这一轮。', 'muted-foreground', 'xs'),
        ]
      : row('Confirm', { gap: 8 }, note(`复习完成日期取本活动所属的业务日期（${date}）；确认不改变活动的执行记录。`, 'muted-foreground', 'xs'), btn('Secondary', '确认复习达标', off ? 'Disabled' : 'Default')),
    state === 'rejected' ? alert('Danger', message) : null,
  )
}
const jvmPending = (off) => reviewBlock({ lock: JVM_LOCK, round: '第 1 轮 · 11月16日 到期', date: '11月16日', state: 'pending', off })
const JVM_FACTS = { position: '讲到 happens-before', disposition: '继续' }

// ---------- ticket 54 批次 4 ----------
// G1：计划外活动详情的「确认任务完成」（completeTask，预览 previewTaskCompletion）。示例：「排查本地 MySQL 连接问题」关联待办任务「实现订单接口」，
// 该任务有 1 个待办子任务、没有「需要复习」标记（示例数据）；复习活动关联的原任务已完成，不提供该入口
const MYSQL_U = { ...UNPLANNED[0], task: '实现订单接口', segments: [['12:40–13:10', '30 分钟']] }
const completeFromActivity = () =>
  confirmDialog({
    title: '确认完成「实现订单接口」？',
    desc: '请确认已满足任务完成标准',
    note: '确认后可以撤销',
    body: [fact('完成标准', '订单查询与下单接口联调通过，主要分支有单元测试'), completionPreview({ subtasks: ['编写订单服务单元测试'], review: null })],
    actions: [btn('Secondary', '取消'), btn('Primary', '确认完成')],
  })
// G34：复盘时同样可填写、修改与清除快捷反馈的附加信息
const FEEDBACK_ITEMS = ITEMS_REVIEW.map((it) => (it.id === 3 ? { ...it, tags: ['时间不够', '暂时不想做'] } : it))

// ---------- ticket 54 批次 5：执行记录的修改、作废、恢复与永久删除（入口与 day-plan 相同）----------
// G2：修改执行时段与运行中计时重叠（执行时段冲突反馈规范第 4 条）：把 JVM 活动的时段延长到 19:20，与 19:05 起运行的计时重叠
const editSegmentBlockedByTimer = () =>
  dialog(
    '修改执行时段',
    [
      note('回看 JVM 内存模型笔记 · 计划外活动 · 11月16日', 'muted-foreground'),
      pair(formField('开始', input('Input', '11月16日 17:20', 'Error')), formField('结束', input('Input', '11月16日 19:20', 'Error'))),
      row('Result/Running timer', { gap: 8, items: 'start' }, alert('Danger', '未保存：「算法练习：二叉树遍历」的计时从 11月16日 19:05 起仍在运行，与修改后的时段重叠。'), btn('Secondary', '修正结束时刻')),
      note('修正结束时刻或停止计时后，再次保存时会重新校验；停止计时不会让重叠自动消除。', 'muted-foreground', 'xs'),
    ],
    formFooter('保存'),
  )

// G5：已作废的「排查本地 MySQL 连接问题」。12:40–13:10 随活动作废（voidSource ACTIVITY），13:20–13:25 在活动作废前已单独作废（SELF）；
// 恢复只恢复随活动作废的时段，逐段重新检查重叠，任一冲突则整体失败并列出全部冲突（restoreUnplannedActivity）。示例数据：两段冲突时段与残留备注
const MYSQL_VOIDED = { ...MYSQL_U, voided: true, segs: [], segments: [['12:40–13:10', '30 分钟', 'activity'], ['13:20–13:25', '5 分钟', 'voided']] }
const VOIDED_OVERVIEW = { ...OVERVIEW, stats: [OVERVIEW.stats[0], OVERVIEW.stats[1], ['计划外实际投入', '30 分钟', '1 条计划外活动'], ['总实际投入', '5 小时 10 分', '计划内与计划外之和']] }
const MYSQL_NOTE = '连接池最大连接数改为 20 后恢复'
const voidedMysql = (content) => ({
  selected: null,
  selectedUnplanned: MYSQL_U.title,
  unplanned: [MYSQL_VOIDED, UNPLANNED[1]],
  beforeList: [attention(ATTENTION), overview(VOIDED_OVERVIEW)],
  aside: unplannedDetail(MYSQL_VOIDED, { position: '定位到连接池超时配置', note: MYSQL_NOTE }),
  ...(content ? { overlay: { kind: 'dialog', content } } : {}),
})
const restoreActivityRejected = () =>
  confirmDialog({
    title: '撤销作废计划外活动？',
    body: [
      fact('计划外活动', '排查本地 MySQL 连接问题 · 11月16日'),
      note('随活动作废的执行时段一并恢复，并逐段重新检查重叠；单独作废的 13:20–13:25 保持作废。', 'foreground-soft'),
      alert('Danger', '未恢复：执行时段 12:40–13:10 与以下时段重叠，活动仍为已作废。首尾相接不算重叠。'),
      groups([['冲突的执行时段', ['计划项「实现订单接口」 12:30–12:45', '计划外活动「查看连接池监控」 13:00–13:20']]], { counts: false }),
      note('修改或作废这些时段后，再撤销作废。', 'muted-foreground', 'xs'),
    ],
    actions: [btn('Secondary', '取消'), btn('Primary', '撤销作废')],
  })
// 永久删除预览（previewUnplannedActivityDeletion）：可删除时列出删除范围（segmentCount、dispositionCount、revokedReviewPassCount 为 0 时不列）
// 与 residualTextMatches；有阻断项（blockedReasons：NOT_VOIDED、CARRIES_REVIEW_PASS、TIMER_RUNNING）时只告知原因。PREVIEW_OUTDATED 同 goal-detail：弹窗内换成新预览再确认
const deleteActivityPreview = () =>
  confirmDialog({
    title: '永久删除计划外活动「排查本地 MySQL 连接问题」？',
    desc: '该活动已作废，没有有效的复习达标，可以永久删除。',
    note: '永久删除不能撤销；只保留不含被删内容的操作记录。',
    body: [
      groups([['将删除', ['计划外活动「排查本地 MySQL 连接问题」及其备注', '执行时段 2 段（均已作废）', '处置意愿记录 1 条']]], { counts: false }),
      Frame(
        { name: 'Residue', flex: 'col', gap: 6, w: 'fill', h: 'hug' },
        T('以下文字提到了该名称，删除后不会自动修改', { size: 'sm', weight: 500 }),
        groups([['计划项 · 备注', ['实现订单接口：「……排查本地 MySQL 连接问题后再联调下单接口。」']]], { counts: false }),
        T('按名称匹配，可能遗漏简称、旧名称或间接提及；没有匹配不代表没有残留。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Residue note' }),
      ),
    ],
    actions: [btn('Secondary', '取消', 'Focus'), btn('DangerSolid', '永久删除')],
  })
const deleteActivityBlocked = () =>
  confirmDialog({
    title: '不能永久删除计划外活动「排查本地 MySQL 连接问题」',
    desc: '预览时该活动已不是作废状态，可能已在其他窗口恢复。',
    note: '关闭后重新读取该活动',
    size: 'Compact',
    body: [groups([['原因', ['未作废：只能永久删除已作废的计划外活动']]], { counts: false })],
    actions: [btn('Primary', '知道了', 'Focus')],
  })
// G3：计划外活动备注的「⋯」与永久删除（deleteUnplannedActivityNote，字段级删除）；G4：已作废快捷反馈的永久删除（deleteQuickFeedback）
const MYSQL_NOTE_DETAIL = (noteMore) => ({ selected: null, selectedUnplanned: MYSQL_U.title, aside: unplannedDetail(MYSQL_U, { position: '定位到连接池超时配置', note: MYSQL_NOTE, noteMore }) })
const deleteActivityNote = () =>
  confirmDialog({
    title: '永久删除备注？',
    size: 'Compact',
    note: '永久删除不能撤销',
    body: [fact('备注', MYSQL_NOTE), note('只删除这条备注及其修改记录，活动的其他记录不变；只保留不含被删内容的操作记录。', 'foreground-soft')],
    actions: [btn('Secondary', '取消'), btn('DangerSolid', '永久删除')],
  })
const deleteFeedback = () =>
  confirmDialog({
    title: '永久删除快捷反馈「暂时不想做」？',
    size: 'Compact',
    note: '永久删除不能撤销',
    body: [fact('附加信息', '重新考虑日期 11月20日'), note('删除这条已作废的反馈及其附加信息，只保留不含被删内容的操作记录。', 'foreground-soft')],
    actions: [btn('Secondary', '取消'), btn('DangerSolid', '永久删除')],
  })

// ---------- 复盘已确认、确认后有更新（04 Q10、Q26.1）----------
// 首次确认 11月16日 22:25；确认后 22:40 把第 7 项的未结束计时修正为 19:05–20:35（执行状态仍为进行中，不随停止计时改变）
const confirmedDate = (...extra) => ['16日', '星期一', badge('Success', '复盘 · 已确认', 'Soft', 'Md'), ...extra]
const UPDATED_ITEMS = ITEMS_REVIEW.map((it) => (it.id === 7 ? { ...it, actual: '1 小时 30 分', spent: 90, segs: [[19 + 5 / 60, 20 + 35 / 60]], running: null, runFrom: null } : it))
const UPDATED_OVERVIEW = {
  ...OVERVIEW,
  stats: [
    ['计划预计时长', '6 小时 50 分', '当前正式计划第 3 版'],
    ['计划内实际投入', '6 小时 10 分', '6 项计划项有记录'],
    ['计划外实际投入', '1 小时', '2 条计划外活动'],
    ['总实际投入', '7 小时 10 分', '计划内与计划外之和'],
  ],
  note: '计划预计时长以业务日结束时最后有效的正式版本为准。',
}
const UPDATED_ATTENTION = { timers: [], inProgress: [...ATTENTION.inProgress, ['算法练习：二叉树遍历', '19:05–20:35']] }

// ---------- 过去业务日（04 Q6、Q11.1、Q12；03 Q10；06 Q28）----------
// 11-15 周日，11-16 22:30 查看。正式计划第 2 版为最后有效版本；第 3 项沿用 04 Q22.8 的 11-15 示例（时间不够、40%、讲到 MVCC）；
// 第 6 项沿用 04 Q14.6：23:50 开始的计时已在 11-16 修正为 00:40 结束，执行状态仍为进行中
const PAST_ITEMS = [
  item(1, { review: '复习 · 第 1 轮', planned: 50, spent: 50, segs: [[8.5, 9 + 20 / 60]] }),
  item(2, { actual: '1 小时 30 分', planned: 90, spent: 90, segs: [[9.5, 11]] }),
  item(3, { planned: 50, spent: 45, segs: [[11 + 10 / 60, 11 + 55 / 60]] }),
  item(4, { status: 'Done', actual: '40 分钟', planned: 40, spent: 40, segs: [[13.5, 14 + 10 / 60]], running: null, overtime: false }),
  item(5, { planned: 50, spent: 0, segs: [], due: false }),
  item(6, { status: 'InProgress', actual: '50 分钟', planned: 40, spent: 50, segs: [[23 + 50 / 60, 24 + 40 / 60]], conflict: null }),
  item(7, { status: 'Undone', actual: '1 小时', planned: 90, spent: 60, segs: [[19, 20]] }),
]
const REDIS = { time: '21:00–21:30', dur: '30 分钟', cat: '复习', title: '回看 Redis 持久化笔记', review: '复习 · 第 1 轮', meta: '关联任务：Redis 持久化', task: 'Redis 持久化', actual: '30 分钟', segs: [[21, 21.5]], segments: [['21:00–21:30', '30 分钟']], action: btn('Link', '确认复习达标') }
const REDIS_LOCK = { task: 'Redis 持久化', scope: 'RDB 快照、AOF 日志与重写、混合持久化', standard: '讲清 RDB 与 AOF 的触发方式与取舍，并能按场景选择持久化配置' }
const PAST_OVERVIEW = {
  caption: '业务日已于 11月16日 04:00 结束',
  stats: [
    ['计划预计时长', '6 小时 50 分', '最后有效正式版本第 2 版'],
    ['计划内实际投入', '5 小时 35 分', '6 项计划项有记录'],
    ['计划外实际投入', '30 分钟', '1 条计划外活动'],
    ['总实际投入', '6 小时 5 分', '计划内与计划外之和'],
  ],
  note: '计划预计时长按业务日结束时最后有效的正式版本计算，补录与修正执行记录不改变它；实际投入按最新有效记录计算。',
}
const PAST = {
  date: ['15日', '星期日', badge('Neutral', '复盘 · 未确认', 'Soft', 'Md')],
  today: 'Default',
  now: null,
  version: '正式计划 · 第 2 版',
  items: PAST_ITEMS,
  unplanned: [REDIS],
  actions: [btn('Ghost', '返回日计划'), btn('Primary', '确认该日复盘')],
  planNote: '业务日已结束，计划已冻结',
  beforeList: [attention({ timers: [], inProgress: [['整理面试笔记', '23:50–次日 00:40']] }), overview(PAST_OVERVIEW)],
}
// 复习补确认被拒绝（06 Q24.5、Q28.3–Q28.5）：选中 11-15 的复习计划外活动，确认后服务端拒绝，原因显示在复习区内
const rejected = (review, round, message) => ({
  ...PAST,
  unplanned: [{ ...REDIS, review }],
  selected: null,
  selectedUnplanned: REDIS.title,
  aside: unplannedDetail({ ...REDIS, review }, { position: '讲到 AOF 重写', disposition: '继续', slot: { review: reviewBlock({ lock: REDIS_LOCK, round, date: '11月15日', state: 'rejected', message }) } }),
})

// ---------- 没有正式计划的日期（04 Q11.2、Q13）----------
// 沿用 day-plan 补充 A 的 11-16：只有一条计划外活动。计划相关口径没有数据，显示「—」而不是 0（没有记录不等于零，04 Q1.3）
const NO_PLAN_UNPLANNED = [{ ...UNPLANNED_A[0], segs: [[10, 11 + 20 / 60]] }]
const NO_PLAN_OVERVIEW = {
  ...OVERVIEW,
  stats: [
    ['计划预计时长', '—', '该日没有正式计划'],
    ['计划内实际投入', '—', '该日没有正式计划'],
    ['计划外实际投入', '1 小时 20 分', '1 条计划外活动'],
    ['总实际投入', '1 小时 20 分', '只有计划外投入'],
  ],
  note: '该日没有正式计划，只针对计划外活动复盘；计划外活动不参与预计与实际对比。',
}
const noPlanList = () =>
  listCard(
    Frame(
      { name: 'Empty state', flex: 'col', items: 'center', gap: 6, w: 'fill', h: 'hug', py: 28 },
      Icon('calendar', 24, 'muted-foreground'),
      T('该日没有正式计划', { size: 'md', weight: 600, name: 'Title' }),
      T('可以只针对下方的计划外活动复盘。', { size: 'sm', color: 'muted-foreground', name: 'Text' }),
    ),
  )

// ---------- 弹窗 ----------
// 确认复盘（04 Q10、Q11.3）：一次性、不可撤销、只记录确认时间；有待核对事项时提示但不阻止
const confirmReview = () =>
  confirmDialog({
    title: '确认今日复盘？',
    desc: '确认只记录这一次的确认时间，不修改任何执行记录。',
    note: '确认后不可撤销',
    body: [
      fact('复盘日期', '11月16日 星期一 · 业务日至次日 04:00 结束'),
      fact('当前记录', '计划内 4 小时 40 分 · 计划外 1 小时 · 总投入 5 小时 40 分'),
      alert('Warning', '还有 2 项待核对：1 个计时仍在运行，1 个计划项仍为进行中。可以先确认，之后再处理。'),
      note('确认只代表当前的记录情况，不表示业务日已结束。确认后仍可补录与修正，页面会显示「复盘确认后有更新」。', 'foreground-soft'),
    ],
    actions: [btn('Secondary', '取消'), btn('Primary', '确认复盘')],
  })

// 修正结束时刻（04 Q14.3）：为未结束计时填写真实结束时刻，系统不推测。运行中计时从开始时刻起占用时间，期间不会有其他有效时段，
// 所以只改结束时刻不会发生时段重叠（schema 重叠触发器）；这里画能真实出现的校验：结束时刻须晚于开始时刻
const fixEnd = () =>
  dialog(
    '修正结束时刻',
    [
      note('算法练习：二叉树遍历 · 11月16日', 'muted-foreground'),
      pair(formField('开始', input('Input', '11月16日 19:05', 'Disabled')), formField('结束', input('Input', '11月16日 18:50', 'Error'))),
      alert('Danger', '未保存：结束时刻须晚于开始时刻 11月16日 19:05。'),
      note('填写实际停止的时刻，系统不推测结束时刻。保存后计时停止，执行状态不变。', 'foreground-soft'),
    ],
    formFooter('保存'),
  )

// 记录计划外活动与运行中计时重叠被拒绝（04 Q14、Q16.3；ticket 42 用户决定 1）：运行中计时自开始时刻起占用，之后的时段都会与它重叠。
// 按执行时段冲突反馈规范（docs/design/frontend/execution-segment-conflict.md）：点名运行中的计时与开始时刻，提供「修正结束时刻」；
// 保留全部输入；处理计时后重新提交时重新校验，不自动保存。样式沿用 day-plan「补录时段 重叠被拒绝」
const recordBlockedByTimer = () =>
  dialog(
    '记录计划外活动',
    [
      formField('名称', input('Input', '回看 Spring 事务笔记')),
      pair(formField('活动标签', input('Select', '学习')), formField('关联任务（选填）', input('Select', '未关联'))),
      // 与 day-plan 增补的记录表单一致；未关联任务时「标记为复习」不可用（06 Q24.1）
      row('Review mark', { gap: 8 }, Inst('Switch', { Checked: 'False', State: 'Disabled', Label: '标记为复习' }), note('须先关联原任务', 'muted-foreground', 'xs')),
      pair(formField('开始', input('Input', '11月16日 20:40', 'Error')), formField('结束', input('Input', '11月16日 21:10', 'Error'))),
      row('Result/Running timer', { gap: 8, items: 'start' }, alert('Danger', '未保存：「算法练习：二叉树遍历」的计时从 11月16日 19:05 起仍在运行，与本次记录的时段重叠。'), btn('Secondary', '修正结束时刻')),
      note('修正结束时刻或停止计时后，再次保存时会重新校验本次时段；停止计时不会让重叠自动消除。', 'muted-foreground', 'xs'),
      formField('备注（选填）', input('Textarea', '未填写', 'Default', { h: 56 })),
      note('记录计划外活动不改变正式计划。', 'muted-foreground', 'xs'),
    ],
    formFooter('保存'),
  )

// day-plan 增补：记录计划外活动时标记为复习（06 Q24.1）。须先关联原任务，再选择复习序列与轮次；不按任务名称或活动标签推断
const addReviewActivity = () =>
  dialog(
    '记录计划外活动',
    [
      formField('名称', input('Input', '回看 JVM 内存模型笔记')),
      pair(formField('活动标签', input('Select', '复习')), formField('关联任务（选填）', input('Select', 'JVM 内存模型'))),
      Frame(
        { name: 'Review mark', flex: 'col', gap: 8, w: 'fill', h: 'hug', p: 12, rounded: rad('md'), stroke: col('border') },
        Inst('Switch', { Checked: 'True', State: 'Default', Label: '标记为复习' }),
        formField('复习序列与轮次', input('Select', '「JVM 内存模型」复习 · 第 1 轮（11月16日 到期）')),
        note('须先关联原任务，再选择复习序列与轮次；不按任务名称或活动标签推断。记录后在活动详情中确认复习达标。', 'muted-foreground', 'xs'),
      ),
      pair(formField('开始', input('Input', '11月16日 12:00')), formField('结束', input('Input', '11月16日 12:30'))),
      formField('备注（选填）', input('Textarea', '未填写', 'Default', { h: 56 })),
      note('记录计划外活动不改变正式计划。', 'muted-foreground', 'xs'),
    ],
    formFooter('保存'),
  )

// ---------- 连接与加载 ----------
const OFFLINE_UNPLANNED = UNPLANNED.map((u) => (u.action ? { ...u, action: btn('Link', '确认复习达标', 'Disabled') } : u))
const offline = (connection, banner) => ({ connection, offline: true, banner, actions: ACTIONS(true), unplanned: OFFLINE_UNPLANNED, beforeList: [attention({ ...ATTENTION, off: true }), overview(OVERVIEW)] })
const loadingOverview = () => card('Review overview', { gap: 10, stroke: col('page-day-border') }, row('Header', { gap: 8, pl: 4 }, T('复盘概况', { size: 'lg', weight: 600 })), sk('fill', 'Block', 72), sk(360))

// ---------- 画板 ----------
// 实际轨悬停计划外活动（2026-11-17 审查优化批次 3 用户决定）：悬停实际轨的空心细边框块，块加 ring 描边，悬停说明解释「计划外活动」语义。
// 说明放在块下缘之下 4px（上方会压选中行），横向同悬停同步合法区；不压时间轴与选中行，构建末尾按活动悬停类别实测
export const REVIEW_TIP_BOARD = 'day-review / 变体 / 实际轨悬停 计划外'
const REVIEW_TIP = {
  hoverUnplanned: UNPLANNED[0].title,
  tooltip: { x: 32 + 128 + 4, y: WORKSPACE_TOP + TL.y(13 + 10 / 60) + 4, title: `${UNPLANNED[0].time} ${UNPLANNED[0].title}`, meta: '计划外活动 · 不改变正式计划' },
}

const VARIANT_LIST = [
  // 确认时间放在页面操作区，日期行只放状态徽标，避免把日期切换挤开
  ['复盘已确认', { date: confirmedDate(), actions: [statusText('首次确认于 11月16日 22:25'), btn('Ghost', '返回日计划')] }],
  [
    '确认后有更新',
    {
      now: 22.75,
      date: confirmedDate(badge('Neutral', '复盘确认后有更新', 'Soft', 'Md')),
      actions: [statusText('首次确认于 11月16日 22:25 · 最近更新 11月16日 22:40'), btn('Ghost', '返回日计划')],
      items: UPDATED_ITEMS,
      beforeList: [attention(UPDATED_ATTENTION), overview(UPDATED_OVERVIEW)],
    },
  ],
  ['过去业务日', PAST],
  [
    '没有正式计划',
    { selected: null, items: [], summary: row('Summary', { gap: 12 }, T('无正式计划', { size: 'sm', color: 'foreground-soft', name: 'Plan version' })), planList: noPlanList(), unplanned: NO_PLAN_UNPLANNED, beforeList: [overview(NO_PLAN_OVERVIEW)], aside: null },
  ],
  ['确认复盘弹窗', { overlay: { kind: 'dialog', content: confirmReview() } }],
  ['修正结束时刻', { overlay: { kind: 'dialog', content: fixEnd() } }],
  ['记录计划外活动 与运行中计时重叠被拒绝', { overlay: { kind: 'dialog', content: recordBlockedByTimer() } }],
  ['计划外活动详情 复习待确认', { selected: null, selectedUnplanned: JVM.title, aside: unplannedDetail(JVM, { ...JVM_FACTS, slot: { review: jvmPending() } }) }],
  [
    '计划外活动 复习已达标',
    {
      selected: null,
      selectedUnplanned: JVM.title,
      unplanned: withJvm({ action: reviewed('第 1 轮已达标') }),
      aside: unplannedDetail(JVM, {
        ...JVM_FACTS,
        voidNote: '承载有效复习达标，须先撤销达标才能作废',
        slot: { review: reviewBlock({ lock: JVM_LOCK, round: '第 1 轮 · 11月16日 到期', state: 'confirmed', confirmedAt: '第 1 轮已于 11月16日 22:28 确认达标' }) },
      }),
    },
  ],
  ['复习补确认被拒绝 早于到期日', rejected('复习 · 第 1 轮', '第 1 轮 · 11月17日 到期', '未确认：第 1 轮的到期日为 11月17日，11月15日 的复习早于到期日，不能确认达标。')],
  ['复习补确认被拒绝 颠倒轮次顺序', rejected('复习 · 第 2 轮', '第 2 轮 · 11月19日 到期', '未确认：第 1 轮的复习完成日期为 11月16日，晚于本活动所属的 11月15日；各轮复习完成日期不能颠倒。')],
  ['复习补确认被拒绝 已达标', rejected('复习 · 第 1 轮', '第 1 轮 · 11月15日 到期', '未确认：第 1 轮已于 11月16日 09:40 由其他记录确认达标，同一轮不能重复确认。')],
  [
    '同字段冲突 处置意愿',
    { detail: { save: 'Conflict', savePending: '处置意愿待解决', slot: { dispositionField: fieldRow('处置意愿', input('Select', '暂停', 'Error', { w: 160 })), disposition: conflictBox() } } },
  ],
  ['服务不可用', offline('Unavailable', alert('Danger', '无法连接本地服务。以下数据可能已过期，提交已暂停；连接恢复后会重新读取。'))],
  ['服务异常', offline('Error', alert('Warning', '本地服务返回异常。以下数据可能已过期，提交已暂停；恢复后会重新读取。'))],
  ['保存失败', { detail: { save: 'Failed', position: '讲到 MVCC 与间隙锁', slot: { position: retryRow('Danger', '保存失败：服务返回错误，执行位置没有保存，你的输入已保留。') } } }],
  ['结果待核实', { detail: { save: 'Unverified', note: '明天先做两道锁相关的题，再看间隙锁', slot: { note: retryRow('Warning', '结果待核实：请求可能已保存，但没有收到结果。重新读取后会核对。') } } }],
  [
    '加载中',
    {
      date: ['16日', '星期一', sk(96)],
      summary: row('Summary', { gap: 12 }, sk(320)),
      actions: ACTIONS(true),
      timelineNode: loadingTimeline(),
      beforeList: [sk('fill', 'Block', 64), loadingOverview()],
      planList: loadingList(),
      unplanned: null,
      afterList: loadingUnplanned(),
      aside: loadingAside(),
    },
  ],
  ['实际轨悬停 计划外', REVIEW_TIP],
  // ticket 54 批次 4
  ['确认任务完成 计划外活动', { selected: null, selectedUnplanned: MYSQL_U.title, aside: unplannedDetail(MYSQL_U, { position: '定位到连接池超时配置' }), overlay: { kind: 'dialog', content: completeFromActivity() } }],
  ['快捷反馈 附加信息', { items: FEEDBACK_ITEMS, detail: { chips: ['时间不够', '暂时不想做'], slot: { chips: feedbackExtra(['暂时不想做']) } } }],
  // ticket 54 批次 5
  ['修改执行时段 与运行中计时重叠', { selected: null, selectedUnplanned: JVM.title, aside: unplannedDetail(JVM, { ...JVM_FACTS, slot: { review: jvmPending() } }), overlay: { kind: 'dialog', content: editSegmentBlockedByTimer() } }],
  ['计划外活动 已作废', voidedMysql()],
  ['撤销作废计划外活动 重叠被拒绝', voidedMysql(restoreActivityRejected())],
  ['永久删除计划外活动预览', voidedMysql(deleteActivityPreview())],
  ['永久删除计划外活动 被拒绝', voidedMysql(deleteActivityBlocked())],
  ['计划外活动 备注作废与删除入口', MYSQL_NOTE_DETAIL(noteMenu(false))],
  ['永久删除备注确认', { ...MYSQL_NOTE_DETAIL(true), overlay: { kind: 'dialog', content: deleteActivityNote() } }],
  ['永久删除快捷反馈确认', { detail: { chips: ['时间不够'], voidedChips: ['暂时不想做'] }, overlay: { kind: 'dialog', content: deleteFeedback() } }],
  ['永久删除结果 快照残留', { unplanned: [UNPLANNED[1]], beforeList: [attention(ATTENTION), overview(VOIDED_OVERVIEW)], overlay: { kind: 'dialog', content: deleteResultDialog('已永久删除计划外活动「排查本地 MySQL 连接问题」', true) } }],
  ['永久删除结果 快照状态未确认', { detail: { chips: ['时间不够'] }, overlay: { kind: 'dialog', content: deleteResultDialog('已永久删除快捷反馈「暂时不想做」', false) } }],
]

// 状态落在详情栏下半部或中栏下方的变体用全高画板（整页自然滚动）
const FULL = new Set(['计划外活动 已作废', '计划外活动 备注作废与删除入口', '快捷反馈 附加信息', '计划外活动详情 复习待确认', '计划外活动 复习已达标', '复习补确认被拒绝 早于到期日', '复习补确认被拒绝 颠倒轮次顺序', '复习补确认被拒绝 已达标', '同字段冲突 处置意愿', '保存失败', '结果待核实'])

// 默认画板在 y 0（全高画板约 1300 高）；变体从 y 1800 起每行 4 张，行距按全高画板留足 2200
export const DAY_REVIEW_VARIANTS = VARIANT_LIST.map(([name, st], i) => {
  const full = `day-review / 变体 / ${name}`
  return { name: full, width: W, x: (i % 4) * (W + 160), y: 1800 + Math.floor(i / 4) * 2200, jsx: () => dayReview({ width: W, height: FULL.has(name) ? undefined : H, name: full, st }) }
})

// ---------- day-plan 增补变体（ticket 31 用户决定 2、ticket 28 最后一条 Comment）----------
// 计划外活动可选中，右栏为共用的计划外活动详情；记录表单增加「标记为复习」与复习序列、轮次。已确认的 day-plan 画板不变
const SPRING = { ...UNPLANNED_A[0], task: null, segments: [['10:00–11:20', '1 小时 20 分']] }
const DAY_PLAN_LIST = [
  ['计划外活动详情 未关联任务', { ...NO_PLAN, selectedUnplanned: SPRING.title, aside: unplannedDetail(SPRING, { position: '读到事务传播行为' }) }],
  ['记录计划外活动 标记为复习', { overlay: { kind: 'dialog', content: addReviewActivity() } }],
]

// 位于 ticket 28 的 25 张变体之后（最后一行 y 10100，全高画板约 1400 高）
export const DAY_PLAN_REVIEW_VARIANTS = DAY_PLAN_LIST.map(([name, st], i) => {
  const full = `day-plan / 变体 / ${name}`
  return { name: full, width: W, x: (i % 4) * (W + 160), y: 11600, jsx: () => dayPlan({ width: W, height: name.startsWith('计划外活动详情') ? undefined : H, name: full, st }) }
})
