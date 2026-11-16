// day-draft 页面画板（day-draft 设计 ticket 27）。版面沿用 day-plan：全宽日期工具栏 + 三栏工作区
// （时间轴 128 | 16 | 计划项 | 20 | 右栏 430）；右栏为审阅面板（排程冲突报告、AI 取舍理由），不是选中计划项详情。
// 示例场景：2026-11-16 周一 22:40 审阅 11-17 周二的草稿。修订：r1 AI 生成 → r2 Web 修改 → r3 AI 更新（Plan Tomorrow 整份替换）
// → r4 Web 把第 5 项提前 10 分钟，产生「缺少必要休息」。差异基准为最近一次 AI 更新之前的修订（r2），当前为 r4（用户决定）。
// 颜色分工沿用 day-plan：类别色只表示活动标签；修订差异用 Diff/Marker 的图标与文字；排程冲突用 Alert/Inline；四者互不覆盖。
import { Frame, T, Icon, col, rad, Inst } from './lib.mjs'
import { card, row, spacer, divider, btn, badge } from './page.mjs'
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
const ITEMS = [
  { id: 1, start: 8.5, end: 9 + 20 / 60, time: '08:30–09:20', dur: '50 分钟', cat: '复习', review: '复习 · 第 1 轮', title: 'Redis 持久化', reason: '第 1 轮于 11月17日 到期。' },
  { id: 2, start: 9.5, end: 11, time: '09:30–11:00', dur: '1 小时 30 分', cat: '实践', title: '实现订单查询接口', goal: 'Java 后端 · 项目实践', diff: ['Moved', 'AI'], was: '09:00–10:30', reason: '接续已完成的订单接口，放在上午实践时段。' },
  { id: 3, start: 11 + 10 / 60, end: 12, time: '11:10–12:00', dur: '50 分钟', cat: '学习', title: '刷 MySQL 面试题', goal: 'Java 后端 · 面试准备', reason: '11月16日 估计进度 40%，执行位置「讲到 MVCC」，处置意愿为继续。' },
  { id: 4, start: 13.5, end: 14.5, time: '13:30–14:30', dur: '1 小时', cat: '实践', title: 'Docker 入门：网络与数据卷', goal: 'DevOps', diff: ['Added', 'AI'], reason: '接续 11月16日 的镜像与容器。' },
  { id: 5, start: 14.5, end: 15 + 20 / 60, time: '14:30–15:20', dur: '50 分钟', cat: '实践', title: '编写订单服务单元测试', goal: 'Java 后端 · 项目实践', diff: ['Moved', 'Web'], was: '14:40–15:30', conflict: '排程冲突：缺少必要休息（与上一项间隔 0 分钟）', reason: '订单服务里程碑临近，优先安排测试。' },
  { id: 6, start: 15.5, end: 16 + 20 / 60, time: '15:30–16:20', dur: '50 分钟', cat: '学习', title: '阅读《高性能 MySQL》第 6 章', goal: 'Java 后端 · 面试准备', diff: ['Removed', 'AI'], removed: true },
  { id: 7, start: 19, end: 20.5, time: '19:00–20:30', dur: '1 小时 30 分', cat: '学习', title: '算法练习：二叉树遍历', goal: 'Java 后端 · 面试准备', diff: ['Changed', 'AI'], changed: ['关联任务', '算法练习：链表'], reason: '链表练习已于 11月16日 完成，延续本周算法计划。' },
]
const CURRENT = ITEMS.filter((it) => !it.removed)
// 界面不显示内部修订序号（Web 每次自动暂存都生成修订，序号增长快、对审阅没有意义；用户决定）
const DIFF_SUMMARY = '与 AI 更新前相比：新增 1 · 删除 1 · 移动 2 · 字段变化 1'

const UNSCHEDULED = [
  ['阅读《高性能 MySQL》第 6 章', '依赖不满足：需先完成「刷 MySQL 面试题」。'],
  ['Kubernetes 基础概念', '规则限制：DevOps 每周不超过 4 小时，本周已安排 3 小时 20 分。'],
]

const bg = (cat) => col(`label-${CATEGORY[cat]}`)
const metaText = (it) => [it.goal, it.cat].filter(Boolean).join(' · ')
const DIFF_LABEL = { Added: '新增', Removed: '删除', Moved: '移动', Changed: '字段变化' }

// 当前画板的状态参数
let S = {}

// ---------- 日期工具栏 ----------
// 第一行：日期与「草稿」标识、日期切换（11-17 不是今天，「今天」为 Default）、显示差异、拒绝、发布；第二行：修订与暂存状态、发布阻断原因
function toolbar() {
  const blocked = CURRENT.filter((it) => it.conflict).length
  return Frame(
    { name: 'Date toolbar', flex: 'col', gap: 14, w: 'fill', h: 'hug', pt: 2, pb: 2 },
    row(
      'Toolbar main',
      { gap: 20, items: 'end' },
      dateHeading('17日', '星期二', badge('Neutral', '草稿 · 待审核', 'Soft', 'Md')),
      dateNav('Default'),
      spacer(),
      row(
        'Page actions',
        { gap: 12, w: 'hug' },
        Inst('Switch', { Checked: S.diff ? 'True' : 'False', State: 'Default', Label: '显示差异' }),
        Frame({ name: 'Separator', w: 1, h: 20, bg: col('border-strong') }),
        btn('Danger', '拒绝草稿'),
        btn('Primary', '发布为正式计划', blocked ? 'Disabled' : 'Default'),
      ),
    ),
    row(
      'Summary',
      { gap: 12 },
      // 时间与来源取自最近一次 AI 修订（r3）及其后是否有 Web 修订（r4）
      T('AI 更新于 11月16日 22:35 · 之后有 Web 修改', { size: 'sm', color: 'foreground-soft', name: 'Revision' }),
      sep(),
      T(`共 ${CURRENT.length} 项`, { size: 'sm', color: 'foreground-soft', name: 'Total' }),
      sep(),
      Inst('Status/Save', { State: 'Saved' }),
      spacer(),
      blocked ? row('Publish blocker', { gap: 6, w: 'hug' }, Icon('triangle-alert', 14, 'warning'), T(`存在 ${blocked} 项排程冲突，解决后才能发布`, { size: 'sm', color: 'warning', name: 'Text' })) : null,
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
    S.diff && it.diff ? Inst('Diff/Marker', { Kind: it.diff[0], Label: `${DIFF_LABEL[it.diff[0]]} · ${it.diff[1]}` }) : null,
  )
}

function timeCell(it, struck) {
  return Frame(
    { name: 'Time', flex: 'col', gap: 0, w: 92, h: 'hug' },
    T(it.time, { size: 'base', weight: 500, color: struck ? 'muted-foreground' : 'foreground', textDecoration: struck ? 'strikethrough' : undefined, name: 'Range' }),
    T(it.dur, { size: 'xs', color: 'muted-foreground', name: 'Duration' }),
    S.diff && it.was ? T(it.was, { size: 'xs', color: 'muted-foreground', textDecoration: 'strikethrough', name: 'Was' }) : null,
  )
}

function planItem(it) {
  if (it.removed) {
    if (!S.diff) return null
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
          S.diff && it.changed
            ? row('Changed', { gap: 6 }, T(`原${it.changed[0]}`, { size: 'xs', color: 'muted-foreground', name: 'Field' }), T(it.changed[1], { size: 'xs', color: 'muted-foreground', textDecoration: 'strikethrough', name: 'Was' }))
            : null,
          // 用户手动添加的计划项没有 AI 理由，不显示这一行（02 Q5）
          it.reason ? T(`AI 理由：${it.reason}`, { size: 'xs', color: 'foreground-soft', w: 'fill', name: 'Reason' }) : null,
        ),
        diffCell(it),
        row(
          'Action',
          { gap: 4, w: ACTION_W, justify: 'end' },
          Inst('IconButton', { Icon: 'Pencil', Variant: 'Plain', State: 'Default' }),
          Inst('IconButton', { Icon: 'Trash', Variant: 'Plain', State: 'Default' }),
        ),
      ),
      it.conflict ? Frame({ name: 'Conflict', flex: 'row', w: 'fill', h: 'hug', pl: 104 }, Inst('Alert/Inline', { Tone: 'Warning', Text: it.conflict })) : null,
    ),
  )
}

function planList() {
  return card(
    'Plan items',
    { gap: 8, px: 12, pb: 12, stroke: col('page-day-border') },
    row(
      'List header',
      { gap: 12, pl: 4, h: 32 },
      T('计划项', { size: 'lg', weight: 600 }),
      S.diff ? T(DIFF_SUMMARY, { size: 'sm', color: 'muted-foreground', name: 'Diff summary' }) : null,
      spacer(),
      btn('Secondary', '新增计划项'),
    ),
    Frame({ name: 'Items', flex: 'col', gap: 6, w: 'fill', h: 'hug' }, ITEMS.map(planItem)),
  )
}

// ---------- 审阅面板 ----------
const sectionTitle = (text) => T(text, { size: 'sm', weight: 600, color: 'muted-foreground', name: 'Group title' })

function conflicts() {
  const list = CURRENT.filter((it) => it.conflict)
  return card(
    'Conflict report',
    { gap: 12, stroke: col('page-day-border') },
    row('Header', { gap: 8 }, T('排程冲突', { size: 'lg', weight: 600 }), spacer(), badge('Warning', `${list.length} 项未解决`)),
    Frame(
      { name: 'Conflict', flex: 'col', gap: 6, w: 'fill', h: 'hug', px: 12, py: 10, rounded: rad('md'), bg: col('warning-soft') },
      row('Type', { gap: 6 }, Icon('triangle-alert', 14, 'warning'), T('缺少必要休息', { size: 'sm', weight: 500, color: 'warning', name: 'Type' }), spacer(), T('14:30', { size: 'xs', color: 'warning', name: 'At' })),
      T('「Docker 入门：网络与数据卷」13:30–14:30 与「编写订单服务单元测试」14:30–15:20 之间间隔 0 分钟，至少需要休息 10 分钟。', { size: 'sm', color: 'foreground-soft', w: 'fill', name: 'Detail' }),
      btn('Link', '定位到计划项'),
    ),
    T('冲突未解决时不能发布；发布时按最新业务状态重新校验。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Note' }),
  )
}

function reasons() {
  return card(
    'AI reasons',
    { gap: 12, stroke: col('page-day-border') },
    Frame(
      { name: 'Header', flex: 'col', gap: 2, w: 'fill', h: 'hug' },
      row('Title row', { gap: 8 }, T('AI 取舍理由', { size: 'lg', weight: 600 }), spacer(), row('Readonly', { gap: 4, w: 'hug' }, Icon('lock', 12, 'muted-foreground'), T('只读', { size: 'xs', color: 'muted-foreground' }))),
      T('来自 AI 更新 · 11月16日 22:35', { size: 'xs', color: 'muted-foreground', name: 'Source' }),
    ),
    divider(),
    Frame(
      { name: 'Capacity', flex: 'col', gap: 8, w: 'fill', h: 'hug' },
      sectionTitle('容量'),
      Frame(
        { name: 'Capacity box', flex: 'row', w: 'fill', h: 'hug', bg: col('muted'), rounded: rad('md') },
        [['任务类可分配', '8 小时 30 分'], ['已安排', '6 小时 30 分'], ['剩余', '2 小时']].map(([l, v], i) =>
          Frame({ name: `Stat/${l}`, flex: 'col', gap: 2, w: 'fill', h: 'hug', px: 12, py: 10, strokeWeights: i ? { top: 0, right: 0, bottom: 0, left: 1 } : undefined, stroke: i ? col('border') : undefined }, T(l, { size: 'xs', color: 'muted-foreground', name: 'Label' }), T(v, { size: 'base', weight: 600, name: 'Value' })),
        ),
      ),
    ),
    divider(),
    Frame(
      { name: 'Unscheduled', flex: 'col', gap: 10, w: 'fill', h: 'hug' },
      row('Title', { gap: 6 }, sectionTitle('未安排的任务'), T(String(UNSCHEDULED.length), { size: 'sm', color: 'muted-foreground', name: 'Count' })),
      UNSCHEDULED.map(([task, why]) => Frame({ name: 'Task', flex: 'col', gap: 2, w: 'fill', h: 'hug' }, T(task, { size: 'sm', weight: 500, name: 'Task' }), T(why, { size: 'sm', color: 'foreground-soft', w: 'fill', name: 'Why' }))),
    ),
    divider(),
    T('各计划项的安排理由显示在计划项下方；用户新增的计划项没有 AI 理由。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Note' }),
  )
}

// ---------- 画板 ----------
// st：diff（显示差异，默认打开；关闭时只隐藏差异标记、原值与删除项，不改变草稿数据）
export function dayDraft({ width, height, name, st = {} }) {
  S = { diff: true, ...st }
  const page = Frame(
    { name, flex: 'col', w: width, h: height ?? 'hug', bg: col('page-day-background'), overflow: height ? 'hidden' : undefined },
    Inst('Shell/TopBar', { Page: 'day', Connection: 'Connected', GoalCount: 'Shown', w: 'fill' }),
    Frame(
      { name: 'Body', flex: 'col', gap: 16, w: 'fill', h: 'hug', px: 32, pt: 16, pb: 24 },
      toolbar(),
      Frame(
        { name: 'Workspace', flex: 'row', items: 'start', gap: 20, w: 'fill', h: 'hug' },
        Frame({ name: 'Plan area', flex: 'row', items: 'start', gap: 16, w: 'fill', h: 'hug' }, timeline({ items: CURRENT, schedule: SCHEDULE, now: null }), Frame({ name: 'Lists', flex: 'col', gap: 16, w: 'fill', h: 'hug' }, planList())),
        Frame({ name: 'Aside', flex: 'col', gap: 16, w: 430, h: 'hug' }, conflicts(), reasons()),
      ),
    ),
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
