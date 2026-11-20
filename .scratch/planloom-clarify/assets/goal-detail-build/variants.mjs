// goal-detail 的补充 A、B 与状态变体（1440×900）以及局部状态汇总板。
// 文案依据：goal-detail 提示词补充 A/B 与状态覆盖清单；02 Q3/Q10–Q16；05 Q4/Q5/Q12/Q13/Q17/Q19/Q20；07 Q8；GLOSSARY。
// 示例数据沿用默认页面（「Java 后端」）；空目标与删除预览沿用 05 Q14/Q20 的空目标「测试」。
import { Frame, T, Icon, col, rad, Inst } from './lib.mjs'
import {
  goalDetail, pendingChange, card, row, spacer, divider, btn, badge, seg, alert, more, dialog,
  milestoneRow, cols1440, field, ATTRS, HISTORY, historyItems,
} from './page.mjs'

const W = 1440
const H = 900
const list = (title, items, extra) =>
  Frame(
    { name: `List/${title}`, flex: 'col', gap: 4, w: 'fill', h: 'hug' },
    T(title, { size: 'sm', weight: 600 }),
    items.map((it) => row(`Item/${it}`, { gap: 8, pl: 4 }, Frame({ name: 'Bullet', w: 4, h: 4, rounded: rad('full'), bg: col('muted-foreground') }), T(it, { size: 'base', color: 'foreground-soft', w: 'fill' }))),
    extra ? row('More', { pl: 16 }, T(extra, { size: 'sm', color: 'muted-foreground' })) : null,
  )
const note = (text, color = 'muted-foreground') => T(text, { size: 'sm', color, w: 'fill', name: 'Note' })
const box = (name, ...kids) => Frame({ name, flex: 'col', gap: 4, w: 'fill', h: 'hug', p: 12, bg: col('muted'), rounded: rad('md') }, ...kids)
const label = (text) => T(text, { size: 'sm', weight: 500, color: 'foreground-soft', name: 'Label' })
const input = (Kind, Value, State = 'Default', p = {}) => Inst('Field/Input', { Kind, State, Value, w: 'fill', ...p })
export const formField = (l, ...kids) => Frame({ name: `Field/${l}`, flex: 'col', gap: 6, w: 'fill', h: 'hug' }, label(l), ...kids)
const toast = (Text) => Inst('Toast', { Tone: 'Success', Text })

// ---------- 弹窗与浮层 ----------
// 居中确认弹窗（Dialog/Confirm）：Body 与 Actions 内容先渲染在 SlotFill 里，构建末尾移入实例插槽
export const confirmDialog = ({ title, desc, note, size = 'Default', body, actions }) =>
  Frame(
    { name: `Dialog/${title}`, flex: 'col', w: 'hug', h: 'hug' },
    Inst('Dialog/Confirm', { Size: size, Title: title, Description: desc ?? '', ShowDescription: Boolean(desc), FooterNote: note ?? '', ShowFooterNote: Boolean(note) }),
    Frame(
      { name: 'SlotFill', flex: 'col', w: 'hug', h: 'hug', visible: false },
      Frame({ name: 'Fill/Body', flex: 'col', gap: 16, w: size === 'Compact' ? 392 : 472, h: 'hug' }, body),
      Frame({ name: 'Fill/Actions', flex: 'row', items: 'center', gap: 8, w: 'hug', h: 'hug' }, actions),
    ),
  )
export const fact = (Label, Text) => Inst('Dialog/Fact', { State: 'Default', Label: Label ?? '', ShowLabel: Boolean(Label), Text, w: 'fill' })
export const groups = (rows, { counts = true } = {}) =>
  Frame(
    { name: 'Groups', flex: 'col', w: 'fill', h: 'hug' },
    rows.flatMap(([Label, items, toggle], i) => [
      i ? divider() : null,
      Inst('Dialog/Group', { Toggle: toggle ? (toggle.expanded ? 'Expanded' : 'Collapsed') : 'None', Label, Count: String(toggle ? toggle.total : items.length), ShowCount: counts, Items: items.join('\n'), ToggleLabel: toggle ? toggle.label : '', w: 'fill' }),
    ]),
  )
// 关联影响：说明与数量标签同一行，下方为辅助说明，再接分组清单（组内间距 8）
export const impact = (text, sub, chips, rows) =>
  Frame(
    { name: 'Impact', flex: 'col', gap: 6, w: 'fill', h: 'hug' },
    row('Intro', { gap: 8 }, T(text, { size: 'sm', weight: 500 }), spacer(), chips ? row('Counts', { gap: 6, w: 'hug' }, chips.map((c) => badge('Neutral', c))) : null),
    sub ? T(sub, { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Impact note' }) : null,
    groups(rows),
  )

// 补充 A：目标完成确认（05 Q19.1、Q4.2）；按 2026-11-15 已批准的修改改为紧凑分组式
// 剩余 4 个待办任务名称由用户于 2026-11-16 提供
const MORE_TASKS = ['补充订单服务异常场景测试', '梳理 Spring 事务传播与回滚机制', '复习 MySQL MVCC 底层原理', '完成一次 Java 后端模拟面试']
const completeBody = (extra, expanded) => [
  fact(null, '拿到至少一个 Java 后端岗位录用通知'),
  impact('仍有以下关联事项未结束', '确认后，不会自动改变这些对象的状态。', ['未达成里程碑 2', '进行中阶段 2', '待办任务 7'], [
    ['未达成里程碑', ['完成订单服务', '完成 50 道 MySQL 面试题']],
    ['进行中阶段', ['项目实践', '面试准备']],
    ['待办任务', ['编写订单服务单元测试', '整理面试笔记', '算法练习：二叉树遍历', ...(expanded ? MORE_TASKS : [])], { total: 7, label: '查看另外 4 个任务', expanded }],
  ]),
  extra,
]
const completeDialog = (state = 'Default') =>
  confirmDialog({
    title: '确认完成「Java 后端」？',
    desc: '请确认已满足目标完成标准',
    note: '确认后可以撤销',
    body: completeBody(state === 'Error' ? alert('Danger', '确认失败：服务返回错误，目标状态没有改变。可以重试。') : null, state === 'Expanded'),
    actions:
      state === 'Loading'
        ? [btn('Secondary', '取消', 'Disabled'), btn('Primary', '确认中…', 'Loading')]
        : [btn('Secondary', '取消', state === 'Default' || state === 'Expanded' ? 'Focus' : 'Default'), btn('Primary', '确认完成')],
  })

// Web 直接发起重大操作：预览影响 → 确认（02 Q11、05 Q4.4、Q19.5）
const cancelDialog = () =>
  confirmDialog({
    title: '取消目标「Java 后端」？',
    note: '取消后不可恢复',
    body: [
      fact('取消后', '阶段、里程碑和成果证明将变为只读'),
      impact('以下关联对象会受到影响', '不会自动改变阶段、里程碑和任务的状态；共享任务仍可经其他目标参与排程。', ['进行中阶段 2', '未达成里程碑 2', '待确认变更 1'], [
        ['进行中阶段', ['项目实践', '面试准备']],
        ['未达成里程碑', ['完成订单服务', '完成 50 道 MySQL 面试题']],
        ['待确认变更', ['里程碑「完成订单服务」预计时间：确认取消时将校验并转为已失效']],
      ]),
    ],
    actions: [btn('Secondary', '返回', 'Focus'), btn('DangerSolid', '确认取消')],
  })

// 永久删除被拒绝（05 Q14.4、Q14.11）：仅告知
const deleteRejectedDialog = () =>
  confirmDialog({
    title: '不能永久删除「Java 后端」',
    desc: '该目标有以下需要保留的业务历史。',
    note: '如果不再推进，可以先取消目标，再归档。',
    size: 'Compact',
    body: [groups([['执行投入', ['累计 46 小时 30 分']], ['成果证明', ['已记录']], ['阶段切换', ['11月3日']], ['待确认变更', ['1 条']]], { counts: false })],
    actions: [btn('Primary', '知道了', 'Focus')],
  })

// 永久删除预览（05 Q20.2）
const deletePreviewDialog = () =>
  confirmDialog({
    title: '永久删除目标「测试」？',
    desc: '该目标没有执行投入、成果证明或其他业务历史，可以永久删除。',
    note: '永久删除不能撤销；只保留不含被删内容的操作记录。',
    body: [groups([['将删除', ['目标「测试」', '阶段 0 个、里程碑 0 个、成果条件 0 条']], ['任务归属', ['没有关联任务，不会产生独立任务']]], { counts: false })],
    actions: [btn('Secondary', '取消', 'Focus'), btn('DangerSolid', '永久删除')],
  })

// 永久删除结果（ticket 19 收口，07 Q3.5–Q3.7）：旧快照无法清理、新快照也无法生成时，删除仍然有效，
// 但须警告残留并给出准确路径与手动处理方式；与 task-detail 的「永久删除结果 快照残留」同一文案结构
const deleteResidueDialog = () =>
  confirmDialog({
    title: '已永久删除「测试」',
    note: '关闭后回到目标列表',
    body: [
      alert('Warning', '旧快照可能仍包含被删除的内容：新快照生成失败（磁盘空间不足），旧快照也无法移除。'),
      row('Path', { gap: 8 }, fact('快照文件', '~/Planloom/snapshot/planloom-snapshot.html'), btn('Link', '复制路径')),
      note('请在设置的 HTML 快照中重新生成；仍然失败时，可以在访达中手动删除该文件。你自行复制或备份的快照不会被清理。'),
    ],
    actions: [btn('Secondary', '前往设置'), btn('Primary', '知道了', 'Focus')],
  })

// 侧边浮层（Popover/Panel）：内容先渲染在 SlotFill 里，构建末尾移入实例插槽；anchor 给出定位依据
export const sidePanel = ({ title, kind = 'View', state = 'Default', note, meta, body, actions, w }) =>
  Frame(
    { name: `Popover/${title}`, flex: 'col', w: 'hug', h: 'hug' },
    Inst('Popover/Panel', { Kind: kind, State: state, Title: title, FooterNote: note ?? '', ...(w ? { w } : {}) }),
    Frame(
      { name: 'SlotFill', flex: 'col', w: 'hug', h: 'hug', visible: false },
      meta ? Frame({ name: 'Fill/Meta', flex: 'row', items: 'center', gap: 6, w: 'hug', h: 'hug' }, meta) : null,
      body ? Frame({ name: 'Fill/Body', flex: 'col', gap: 16, w: (w ?? 420) - 40, h: 'hug' }, body) : null,
      actions ? Frame({ name: 'Fill/Actions', flex: 'row', items: 'center', gap: 8, w: 'hug', h: 'hug' }, actions) : null,
    ),
  )

// 变更历史浮层（2026-11-15 已批准：取代全高抽屉，无遮罩，宽 420，高度随内容）
// ticket 54 G21：永久删除条目只显示「已删除的里程碑」，不显示原名称（HistoryEntryVO.deletion = PERMANENT，PreviewRefVO name 为 null）；
// 引用已删除对象的旧条目同样显示占位。目标历史只有永久删除（DELETE_*），没有普通删除类操作（HistoryOperationType）
const DELETED_MILESTONE = '已删除的里程碑'
const POPOVER_HISTORY = [
  ['Neutral', '11月21日 20:40 · Web', `永久删除里程碑「${DELETED_MILESTONE}」`],
  ...HISTORY.slice(0, 2),
  ['Neutral', '11月10日 21:05 · AI 经 MCP', `创建里程碑「${DELETED_MILESTONE}」`],
  ...HISTORY.slice(2),
]
const historyPopover = () =>
  sidePanel({
    title: '变更历史',
    body: [
      ...POPOVER_HISTORY.map(([Tone, Meta, Body]) => Inst('History/Item', { Tone, Size: 'Compact', Meta, Body, w: 'fill' })),
      divider(),
      T('已永久删除的对象只显示为「已删除的里程碑」等占位，不显示原名称，也不能经变更历史恢复。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Deletion note' }),
    ],
  })

// 阶段详情浮层：点击阶段节点打开；退出条件逐条显示并记录证明，阶段只可改名称与说明（05 Q5、Q5.9、Q12、Q4.5）
// 2026-11-16 按全局侧边浮层规范由全高抽屉改为内容自适应浮层，取消遮罩
const relation = (Label, value) => Inst('Dialog/Group', { Toggle: 'None', Label, Count: '', ShowCount: false, Items: value, w: 'fill' })
const sectionHead = (title, extra) => row(`Head/${title}`, { gap: 8 }, T(title, { size: 'sm', weight: 600 }), spacer(), extra ? T(extra, { size: 'sm', color: 'foreground-soft' }) : null)
const phasePopover = () =>
  sidePanel({
    title: '项目实践',
    kind: 'Detail',
    meta: badge('Info', '进行中'),
    body: [
      T('用订单服务练习 Spring Boot 接口开发与测试。', { size: 'base', color: 'foreground-soft', w: 'fill', name: 'Description' }),
      Frame({ name: 'Relations', flex: 'col', w: 'fill', h: 'hug' }, relation('前驱阶段', '基础（已完成）'), relation('后继阶段', '求职冲刺（未开始）')),
      Frame(
        { name: 'Exit conditions', flex: 'col', gap: 4, w: 'fill', h: 'hug' },
        sectionHead('退出条件', '1/2 条已有证明'),
        Inst('Milestone/Condition', { State: 'Proven', Text: '接口实现', Sub: '已完成任务：实现订单接口', w: 'fill' }),
        divider(),
        Inst('Milestone/Condition', { State: 'Missing', Text: '验证', Sub: '缺少成果证明', w: 'fill' }),
        alert('Warning', '1 条退出条件缺少证明，阶段切换不能确认。阶段状态只能经已确认的阶段切换改变。'),
      ),
      Frame(
        { name: 'Milestones', flex: 'col', gap: 4, w: 'fill', h: 'hug' },
        sectionHead('归入本阶段的里程碑'),
        // 整行可点击定位到里程碑，点击区域高 36
        row('Milestone link', { gap: 8, h: 36, px: 8, rounded: rad('sm') }, T('完成订单服务', { size: 'base', w: 'fill' }), badge('Neutral', '未达成'), Icon('chevron-right', 16, 'muted-foreground')),
      ),
    ],
    // ticket 54 G10：阶段永久删除入口；先预览阻断项（05 Q14.3）
    actions: [btn('Danger', '永久删除'), btn('Ghost', '编辑名称与说明')],
  })

// 阶段详情 · 轻量编辑：只可改名称与说明（05 Q12）
// dirty：有未保存修改时点击外部或按 Esc 不关闭，页脚说明改为「有未保存的修改」（2026-11-16 用户确认的规则）
const phaseEditPopover = (dirty = false) =>
  sidePanel({
    title: '编辑阶段',
    kind: 'Edit',
    meta: badge('Info', '进行中'),
    note: dirty ? '有未保存的修改' : '退出条件、先后关系与状态不在这里修改',
    body: [
      formField('名称', input('Input', dirty ? '项目实践（订单）' : '项目实践', 'Focus')),
      formField('说明', input('Textarea', '用订单服务练习 Spring Boot 接口开发与测试。')),
    ],
    actions: [btn('Secondary', '取消'), btn('Primary', '保存')],
  })

// ---------- 右栏替换 ----------
// 目标属性展开 + 修改截止日期后的影响提示（05 Q12）+ 字段悬停
const UPDATED_GOAL_DEADLINE = '2027-04-30'
const attributesExpanded = () =>
  card(
    'Goal attributes',
    { gap: 6, pb: 8 },
    T('目标属性', { size: 'lg', weight: 600 }),
    Frame(
      { name: 'Fields', flex: 'col', w: 'fill', h: 'hug' },
      ATTRS.slice(0, 3).map(([l, v]) => field(l, v)),
      field('当前水平', '熟悉 Java 基础，做过课程项目', 'Hover'),
      field('截止日期', UPDATED_GOAL_DEADLINE),
      alert('Info', '已保存。截止日期变更可能影响未达成的里程碑 2 个、待办任务 7 个；阶段路线和其他对象的状态不会自动改变。', { w: 'fill' }),
      ATTRS.slice(5).map(([l, v]) => field(l, v)),
    ),
    divider(),
    Inst('Disclosure', { State: 'Expanded', Label: '收起', w: 'fill' }),
  )

// ---------- 加载与空状态 ----------
const sk = (w, shape = 'Line', h) => Inst('Skeleton', { Shape: shape, w, ...(h ? { h } : {}) })
const loadingHeader = () =>
  Frame({ name: 'Goal header', flex: 'col', gap: 12, w: 'fill', h: 'hug', pl: 4, pt: 4 }, sk(120), sk(260, 'Line', 24), sk(200))
const loadingMain = () => [
  card('Pending change', { gap: 12 }, sk(160), sk('fill', 'Block', 58), sk(360)),
  card('Phase route', { gap: 12 }, sk(100), sk('fill', 'Block', 112)),
  card('Milestones', { gap: 12 }, sk(100), sk('fill', 'Block', 32), sk('fill', 'Block', 32), sk('fill', 'Block', 32)),
]
const loadingAside = () => [
  card('Progress', { gap: 12 }, sk(80), sk('fill', 'Block', 64), sk('fill', 'Block', 64), sk('fill', 'Block', 64)),
  card('Goal attributes', { gap: 12 }, sk(100), sk('fill'), sk('fill'), sk(240)),
  card('Change history', { gap: 12 }, sk(100), sk('fill', 'Block', 44), sk('fill', 'Block', 44)),
]

const emptyCard = (name, title, text) =>
  card(name, { gap: 8 }, T(title, { size: 'lg', weight: 600 }), Frame({ name: 'Empty', flex: 'col', items: 'center', justify: 'center', gap: 4, w: 'fill', h: 112, bg: col('background'), rounded: rad('md') }, T(text, { size: 'base', color: 'muted-foreground' })))
const emptyHeader = () =>
  Frame(
    { name: 'Goal header', flex: 'col', gap: 8, w: 'fill', h: 'hug', pl: 4 },
    row('Breadcrumb', { gap: 6 }, T('目标', { size: 'sm', color: 'muted-foreground' }), T('/', { size: 'sm', color: 'subtle-foreground' }), T('测试', { size: 'sm', color: 'foreground-soft' })),
    row('Title row', { gap: 12 }, T('测试', { size: '3xl', weight: 600, name: 'Goal name' }), badge('Info', '进行中', 'Solid', 'Md'), spacer(), row('Management actions', { gap: 8, w: 'hug' }, btn('Ghost', '暂停目标'), btn('Danger', '取消目标'), btn('Secondary', '确认目标完成'), more('Outline', 'Focus'))),
    row('Meta row', { gap: 16 }, badge('Neutral', '优先级 中', 'Soft', 'Md'), row('Deadline', { gap: 6, w: 'hug' }, Icon('calendar', 16, 'foreground-soft'), T('截止 未设置', { size: 'base', color: 'foreground-soft' }))),
  )
const emptyMain = () => [
  emptyCard('Phase route', '阶段路线', '还没有阶段路线'),
  emptyCard('Milestones', '里程碑', '还没有里程碑'),
]
const emptyAside = () => [
  card(
    'Progress',
    { gap: 8 },
    T('进度', { size: 'lg', weight: 600 }),
    T('阶段 0 · 里程碑 0 · 关联任务 0', { size: 'sm', color: 'foreground-soft' }),
    row('Time', { gap: 16, items: 'stretch' }, Inst('Stat', { Label: '累计投入', Value: '0 小时', w: 'fill' }), Inst('Stat', { Label: '本月', Value: '0 小时', w: 'fill' })),
  ),
  card('Goal attributes', { gap: 6, pb: 8 }, T('目标属性', { size: 'lg', weight: 600 }), Frame({ name: 'Fields', flex: 'col', w: 'fill', h: 'hug' }, field('说明', '未填写'), field('期望成果', '未填写'), field('完成标准', '未填写'))),
  card('Change history', { gap: 0, pb: 8 }, T('变更历史', { size: 'lg', weight: 600 }), Frame({ name: 'Spacer', w: 'fill', h: 8 }), divider(), historyItems([['Neutral', '11月21日 10:02 · AI 经 MCP', '创建目标「测试」']])),
]

// 目标 ⋯ 菜单（05 Q14：永久删除只在 Web，存在业务历史时会被拒绝）
export const menuBox = (name, items) =>
  Frame({ name, flex: 'col', gap: 0, w: 'hug', h: 'hug', p: 4, bg: col('card'), stroke: col('border'), rounded: rad('md') }, items.map(([Tone, Label, State = 'Default']) => Inst('Menu/Item', { Tone, State, Label })))


// ---------- ticket 54 批次 3：目标与里程碑的预览确认、撤回证明、阶段与里程碑永久删除 ----------
// G8：Web 直接暂停、恢复、取消目标与里程碑，先预览影响再确认（02 Q11）。内容只取预览字段：
// 目标 GoalStatusImpactVO（activePhases、openMilestones、tasksLosingSchedulability / tasksRegainingSchedulability、sharedTasksStillSchedulableCount），
// 里程碑 MilestoneStatusImpactVO（tasksLosing / RegainingSchedulability、exitConditionsReferencing）；pendingChangesToInvalidate 只在取消时非空。
const LOSING_TASKS = ['编写订单服务单元测试', '订单服务接口文档', '整理面试笔记']
const MORE_LOSING = ['算法练习：二叉树遍历', '复习 Java 集合框架', 'Spring Boot 自动配置原理', '准备简历与投递清单']
const goalStatusBody = (resume, expanded = false, outdated = false) => {
  const tasks = [...LOSING_TASKS, ...(expanded ? MORE_LOSING : [])]
  const total = outdated ? 8 : 7
  return [
    outdated ? alert('Warning', '预览已过期：打开预览后关联对象有变化，暂停没有执行。下面是重新生成的预览，请核对后再确认。') : null,
    resume
      ? fact('恢复后', '目标回到进行中；阶段、里程碑和任务的状态不会自动改变')
      : fact('暂停后', '仍可记录成果证明、确认里程碑达成；阶段切换要等恢复后确认'),
    impact(
      '以下关联对象会受到影响',
      resume
        ? '只经本目标归属的任务恢复排程；阶段、里程碑和任务的状态不会自动改变。'
        : '只经本目标归属的任务暂停排程，共享任务 2 个仍可经其他目标参与排程；阶段、里程碑和任务的状态不会自动改变。',
      [`进行中阶段 2`, `未达成里程碑 2`, `${resume ? '恢复可排程' : '将不可排程'} ${total}`],
      [
        ['进行中阶段', ['项目实践', '面试准备']],
        ['未达成里程碑', ['完成订单服务', '完成 50 道 MySQL 面试题']],
        [resume ? '恢复可排程的任务' : '将不可排程的任务', outdated ? [...tasks.slice(0, 2), '实现订单取消接口'] : tasks, { total, label: `查看另外 ${total - 3} 个任务`, expanded }],
      ],
    ),
  ]
}
const goalPauseDialog = (outdated = false) =>
  confirmDialog({ title: '暂停目标「Java 后端」？', note: '暂停后可以恢复', body: goalStatusBody(false, false, outdated), actions: [btn('Secondary', '取消', 'Focus'), btn('Primary', '确认暂停')] })
const goalResumeDialog = () =>
  confirmDialog({ title: '恢复目标「Java 后端」？', body: goalStatusBody(true), actions: [btn('Secondary', '取消', 'Focus'), btn('Primary', '确认恢复')] })

const MS_TASKS = ['实现订单取消接口', '补充订单服务异常场景测试']
const milestoneStatusDialog = (kind) => {
  const cancel = kind === 'cancel'
  const resume = kind === 'resume'
  // 退出条件引用：引用该里程碑的阶段退出条件（exitConditionsReferencing）
  const rows = [
    [resume ? '恢复可排程' : '将不可排程', MS_TASKS],
    ['退出条件引用', ['验证']],
    cancel ? ['待确认变更', ['里程碑延期「完成订单服务」：确认取消时转为已失效']] : null,
  ].filter(Boolean)
  return confirmDialog({
    title: `${{ pause: '暂停', resume: '恢复', cancel: '取消' }[kind]}里程碑「完成订单服务」？`,
    note: cancel ? '取消后不可恢复' : kind === 'pause' ? '暂停后可以恢复' : null,
    body: [
      fact(null, { pause: '里程碑暂停后，只经该里程碑归属的任务暂停排程', resume: '里程碑回到未达成；只经该里程碑归属的任务恢复排程', cancel: '里程碑取消后不可恢复；只经该里程碑归属的任务不再参与排程' }[kind]),
      impact('以下关联对象会受到影响', '任务的状态不会自动改变。', rows.map(([l, items]) => `${l} ${items.length}`), rows),
    ],
    actions: [btn('Secondary', cancel ? '返回' : '取消', 'Focus'), cancel ? btn('DangerSolid', '确认取消') : btn('Primary', resume ? '确认恢复' : '确认暂停')],
  })
}

// G9：撤回成果证明（withdrawOutcomeEvidence）。入口在已有证明的修改表单（条件行的铅笔）里；撤回后条件回到缺少证明，
// 已达成的里程碑不自动撤销（05 Q13.4），需要时由用户「纠正达成」；撤回留痕（05 Q13.1）
const JVM_CONDITION = '能讲清堆、栈、方法区与对象分配过程'
const evidenceEditDialog = () =>
  dialog(
    '修改成果证明',
    [
      box('Condition', T('成果条件', { size: 'xs', color: 'muted-foreground' }), T(JVM_CONDITION, { size: 'base', w: 'fill' })),
      formField('说明', input('Textarea', '整理了 JVM 内存模型笔记，能讲清对象从分配到回收的过程')),
      formField('链接（可选）', input('Input', 'https://')),
      formField('本地路径（可选）', input('Input', 'notes/jvm-memory.md')),
      formField('引用已完成任务（可选）', input('Select', '未引用')),
      note('里程碑已达成：修改后会标记「证明在达成后有修改」，达成状态不会自动改变。'),
    ],
    [btn('Danger', '撤回证明'), spacer(), btn('Secondary', '取消'), btn('Primary', '保存')],
    560,
  )
const withdrawDialog = () =>
  confirmDialog({
    title: '撤回这条成果证明？',
    note: '撤回会记入变更历史',
    body: [
      fact('成果条件', JVM_CONDITION),
      fact('当前证明', '整理了 JVM 内存模型笔记，能讲清对象从分配到回收的过程 · notes/jvm-memory.md'),
      alert('Info', '里程碑「掌握 JVM 内存模型」已达成。撤回后该条件变为缺少证明，已达成状态不会自动撤销；需要时可以「纠正达成」。'),
    ],
    actions: [btn('Secondary', '取消', 'Focus'), btn('DangerSolid', '撤回证明')],
  })

// G10：阶段与里程碑的永久删除预览（PhaseDeletionPreviewVO、MilestoneDeletionPreviewVO）。有阻断项（blockers）时只告知；
// 可删除时列出删除范围与文字残留（residue.matches，按名称匹配，只展示）。阶段与里程碑不在快照中，删除成功只给 Toast，不涉及快照
const phaseDeleteRejectedDialog = () =>
  confirmDialog({
    title: '不能永久删除阶段「项目实践」',
    desc: '该阶段有以下需要保留的业务历史或引用。',
    note: '阶段不设归档；不再推进时，可以在 Goal Planning 对话中提议取消该阶段。',
    size: 'Compact',
    body: [groups([['任务归属', ['实现订单接口', '编写订单服务单元测试', '订单服务接口文档']], ['成果证明', ['退出条件「接口实现」']], ['阶段切换', ['11月3日']]], { counts: false })],
    actions: [btn('Primary', '知道了', 'Focus')],
  })
const milestoneDeletePreviewDialog = () =>
  confirmDialog({
    title: '永久删除里程碑「完成 50 道 MySQL 面试题」？',
    desc: '该里程碑没有成果证明、任务归属、退出条件引用、待确认变更或验收历史，可以永久删除。',
    note: '永久删除不能撤销；只保留不含被删内容的操作记录。',
    body: [
      groups([['将删除', ['里程碑「完成 50 道 MySQL 面试题」', '成果条件 1 条']]], { counts: false }),
      Frame(
        { name: 'Residue', flex: 'col', gap: 6, w: 'fill', h: 'hug' },
        T('以下文字提到了该名称，删除后不会自动修改', { size: 'sm', weight: 500 }),
        groups([['决策 · 结论', ['「……完成 50 道 MySQL 面试题后再开始投递简历。」']]], { counts: false }),
        T('按名称匹配，可能遗漏简称、旧名称或间接提及；没有匹配不代表没有残留。只读的历史在删除后仍可能显示这段文字。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Residue note' }),
      ),
    ],
    actions: [btn('Secondary', '取消', 'Focus'), btn('DangerSolid', '永久删除')],
  })

// G27：永久删除成功后重新读取快照状态失败（ticket 52 Q6）：提示「删除成功，快照清理结果尚未确认」，不提示没有残留
const deleteSnapshotUnknownDialog = () =>
  confirmDialog({
    title: '已永久删除「测试」',
    note: '关闭后回到目标列表',
    body: [
      alert('Warning', '删除成功，快照清理结果尚未确认：暂时无法读取快照状态。'),
      note('旧快照可能仍包含被删除的内容。可以稍后在设置的 HTML 快照中查看实际结果；如有残留，按那里的提示重新生成或手动删除。'),
    ],
    actions: [btn('Secondary', '前往设置'), btn('Primary', '知道了', 'Focus')],
  })

// G13：确认执行后返回 INVALIDATED（200，PendingChangeVO.status）：不提示成功，卡片就地显示已失效与原因（invalidReason），
// 目标与里程碑都没有改变；失效没有可见的变更历史条目（HistoryOperationType）
const invalidatedPending = () =>
  pendingChange({
    statusBadge: badge('Danger', '已失效'),
    notice: alert('Danger', '确认未执行：待确认变更已失效。里程碑「完成订单服务」在 AI 提议后有修改，原确认内容不再成立，预计时间没有改变。需要 AI 重新提议。'),
    actions: row('Decision actions', { gap: 8, justify: 'end' }, btn('Secondary', '知道了')),
  })
const PAUSED_BANNER = alert('Warning', '目标已暂停：仍可记录成果证明、确认里程碑达成；阶段切换要等目标恢复后才能确认。')

// ---------- 整页变体 ----------
const VARIANT_LIST = [
  ['补充A 目标完成确认', { overlay: { kind: 'dialog', content: completeDialog() } }],
  [
    '补充B 已取消只读',
    {
      status: 'cancelled', pending: null, goalCount: 0, metaExtra: '11月20日 取消',
      banner: alert('Neutral', '目标已取消，阶段、里程碑和成果证明只读'),
      history: [['Neutral', '11月20日 19:30 · Web', '取消目标'], HISTORY[1]],
    },
  ],
  [
    '已暂停',
    {
      status: 'paused',
      banner: alert('Warning', '目标已暂停：仍可记录成果证明、确认里程碑达成；阶段切换要等目标恢复后才能确认。'),
      history: [['Neutral', '11月20日 19:30 · Web', '暂停目标'], HISTORY[0]],
    },
  ],
  [
    '已完成与撤销入口',
    {
      status: 'completed',
      banner: alert('Success', '已于 11月20日 确认完成。完成标准不能直接修改，需要先撤销完成。'),
      history: [['Success', '11月20日 19:30 · Web', '确认目标完成'], HISTORY[0]],
    },
  ],
  ['取消目标确认', { overlay: { kind: 'dialog', content: cancelDialog() } }],
  ['永久删除被拒绝', { overlay: { kind: 'dialog', content: deleteRejectedDialog() } }],
  ['空目标', { header: emptyHeader(), main: emptyMain(), aside: emptyAside() }],
  ['空目标 永久删除预览', { header: emptyHeader(), main: emptyMain(), aside: emptyAside(), overlay: { kind: 'dialog', content: deletePreviewDialog() } }],
  // 底边停在「查看全部」上方：页头横跨两栏后右栏下移 108，「查看全部」在 914（视口外），浮层按规则夹在视口内（底边 884）
  ['变更历史浮层', { overlay: { kind: 'popover', bottom: 920, content: historyPopover() } }],
  ['阶段详情浮层', { phaseHover: true, overlay: { kind: 'popover', top: 495, content: phasePopover() } }],
  ['阶段详情浮层 编辑名称与说明', { phaseHover: true, overlay: { kind: 'popover', top: 495, content: phaseEditPopover() } }],
  ['阶段详情浮层 编辑 有未保存修改', { phaseHover: true, overlay: { kind: 'popover', top: 495, content: phaseEditPopover(true) } }],
  ['补充A 待办任务展开', { overlay: { kind: 'dialog', content: completeDialog('Expanded') } }],
  ['目标属性展开与影响提示', { deadline: `截止 ${UPDATED_GOAL_DEADLINE}`, attributes: attributesExpanded() }],
  ['加载中', { header: loadingHeader(), main: loadingMain(), aside: loadingAside() }],
  [
    '服务不可用',
    { connection: 'Unavailable', offline: true, banner: alert('Danger', '无法连接本地服务。以下数据可能已过期，提交已暂停；连接恢复后会重新读取。') },
  ],
  [
    '确认执行成功',
    {
      pending: null, goalCount: 0, milestoneDate: '12月15日', toast: toast('已执行：里程碑「完成订单服务」预计时间改为 12月15日'),
      history: [['Success', '11月20日 19:32 · Web 确认', '里程碑延期「完成订单服务」11月30日 → 12月15日 · 已执行'], HISTORY[1]],
    },
  ],
  // ticket 19 收口：永久删除结果与 task-detail 一致，显示快照残留警告（07 Q3.5–Q3.7）；沿用空目标「测试」
  ['永久删除结果 快照残留', { header: emptyHeader(), main: emptyMain(), aside: emptyAside(), overlay: { kind: 'dialog', content: deleteResidueDialog() } }],
  // ticket 54 批次 3（追加在末尾，既有画板坐标不变）
  ['暂停目标预览', { overlay: { kind: 'dialog', content: goalPauseDialog() } }],
  ['暂停目标 预览已过期', { overlay: { kind: 'dialog', content: goalPauseDialog(true) } }],
  ['恢复目标预览', { status: 'paused', banner: PAUSED_BANNER, overlay: { kind: 'dialog', content: goalResumeDialog() } }],
  ['暂停里程碑预览', { overlay: { kind: 'dialog', content: milestoneStatusDialog('pause') } }],
  ['恢复里程碑预览', { pending: null, goalCount: 0, milestonePaused: true, overlay: { kind: 'dialog', content: milestoneStatusDialog('resume') } }],
  ['取消里程碑预览', { overlay: { kind: 'dialog', content: milestoneStatusDialog('cancel') } }],
  ['撤回成果证明', { overlay: { kind: 'dialog', content: withdrawDialog() } }],
  ['阶段永久删除被拒绝', { overlay: { kind: 'dialog', content: phaseDeleteRejectedDialog() } }],
  ['里程碑永久删除预览', { overlay: { kind: 'dialog', content: milestoneDeletePreviewDialog() } }],
  ['确认后已失效', { pending: invalidatedPending(), pendingResolved: true, goalCount: 0 }],
  ['永久删除结果 快照状态未确认', { header: emptyHeader(), main: emptyMain(), aside: emptyAside(), overlay: { kind: 'dialog', content: deleteSnapshotUnknownDialog() } }],
  [
    '已取消 已归档',
    {
      status: 'archived', pending: null, goalCount: 0, metaExtra: '11月20日 取消',
      banner: alert('Neutral', '已归档：目标列表默认不显示，可以取消归档。归档不改变目标状态，也不是删除；已取消目标的阶段、里程碑和成果证明只读。'),
      history: [['Neutral', '11月21日 09:05 · Web', '归档目标'], ['Neutral', '11月20日 19:30 · Web', '取消目标']],
    },
  ],
]

// ---------- 局部状态汇总板 ----------
const tile = (title, w, ...kids) => Frame({ name: `State/${title}`, flex: 'col', gap: 10, w, h: 'hug' }, T(title, { size: 'sm', weight: 600, color: 'muted-foreground' }), ...kids)
const PW = 912 // 与主栏同宽

function localSheet() {
  const decision = (a, b, c) => row('Decision actions', { gap: 8 }, a, spacer(), b, c)
  const tiles = [
    tile('待确认变更 · 重新校验中', PW, pendingChange({ actions: decision(btn('Secondary', '校验中…', 'Loading'), btn('Secondary', '拒绝', 'Disabled'), btn('Primary', '确认执行', 'Disabled')) })),
    tile('待确认变更 · 执行中', PW, pendingChange({ actions: decision(btn('Secondary', '重新校验', 'Disabled'), btn('Secondary', '拒绝', 'Disabled'), btn('Primary', '执行中…', 'Loading')) })),
    tile('待确认变更 · 可能已失效（02 Q12.4）', PW, pendingChange({ notice: alert('Warning', '里程碑「完成订单服务」在 AI 提议后有修改，这条待确认变更可能已失效。请重新校验。') })),
    tile(
      '待确认变更 · 已失效（02 Q12.3）',
      PW,
      pendingChange({ statusBadge: badge('Danger', '已失效'), notice: alert('Danger', '待确认变更已失效：里程碑「完成订单服务」在 AI 提议后有修改，原确认内容不再成立。需要 AI 重新提议。'), actions: null }),
    ),
    tile(
      '待确认变更 · 拒绝理由选填（02 Q16）',
      PW,
      pendingChange({
        actions: Frame(
          { name: 'Reject form', flex: 'col', gap: 8, w: 'fill', h: 'hug' },
          formField('拒绝理由（选填）', input('Textarea', '先补齐单元测试再看是否需要延期', 'Focus')),
          row('Reject actions', { gap: 8, justify: 'end' }, btn('Secondary', '返回'), btn('Primary', '确认拒绝')),
        ),
      }),
    ),
    tile(
      '待确认变更 · 保存失败与结果待核实（07 Q8.3）',
      PW,
      pendingChange({
        notice: Frame({ name: 'Results', flex: 'col', gap: 8, w: 'fill', h: 'hug' }, alert('Danger', '保存失败：服务返回错误，变更没有执行。'), alert('Warning', '结果待核实：请求可能已被处理，但没有收到结果。连接恢复后会重新读取。')),
        actions: decision(btn('Secondary', '重新校验'), btn('Secondary', '拒绝'), btn('Primary', '重试')),
      }),
    ),
    tile(
      '重大路线变更 · 取消阶段并展示对后继阶段的影响（05 Q17.2）',
      PW,
      pendingChange({
        tag: '重大路线变更',
        meta: 'AI 经 MCP 提议 · 11月21日 20:15',
        subject: '取消阶段「面试准备」',
        before: ['当前状态', '进行中'],
        after: ['变更后', '已取消'],
        impact: '对后继阶段的影响：确认后「面试准备」不再阻挡「求职冲刺」；「求职冲刺」仍需「项目实践」完成后才能进入。关联任务 4 个的状态不变。',
        ai: '面试准备改为在求职冲刺中边投递边进行。',
      }),
    ),
    tile(
      '里程碑 · 更多菜单（05 Q12：名称与说明、暂停、恢复、取消、纠正达成；05 Q14.3：永久删除）',
      PW,
      row(
        'Menus',
        { gap: 24, items: 'start' },
        Frame({ name: 'Unreached', flex: 'col', gap: 6, w: 'hug', h: 'hug' }, T('未达成', { size: 'xs', color: 'muted-foreground' }), menuBox('Menu/未达成', [['Default', '编辑名称与说明', 'Hover'], ['Default', '暂停里程碑'], ['Danger', '取消里程碑'], ['Danger', '永久删除']])),
        Frame({ name: 'Paused', flex: 'col', gap: 6, w: 'hug', h: 'hug' }, T('已暂停', { size: 'xs', color: 'muted-foreground' }), menuBox('Menu/已暂停', [['Default', '编辑名称与说明'], ['Default', '恢复里程碑'], ['Danger', '取消里程碑'], ['Danger', '永久删除']])),
        Frame({ name: 'Reached', flex: 'col', gap: 6, w: 'hug', h: 'hug' }, T('已达成', { size: 'xs', color: 'muted-foreground' }), menuBox('Menu/已达成', [['Default', '编辑名称与说明'], ['Default', '纠正达成'], ['Danger', '永久删除']])),
        Frame({ name: 'Goal', flex: 'col', gap: 6, w: 'hug', h: 'hug' }, T('目标（页头 ⋯）', { size: 'xs', color: 'muted-foreground' }), menuBox('Menu/目标', [['Danger', '永久删除']])),
        Frame({ name: 'Goal done', flex: 'col', gap: 6, w: 'hug', h: 'hug' }, T('目标（已完成或已取消）', { size: 'xs', color: 'muted-foreground' }), menuBox('Menu/目标已结束', [['Default', '归档'], ['Danger', '永久删除']])),
      ),
    ),
    tile(
      '里程碑 · 已达成展开：证明已失效与纠正达成（05 Q4.3、Q13）',
      PW,
      card(
        'Milestones',
        { gap: 0, py: 6 },
        Frame(
          { name: 'Expanded/掌握 JVM 内存模型', flex: 'col', w: 'fill', h: 'hug', px: 10, stroke: col('border'), rounded: rad('md') },
          milestoneRow(cols1440, { expanded: true, name: '掌握 JVM 内存模型', meta: '基础 · 11月2日 已达成', status: badge('Success', '已达成'), warn: badge('Warning', '证明在达成后有修改'), proof: '成果条件 1/2 条证明有效', segs: ['Success', 'Invalid'] }),
          Frame(
            { name: 'Conditions', flex: 'col', w: 'fill', h: 'hug', pl: cols1440.chev },
            divider(),
            Inst('Milestone/Condition', { State: 'Proven', Text: '能讲清堆、栈、方法区与对象分配过程', Sub: '学习笔记：notes/jvm-memory.md', w: 'fill' }),
            divider(),
            Inst('Milestone/Condition', { State: 'Invalid', Text: '完成一次内存泄漏排查练习', Sub: '证明已失效：引用的任务「内存泄漏排查练习」已撤销完成确认', w: 'fill' }),
          ),
          row(
            'Milestone footer',
            { h: 32, gap: 12, pl: cols1440.chev },
            row('Reached at', { gap: 6, w: 'hug' }, Icon('circle-alert', 14, 'warning'), T('当前证明存在问题；已达成状态不会自动撤销', { size: 'sm', color: 'warning' })),
            spacer(),
            btn('Ghost', '纠正达成'),
            more(),
          ),
        ),
      ),
    ),
    tile(
      '成果证明记录表单（05 Q5）',
      560,
      dialog(
        '记录成果证明',
        [
          box('Condition', T('成果条件', { size: 'xs', color: 'muted-foreground' }), T('核心路径单元测试覆盖率不低于 80%', { size: 'base', w: 'fill' })),
          formField('说明', input('Textarea', '订单服务核心路径单元测试覆盖率 83%，报告已生成', 'Focus')),
          formField('链接（可选）', input('Input', 'https://')),
          formField('本地路径（可选）', input('Input', '~/projects/order-service/coverage/index.html')),
          formField('引用已完成任务（可选）', input('Select', '编写订单服务单元测试')),
          note('只校验记录与引用是否有效；成果是否达标由你判断。'),
        ],
        [btn('Secondary', '取消'), btn('Primary', '保存')],
        560,
      ),
    ),
    tile(
      '编辑里程碑：只可改名称与说明（05 Q12）',
      560,
      dialog(
        '编辑里程碑',
        [
          formField('名称', input('Input', '完成订单服务')),
          formField('说明', input('Textarea', '订单创建、查询、取消三条主链路可用并有测试覆盖')),
          note('预计时间与成果条件不在这里修改：延期和条件变更需要 AI 提议并在 Web 确认。'),
        ],
        [btn('Secondary', '取消'), btn('Primary', '保存')],
        560,
      ),
    ),
    tile(
      '目标属性 · 同字段冲突二选一（02 Q3）',
      440,
      card(
        'Goal attributes',
        { gap: 8 },
        T('目标属性', { size: 'lg', weight: 600 }),
        field('完成标准', '拿到至少一个 Java 后端岗位录用通知'),
        Frame(
          { name: 'Conflict', flex: 'col', gap: 8, w: 'fill', h: 'hug', p: 10, rounded: rad('md'), stroke: col('warning-dot') },
          row('Conflict head', { gap: 6 }, Icon('triangle-alert', 16, 'warning'), T('截止日期已被其他渠道修改，请选择保留哪一个值', { size: 'sm', color: 'warning', w: 'fill' })),
          Inst('Choice', { Checked: 'False', Label: '保留当前值：2027-04-15', Meta: '11月21日 21:52 · AI 经 MCP', w: 'fill' }),
          Inst('Choice', { Checked: 'True', Label: '使用你的修改：2027-03-31', Meta: '将基于最新版本重新提交', w: 'fill' }),
          row('Conflict actions', { gap: 8, justify: 'end' }, btn('Primary', '确认')),
        ),
      ),
    ),
    tile(
      '目标属性 · 保存失败与结果待核实（07 Q8.3、Q8.5）',
      440,
      card(
        'Goal attributes',
        { gap: 8 },
        T('目标属性', { size: 'lg', weight: 600 }),
        field('说明', '转向 Java 后端开发岗位，侧重订单与支付类业务'),
        row('Save failed', { gap: 8, items: 'start' }, alert('Danger', '保存失败：服务返回错误，你的输入已保留。'), btn('Secondary', '重试')),
        field('资源限制', '工作日每天学习不超过 5 小时'),
        row('Unverified', { gap: 8, items: 'start' }, alert('Warning', '结果待核实：请求可能已保存，连接恢复后会重新核对。'), btn('Secondary', '重试')),
      ),
    ),
    tile('确认目标完成 · 确认中（防止重复提交）', 520, completeDialog('Loading')),
    tile('确认目标完成 · 确认失败（保留内容并显示错误）', 520, completeDialog('Error')),
    tile('侧边浮层 · 加载中（Popover/Panel State=Loading）', 420, sidePanel({ title: '项目实践', kind: 'Detail', state: 'Loading', meta: badge('Info', '进行中') })),
    tile('Toast · 操作成功', 440, toast('已保存成果证明')),
    // ticket 54 批次 3
    tile('成果证明 · 修改与撤回入口（条件行铅笔打开；05 Q13.1）', 560, evidenceEditDialog()),
    tile(
      '里程碑 · 已达成后撤回证明（05 Q13.4：已达成状态不自动撤销）',
      PW,
      card(
        'Milestones',
        { gap: 0, py: 6 },
        Frame(
          { name: 'Expanded/掌握 JVM 内存模型', flex: 'col', w: 'fill', h: 'hug', px: 10, stroke: col('border'), rounded: rad('md') },
          milestoneRow(cols1440, { expanded: true, name: '掌握 JVM 内存模型', meta: '基础 · 11月2日 已达成', status: badge('Success', '已达成'), warn: badge('Warning', '证明在达成后有修改'), proof: '成果条件 1/2 条已有证明', segs: ['Track', 'Success'] }),
          Frame(
            { name: 'Conditions', flex: 'col', w: 'fill', h: 'hug', pl: cols1440.chev },
            divider(),
            Inst('Milestone/Condition', { State: 'Missing', Text: JVM_CONDITION, Sub: '缺少成果证明', w: 'fill' }),
            divider(),
            Inst('Milestone/Condition', { State: 'Proven', Text: '完成一次内存泄漏排查练习', Sub: '已完成任务：内存泄漏排查练习', w: 'fill' }),
          ),
          row(
            'Milestone footer',
            { h: 32, gap: 12, pl: cols1440.chev },
            row('Reached at', { gap: 6, w: 'hug' }, Icon('circle-alert', 14, 'warning'), T('当前证明存在问题；已达成状态不会自动撤销', { size: 'sm', color: 'warning' })),
            spacer(),
            btn('Ghost', '纠正达成'),
            more(),
          ),
        ),
      ),
    ),
    tile('Toast · 里程碑已永久删除（阶段与里程碑不在快照中，不显示快照提示）', 440, toast('已永久删除里程碑「完成 50 道 MySQL 面试题」')),
  ]
  return Frame({ name: 'goal-detail / 局部状态', flex: 'row', wrap: true, items: 'start', gap: 40, rowGap: 40, w: W * 2 + 160, h: 'hug', p: 40, bg: col('background') }, tiles)
}

export const VARIANTS = [
  ...VARIANT_LIST.map(([name, st], i) => {
    const full = `goal-detail / 变体 / ${name}`
    return { name: full, width: W, x: (i % 4) * (W + 160), y: 1100 + Math.floor(i / 4) * (H + 200), jsx: () => goalDetail({ width: W, height: H, name: full, st }) }
  }),
  { name: 'goal-detail / 局部状态', width: W * 2 + 160, x: 0, y: 1100 + Math.ceil(VARIANT_LIST.length / 4) * (H + 200), jsx: localSheet },
]
