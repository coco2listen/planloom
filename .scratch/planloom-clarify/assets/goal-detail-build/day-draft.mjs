// day-draft 页面画板（day-draft 设计 ticket 27）。版面沿用 day-plan：全宽日期工具栏 + 三栏工作区
// （时间轴 128 | 16 | 计划项 | 20 | 右栏 430）；右栏为审阅面板（排程冲突报告、AI 取舍理由），不是选中计划项详情。
// 示例场景：2026-11-16 周一 22:40 审阅 11-17 周二的草稿。修订：r1 AI 生成 → r2 Web 修改 → r3 AI 更新（Plan Tomorrow 整份替换）
// → r4 Web 把第 5 项提前 10 分钟，产生「缺少必要休息」。差异基准为最近一次 AI 更新之前的修订（r2），当前为 r4（用户决定）。
// 颜色分工沿用 day-plan：类别色只表示活动标签；修订差异用 Diff/Marker 的图标与文字；排程冲突用 Alert/Inline；四者互不覆盖。
// 状态变体（day-draft 状态变体 ticket 29）经 dayDraft 的 st 参数表达，默认值即已确认的默认页面。
import { Frame, T, Icon, col, rad, Inst } from './lib.mjs'
import { card, row, spacer, divider, btn, badge, overlay } from './page.mjs'
import { CATEGORY } from './components.mjs'
import { timeline, dateHeading, dateNav, sep } from './day-plan.mjs'

// ---------- 示例数据 ----------
// 11-17 有效作息：任务类可分配时段共 8 小时 30 分（复习 1.5 + 实践 1.5 + 学习 1 + 实践 2 + 学习 1 + 学习 1.5；工作为固定占用，不计入）
export const SCHEDULE = [
  [4, 7.5, '睡眠'],
  [7.5, 8, '用餐'],
  [8, 9.5, '复习'],
  [9.5, 11, '实践'],
  [11, 12, '学习'],
  [12, 12.5, '用餐'],
  [12.5, 13.5, '休息'],
  [13.5, 15.5, '实践'],
  [15.5, 16.5, '学习'],
  [16.5, 18, '工作', true],
  [18, 19, '用餐'],
  [19, 20.5, '学习'],
  [20.5, 21.5, '运动'],
  [21.5, 23, '自由'],
  [23, 28, '睡眠'],
]

// diff：[类型, 来源]；was：移动前的时段；changed：[字段, 原值]；removed 的计划项不在当前草稿中，只在显示差异时留在原位置
export const ITEMS = [
  { id: 1, start: 8.5, end: 9 + 20 / 60, time: '08:30–09:20', dur: '50 分钟', cat: '复习', review: '复习 · 第 1 轮', title: 'Redis 持久化', reason: '第 1 轮于 11月17日 到期。' },
  { id: 2, start: 9.5, end: 11, time: '09:30–11:00', dur: '1 小时 30 分', cat: '实践', title: '实现订单查询接口', goal: 'Java 后端 · 项目实践', diff: ['Moved', 'AI'], was: '09:00–10:30', reason: '接续已完成的订单接口，放在上午实践时段。' },
  { id: 3, start: 11 + 10 / 60, end: 12, time: '11:10–12:00', dur: '50 分钟', cat: '学习', title: '刷 MySQL 面试题', goal: 'Java 后端 · 面试准备', reason: '11月16日 估计进度 40%，执行位置「讲到 MVCC」，处置意愿为继续。' },
  { id: 4, start: 13.5, end: 14.5, time: '13:30–14:30', dur: '1 小时', cat: '实践', title: 'Docker 入门：网络与数据卷', goal: 'DevOps', diff: ['Added', 'AI'], reason: '接续 11月16日 的镜像与容器。' },
  { id: 5, start: 14.5, end: 15 + 20 / 60, time: '14:30–15:20', dur: '50 分钟', cat: '实践', title: '编写订单服务单元测试', goal: 'Java 后端 · 项目实践', diff: ['Moved', 'Web'], was: '14:40–15:30', conflict: '排程冲突：缺少必要休息（与上一项间隔 0 分钟）', reason: '订单服务里程碑临近，优先安排测试。' },
  { id: 6, start: 15.5, end: 16 + 20 / 60, time: '15:30–16:20', dur: '50 分钟', cat: '学习', title: '阅读《高性能 MySQL》第 6 章', goal: 'Java 后端 · 面试准备', diff: ['Removed', 'AI'], removed: true },
  { id: 7, start: 19, end: 20.5, time: '19:00–20:30', dur: '1 小时 30 分', cat: '学习', title: '算法练习：二叉树遍历', goal: 'Java 后端 · 面试准备', diff: ['Changed', 'AI'], changed: ['关联任务', '算法练习：链表'], reason: '链表练习已于 11月16日 完成，延续本周算法计划。' },
]
const current = (items) => items.filter((it) => !it.removed)
// 差异摘要按计划项的差异标记计算；界面不显示内部修订序号（Web 每次自动暂存都生成修订，序号增长快、对审阅没有意义；用户决定）
const diffSummary = (items) =>
  '与 AI 更新前相比：' +
  ['Added', 'Removed', 'Moved', 'Changed']
    .map((k) => [k, items.filter((it) => it.diff?.[0] === k).length])
    .filter(([, n]) => n)
    .map(([k, n]) => `${DIFF_LABEL[k]} ${n}`)
    .join(' · ')

// 排程冲突报告（右栏卡片）：每条为类型、时刻、涉及的计划项与时段
export const CONFLICTS = [
  { type: '缺少必要休息', at: '14:30', detail: '「Docker 入门：网络与数据卷」13:30–14:30 与「编写订单服务单元测试」14:30–15:20 之间间隔 0 分钟，至少需要休息 10 分钟。' },
]

export const UNSCHEDULED = [
  ['阅读《高性能 MySQL》第 6 章', '依赖不满足：需先完成「刷 MySQL 面试题」。'],
  ['Kubernetes 基础概念', '规则限制：DevOps 每周不超过 4 小时，本周已安排 3 小时 20 分。'],
]

const bg = (cat) => col(`label-${CATEGORY[cat]}`)
const metaText = (it) => [it.goal, it.cat].filter(Boolean).join(' · ')
const DIFF_LABEL = { Added: '新增', Removed: '删除', Moved: '移动', Changed: '字段变化' }

// 当前画板的状态参数
let S = {}
const items = () => S.items ?? ITEMS
const conflictList = () => S.conflicts ?? CONFLICTS
const showDiff = () => S.diff && S.diffAvailable

// ---------- 日期工具栏 ----------
// 第一行：日期与「草稿」标识、日期切换（11-17 不是今天，「今天」为 Default）、显示差异、拒绝、发布；第二行：修订与暂存状态、发布阻断原因
function pageActions(blocked) {
  if (S.actions !== undefined) return S.actions
  const sw = S.diffAvailable ? Inst('Switch', { Checked: S.diff ? 'True' : 'False', State: 'Default', Label: '显示差异' }) : null
  // 过期草稿只读：不能编辑、发布或拒绝，只保留查看差异（03 Q6.2）
  if (S.readonly) return [sw]
  const st = (s = 'Default') => (S.offline ? 'Disabled' : s)
  return [sw, sw ? Frame({ name: 'Separator', w: 1, h: 20, bg: col('border-strong') }) : null, btn('Danger', '拒绝草稿', st()), btn('Primary', '发布为正式计划', st(blocked ? 'Disabled' : 'Default'))]
}

function blocker(blocked) {
  if (S.blocker !== undefined) return S.blocker
  return blocked ? row('Publish blocker', { gap: 6, w: 'hug' }, Icon('triangle-alert', 14, 'warning'), T(`存在 ${blocked} 项排程冲突，解决后才能发布`, { size: 'sm', color: 'warning', name: 'Text' })) : null
}

function toolbar() {
  const blocked = conflictList().length
  const badgeNode = S.badge === null ? null : badge(...(S.badge ?? ['Neutral', '草稿 · 待审核']), 'Soft', 'Md')
  return Frame(
    { name: 'Date toolbar', flex: 'col', gap: 14, w: 'fill', h: 'hug', pt: 2, pb: 2 },
    row(
      'Toolbar main',
      { gap: 20, items: 'end' },
      dateHeading(...(S.date ?? ['17日', '星期二']), badgeNode ?? S.badgeNode),
      dateNav('Default'),
      spacer(),
      row('Page actions', { gap: 12, w: 'hug' }, pageActions(blocked)),
    ),
    S.summary ??
      row(
        'Summary',
        { gap: 12 },
        // 时间与来源取自最近一次 AI 修订（r3）及其后是否有 Web 修订（r4）
        T(S.revision ?? 'AI 更新于 11月16日 22:35 · 之后有 Web 修改', { size: 'sm', color: 'foreground-soft', name: 'Revision' }),
        sep(),
        T(`共 ${current(items()).length} 项`, { size: 'sm', color: 'foreground-soft', name: 'Total' }),
        S.save === null ? null : sep(),
        S.save === null ? null : Inst('Status/Save', { State: S.save ?? 'Saved', ...(S.savePending ? { Pending: S.savePending } : {}) }),
        spacer(),
        blocker(blocked),
      ),
  )
}

// ---------- 计划项列表 ----------
// 行结构：时段（移动时下方为删除线原时段）| 名称、归属、字段变化原值、AI 理由 | 差异标记 | 编辑、删除。
// 草稿没有执行层：不显示执行状态、计时与实际耗时
const ACTION_W = 60

function diffCell(it) {
  return Frame(
    // 宽度随标记（81–119px），右对齐到操作列；没有标记的行不占宽度，名称与理由可用整行
    { name: 'Diff', flex: 'row', justify: 'end', w: 'hug', h: 'hug' },
    showDiff() && it.diff ? Inst('Diff/Marker', { Kind: it.diff[0], Label: `${DIFF_LABEL[it.diff[0]]} · ${it.diff[1]}` }) : null,
  )
}

function timeCell(it, struck) {
  return Frame(
    { name: 'Time', flex: 'col', gap: 0, w: 92, h: 'hug' },
    T(it.time, { size: 'base', weight: 500, color: struck ? 'muted-foreground' : 'foreground', textDecoration: struck ? 'strikethrough' : undefined, name: 'Range' }),
    T(it.dur, { size: 'xs', color: 'muted-foreground', name: 'Duration' }),
    showDiff() && it.was ? T(it.was, { size: 'xs', color: 'muted-foreground', textDecoration: 'strikethrough', name: 'Was' }) : null,
  )
}

function planItem(it) {
  if (it.removed) {
    if (!showDiff()) return null
    // 删除的计划项：留在原位置，虚线边框、无类别底色、删除线，不提供操作
    return Frame(
      { name: `Plan item/${it.id}`, flex: 'row', w: 'fill', h: 'hug', bg: col('card'), stroke: col('border-strong'), dashPattern: [4, 3], rounded: rad('md') },
      row(
        'Main',
        { gap: 12, items: 'start', pl: 12, pr: 8, py: 8 },
        timeCell(it, true),
        Frame(
          { name: 'Body', flex: 'col', gap: 2, w: 'fill', h: 'hug' },
          T(it.title, { size: 'base', weight: 500, color: 'muted-foreground', textDecoration: 'strikethrough', name: 'Title' }),
          T(metaText(it), { size: 'xs', color: 'muted-foreground', name: 'Meta' }),
        ),
        diffCell(it),
        Frame({ name: 'Action', w: ACTION_W, h: 28 }),
      ),
    )
  }
  return Frame(
    { name: `Plan item/${it.id}`, flex: 'row', w: 'fill', h: 'hug', bg: bg(it.cat), rounded: rad('md') },
    Frame(
      { name: 'Content', flex: 'col', gap: 4, w: 'fill', h: 'hug', pl: 12, pr: 8, py: 8 },
      row(
        'Main',
        { gap: 12, items: 'start' },
        timeCell(it),
        Frame(
          { name: 'Body', flex: 'col', gap: 2, w: 'fill', h: 'hug' },
          row('Title line', { gap: 6, wrap: true, rowGap: 4 }, it.review ? badge('Neutral', it.review) : null, T(it.title, { size: 'base', weight: 500, name: 'Title' })),
          T(metaText(it), { size: 'xs', color: 'muted-foreground', name: 'Meta' }),
          showDiff() && it.changed
            ? row('Changed', { gap: 6 }, T(`原${it.changed[0]}`, { size: 'xs', color: 'muted-foreground', name: 'Field' }), T(it.changed[1], { size: 'xs', color: 'muted-foreground', textDecoration: 'strikethrough', name: 'Was' }))
            : null,
          // 用户裁决项（03 Q13.3）：只标草稿修订能证明的事实，措辞中性，属于差异信息（ticket 29 用户决定 2）
          showDiff() && it.decision
            ? row('Decision', { gap: 4, items: 'start' }, Frame({ name: 'Icon wrap', flex: 'row', items: 'center', w: 12, h: 18 }, Icon('history', 12, 'muted-foreground')), T(it.decision, { size: 'xs', color: 'muted-foreground', name: 'Decision' }))
            : null,
          // 用户手动添加的计划项没有 AI 理由，不显示这一行（02 Q5）
          it.reason ? T(`AI 理由：${it.reason}`, { size: 'xs', color: 'foreground-soft', w: 'fill', name: 'Reason' }) : null,
        ),
        diffCell(it),
        S.readonly
          ? Frame({ name: 'Action', w: ACTION_W, h: 28 })
          : row(
              'Action',
              { gap: 4, w: ACTION_W, justify: 'end' },
              Inst('IconButton', { Icon: 'Pencil', Variant: 'Plain', State: S.offline ? 'Disabled' : 'Default' }),
              Inst('IconButton', { Icon: 'Trash', Variant: 'Plain', State: S.offline ? 'Disabled' : 'Default' }),
            ),
      ),
      it.conflict ? Frame({ name: 'Conflict', flex: 'row', w: 'fill', h: 'hug', pl: 104 }, Inst('Alert/Inline', { Tone: 'Warning', Text: it.conflict })) : null,
    ),
  )
}

function planList() {
  if (S.planList !== undefined) return S.planList
  return card(
    'Plan items',
    { gap: 8, px: 12, pb: 12, stroke: col('page-day-border') },
    row(
      'List header',
      { gap: 12, pl: 4, h: 32 },
      T('计划项', { size: 'lg', weight: 600 }),
      showDiff() ? T(diffSummary(items()), { size: 'sm', color: 'muted-foreground', name: 'Diff summary' }) : null,
      spacer(),
      S.readonly ? null : btn('Secondary', '新增计划项', S.offline ? 'Disabled' : 'Default'),
    ),
    Frame({ name: 'Items', flex: 'col', gap: 6, w: 'fill', h: 'hug' }, items().map(planItem)),
  )
}

// ---------- 审阅面板 ----------
const sectionTitle = (text) => T(text, { size: 'sm', weight: 600, color: 'muted-foreground', name: 'Group title' })

function conflicts() {
  const list = conflictList()
  return card(
    'Conflict report',
    { gap: 12, stroke: col('page-day-border') },
    // conflictBadge：[Tone, Label] 覆盖徽标（过期草稿不暗示仍可处理后发布）
    row('Header', { gap: 8 }, T('排程冲突', { size: 'lg', weight: 600 }), spacer(), S.conflictBadge ? badge(...S.conflictBadge) : list.length ? badge('Warning', `${list.length} 项未解决`) : badge('Success', '没有冲突')),
    list.length
      ? list.map((c) =>
          Frame(
            { name: 'Conflict', flex: 'col', gap: 6, w: 'fill', h: 'hug', px: 12, py: 10, rounded: rad('md'), bg: col('warning-soft') },
            row('Type', { gap: 6 }, Icon('triangle-alert', 14, 'warning'), T(c.type, { size: 'sm', weight: 500, color: 'warning', name: 'Type' }), spacer(), c.at ? T(c.at, { size: 'xs', color: 'warning', name: 'At' }) : null),
            T(c.detail, { size: 'sm', color: 'foreground-soft', w: 'fill', name: 'Detail' }),
            btn('Link', '定位到计划项'),
          ),
        )
      : row('Resolved', { gap: 8 }, Icon('circle-check', 16, 'success-foreground'), T('当前没有排程冲突，可以发布', { size: 'sm', color: 'foreground-soft', name: 'Text' })),
    T(S.conflictNote ?? '冲突未解决时不能发布；发布时按最新业务状态重新校验。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Note' }),
  )
}

function reasons() {
  // 容量是 AI 写入理由时持久化的快照（02 Q5.1），不随之后的 Web 编辑重算；标题按快照来源写「AI 更新时 / AI 生成时」（ticket 29 用户决定）
  const r = {
    source: '来自 AI 更新 · 11月16日 22:35',
    capacityTitle: '容量（AI 更新时）',
    capacityNote: 'AI 写入理由时保存的数字，之后的修改不重新计算；当前排程见「排程冲突」。',
    capacity: [['任务类可分配', '8 小时 30 分'], ['已安排', '6 小时 30 分'], ['剩余', '2 小时']],
    unscheduled: UNSCHEDULED,
    ...S.reasons,
  }
  return card(
    'AI reasons',
    { gap: 12, stroke: col('page-day-border') },
    Frame(
      { name: 'Header', flex: 'col', gap: 2, w: 'fill', h: 'hug' },
      row('Title row', { gap: 8 }, T('AI 取舍理由', { size: 'lg', weight: 600 }), spacer(), row('Readonly', { gap: 4, w: 'hug' }, Icon('lock', 12, 'muted-foreground'), T('只读', { size: 'xs', color: 'muted-foreground' }))),
      T(r.source, { size: 'xs', color: 'muted-foreground', name: 'Source' }),
    ),
    divider(),
    Frame(
      { name: 'Capacity', flex: 'col', gap: 8, w: 'fill', h: 'hug' },
      sectionTitle(r.capacityTitle),
      T(r.capacityNote, { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Capacity note' }),
      Frame(
        { name: 'Capacity box', flex: 'row', w: 'fill', h: 'hug', bg: col('muted'), rounded: rad('md') },
        r.capacity.map(([l, v], i) =>
          Frame({ name: `Stat/${l}`, flex: 'col', gap: 2, w: 'fill', h: 'hug', px: 12, py: 10, strokeWeights: i ? { top: 0, right: 0, bottom: 0, left: 1 } : undefined, stroke: i ? col('border') : undefined }, T(l, { size: 'xs', color: 'muted-foreground', name: 'Label' }), T(v, { size: 'base', weight: 600, name: 'Value' })),
        ),
      ),
    ),
    divider(),
    Frame(
      { name: 'Unscheduled', flex: 'col', gap: 10, w: 'fill', h: 'hug' },
      row('Title', { gap: 6 }, sectionTitle('未安排的任务'), T(String(r.unscheduled.length), { size: 'sm', color: 'muted-foreground', name: 'Count' })),
      r.unscheduled.map(([task, why]) => Frame({ name: 'Task', flex: 'col', gap: 2, w: 'fill', h: 'hug' }, T(task, { size: 'sm', weight: 500, name: 'Task' }), T(why, { size: 'sm', color: 'foreground-soft', w: 'fill', name: 'Why' }))),
    ),
    divider(),
    T('各计划项的安排理由显示在计划项下方；用户新增的计划项没有 AI 理由。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Note' }),
  )
}

// ---------- 画板 ----------
// st：diff（显示差异，默认打开；关闭时只隐藏差异标记、原值与删除项，不改变草稿数据）。
// 状态变体（ticket 29）另用：diffAvailable（false 为草稿从未被 AI 更新，不显示差异开关）、items、conflicts、conflictNote、blocker、
// badge（[Tone, Label]，null 时用 badgeNode）、date、revision、save（null 为不显示保存状态）、savePending、readonly（过期草稿）、offline、connection、
// actions、summary、banner、schedule（null 为作息未配置）、reasons、timelineNode、planList、aside、overlay
export function dayDraft({ width, height, name, st = {} }) {
  S = { diff: true, diffAvailable: true, ...st }
  const cur = current(items())
  const tl = S.timelineNode ?? timeline({ items: cur, schedule: S.schedule === null ? [] : S.schedule ?? SCHEDULE, now: null, unconfigured: S.schedule === null })
  const page = Frame(
    { name, flex: 'col', w: width, h: height ?? 'hug', bg: col('page-day-background'), overflow: height ? 'hidden' : undefined },
    Inst('Shell/TopBar', { Page: 'day', Connection: S.connection ?? 'Connected', GoalCount: 'Shown', w: 'fill' }),
    Frame(
      { name: 'Body', flex: 'col', gap: 16, w: 'fill', h: 'hug', px: 32, pt: 16, pb: 24 },
      toolbar(),
      S.banner ?? null,
      Frame(
        { name: 'Workspace', flex: 'row', items: 'start', gap: 20, w: 'fill', h: 'hug' },
        Frame({ name: 'Plan area', flex: 'row', items: 'start', gap: 16, w: 'fill', h: 'hug' }, tl, Frame({ name: 'Lists', flex: 'col', gap: 16, w: 'fill', h: 'hug' }, planList())),
        Frame({ name: 'Aside', flex: 'col', gap: 16, w: 430, h: 'hug' }, S.aside ?? [conflicts(), reasons()]),
      ),
    ),
    S.overlay ? overlay(width, height, S.overlay) : null,
  )
  S = {}
  return page
}

export const DAY_DRAFT_ARTBOARDS = [
  { name: 'day-draft / 1440×900', width: 1440, x: 0, y: 0, jsx: () => dayDraft({ width: 1440, height: 900, name: 'day-draft / 1440×900' }) },
  { name: 'day-draft / 1366×768', width: 1366, x: 1600, y: 0, jsx: () => dayDraft({ width: 1366, height: 768, name: 'day-draft / 1366×768' }) },
  { name: 'day-draft / 1440 / 全高', width: 1440, x: 3126, y: 0, jsx: () => dayDraft({ width: 1440, name: 'day-draft / 1440 / 全高' }) },
  { name: 'day-draft / 1366 / 全高', width: 1366, x: 4726, y: 0, jsx: () => dayDraft({ width: 1366, name: 'day-draft / 1366 / 全高' }) },
]
