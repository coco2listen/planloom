// task-list 页面画板（task-list 设计 ticket 34）。单栏：页头 → 横向筛选栏 → 任务列表，列表为主栏，没有吸附的侧栏（页面布局与滚动规范）。
// 用户决定：任务平铺，子任务在名称下方显示父任务；轻量表格式连续列表，整行可点击整页进入 task-detail，不加行内操作、批量操作与选择框；
// 类型标签复用类别配色，整行不填类别底色。默认筛选「状态：待办、已暂停」以可移除的筛选标签显示；默认排序为期限从近到远、无期限在后，
// 期限相同按优先级从高到低，最后按任务 ID 保证稳定（只作稳定依据，不代表创建先后）；其他排序方式中缺少该字段的任务排在最后。「不可排程」只标在后端判定为不可排程的待办任务上（05 Q15）。
// 列表与筛选栏的写法供 goal-list（ticket 35）复用。示例数据见 ticket 34 Comments：与 day-plan、task-detail 已有的任务一致，其余为示例（不是需求事实）。
import { Frame, T, Inst, Icon, col, rad, hex, dv } from './lib.mjs'
import { row, divider, btn, badge, alert, overlay, dialog } from './page.mjs'
import { CATEGORY } from './components.mjs'
import { TOOLTIP_H } from './day-plan.mjs'
import { input, formFooter, pair, sk } from './day-plan-variants.mjs'
import { formField } from './variants.mjs'

// ---------- 列表与筛选栏（goal-list 复用）----------
// 筛选按钮：未生效为「维度 ▾」，生效为「维度：值 ▾ ×」；排序为无边框的「排序：方式 ▾」
export const filter = (Label, active = false, State = 'Default', name) => Inst('Filter/Button', { Kind: 'Filter', Active: active ? 'True' : 'False', State, Label, name })
export const sortButton = (Label, State = 'Default', name) => Inst('Filter/Button', { Kind: 'Sort', Active: 'False', State, Label, name })

// 名称搜索（2026-11-17 审查优化批次 2 用户决定）：按名称子串匹配（拉丁字母不区分大小写），与结构化筛选叠加取交集；
// 搜索词即输入框内容，不另显示为筛选标签；输入框的 × 只清搜索词，「清除筛选」连搜索词一起清（排序保留）；断连时与筛选一同禁用。
// 占位文字用 muted-foreground（辅助文字语义）；subtle-foreground 按令牌语义只用于禁用文字。
export const SEARCH_W = 220
export function searchBox(st = {}) {
  const value = st.search ?? ''
  const off = st.offline
  const focus = st.searchFocus && !off
  return Frame(
    {
      name: 'Search', flex: 'row', items: 'center', gap: 8, w: SEARCH_W, h: 32, px: 10, rounded: rad('md'),
      bg: off ? col('disabled') : col('card'), stroke: focus ? col('primary') : col('border-strong'),
      strokes: focus ? [{ color: hex('ring'), weight: 2, align: 'outside' }] : undefined,
    },
    Icon('search', 16, off ? 'subtle-foreground' : 'muted-foreground'),
    T(value || '搜索名称', { size: 'base', color: off || !value ? (off ? 'subtle-foreground' : 'muted-foreground') : 'foreground', name: 'Value', w: 'fill' }),
    value && !off ? Icon('x', 16, 'muted-foreground') : null,
  )
}

// 筛选栏：左侧为搜索、各维度与清除，右侧为结果数量与排序；空间不足时左侧自然换行，不缩小字号
export function filterBar({ filters, extra = [], clear = true, count, sort, search }) {
  return row(
    'Filter bar',
    { gap: 16, items: 'start' },
    Frame({ name: 'Filters', flex: 'row', wrap: true, gap: 8, rowGap: 8, items: 'center', w: 'fill', h: 'hug' }, search, filters, extra, clear ? btn('Link', '清除筛选', clear === 'Disabled' ? 'Disabled' : 'Default') : null),
    row('Result', { gap: 12, w: 'hug', h: 32 }, T(count, { size: 'sm', color: 'muted-foreground', name: 'Count' }), sort),
  )
}

// 表格式列表：columns 为 [列名, 宽度]，宽度 'fill' 为名称列；行内单元格与表头按同一宽度排列，行间用分隔线
export const LIST_GAP = 16
const cell = (name, w, ...kids) => Frame({ name: `Cell/${name}`, flex: 'col', gap: dv('spacing/micro'), w, h: 'hug', justify: 'center' }, ...kids)
export function listTable(name, columns, rows) {
  const head = row('List head', { gap: LIST_GAP, h: 36, px: 16 }, columns.map(([label, w]) => Frame({ name: `Head/${label}`, flex: 'row', items: 'center', w, h: 'hug' }, T(label, { size: 'xs', weight: 500, color: 'muted-foreground', name: 'Label' }))))
  return Frame(
    { name, flex: 'col', w: 'fill', h: 'hug', bg: col('card'), stroke: col('border'), rounded: rad('lg'), overflow: 'hidden' },
    head,
    rows.flatMap((r) => [divider(), row(`Row/${r.name}`, { gap: LIST_GAP, px: 16, py: 9, items: 'center', ...r.p }, r.cells.map((kids, i) => cell(columns[i][0], columns[i][1], kids)))]),
  )
}
export const line = (text, o = {}) => T(text, { size: 'sm', color: 'foreground-soft', name: 'Value', ...o })
export const sub = (text, color = 'muted-foreground') => T(text, { size: 'xs', color, name: 'Caption' })

// ---------- 示例数据（业务日期 2026-11-16，与 day-plan 默认页面同日）----------
// 行：[名称, 父任务, 状态, 开始情况, 目标归属, 类型, 优先级, 期限, 期限说明, 本身累计, 预计, 不可排程原因]
// 期限说明按当前业务日期计算（ADR 0001）：今日到期、已逾期 N 天、还有 N 天；无期限不参与逾期判断。本身累计只计已结束的有效执行时段，没有时为「未记录耗时」
// 目标归属的第一项为首条归属，其余写入第二行「另 N 个」；子任务沿用根任务归属（05 Q2.3）；独立任务不归属任何目标（05 Q7）
const MYSQL_GOALS = ['Java 后端 · 面试准备', '数据库专项']
const TASKS = [
  ['编写订单服务单元测试', null, 'todo', '未开始', ['Java 后端 · 项目实践'], '实践', '高', '11月14日', ['已逾期 2 天', 'warning'], null, '3 小时'],
  ['整理面试笔记', null, 'todo', '未开始', ['Java 后端 · 面试准备'], '学习', '中', '11月16日', ['今日到期', 'foreground-soft'], null, '40 分钟'],
  ['订单服务接口文档', null, 'todo', '已开始', ['Java 后端 · 项目实践'], '实践', '中', '11月18日', ['还有 2 天'], '1 小时', '2 小时'],
  ['算法练习：二叉树遍历', null, 'todo', '未开始', ['Java 后端 · 面试准备'], '学习', '中', '11月20日', ['还有 4 天'], null, '1 小时 30 分'],
  ['复习 Java 集合框架', null, 'todo', '未开始', ['Java 后端 · 面试准备'], '复习', '中', '11月22日', ['还有 6 天'], null, '1 小时'],
  ['事务、锁与 MVCC（第 16–35 题）', '刷 MySQL 面试题', 'todo', '未开始', MYSQL_GOALS, '学习', '高', '11月25日', ['还有 9 天'], null, '2 小时'],
  ['刷 MySQL 面试题', null, 'todo', '已开始', MYSQL_GOALS, '学习', '高', '11月30日', ['还有 14 天'], '2 小时 50 分', '6 小时'],
  ['SQL 优化与执行计划（第 36–50 题）', '刷 MySQL 面试题', 'todo', '未开始', MYSQL_GOALS, '学习', '高', '11月30日', ['还有 14 天'], null, '1 小时 30 分'],
  ['阅读《高性能 MySQL》第 6 章', null, 'todo', '未开始', ['数据库专项'], '学习', '中', '12月5日', ['还有 19 天'], null, '3 小时'],
  ['Spring Boot 自动配置原理', null, 'todo', '未开始', ['Java 后端 · 面试准备'], '学习', '低', '12月10日', ['还有 24 天'], null, '2 小时'],
  ['准备简历与投递清单', null, 'todo', '未开始', ['Java 后端 · 求职冲刺'], '规划', '中', '12月20日', ['还有 34 天'], null, '4 小时', '归属阶段「求职冲刺」未开始，没有有效的归属路径'],
  ['Docker 入门：镜像与容器', null, 'todo', '已开始', ['DevOps'], '实践', '中', null, null, '6 小时 40 分', '10 小时'],
  ['学习 Kubernetes 基础', null, 'paused', '已开始', ['DevOps'], '学习', '低', null, null, '1 小时 30 分', '8 小时'],
  ['整理电脑文件', null, 'todo', '未开始', [], '工作', '低', null, null, null, '1 小时'],
]

// 状态徽标：列表类页面用 Soft，详情页页头保留 Solid，色调语义与 task-detail 相同（状态徽标规范，ticket 34 用户决定）
const STATUS = { todo: ['Info', '待办'], paused: ['Warning', '已暂停'], completed: ['Success', '已完成'], cancelled: ['Neutral', '已取消'] }
// 优先级只用字重与文字颜色区分，不加徽标与图标（列表中逾期与不可排程已用琥珀色）：高 Semibold、中 Regular 正文色、低 Regular 辅助灰（对白底 16.1:1、16.1:1、5.8:1）
const PRIORITY = { 高: ['foreground', 600], 中: ['foreground', 400], 低: ['muted-foreground', 400] }

// 列宽：名称列占剩余宽度（1440 下 572，1366 下 498）
export const TASK_COLUMNS = [['任务', 'fill'], ['状态 / 开始', 88], ['目标归属', 220], ['类型', 72], ['优先级', 56], ['期限', 112], ['本身累计 / 预计', 128]]

// x：变体用的附加状态（pending 有待确认变更标记；archived 已归档徽标；tip 为「不可排程」说明的 hover / focus；p 为行的状态外观）
function taskRow([name, parent, status, started, goals, cat, priority, due, dueNote, spent, estimate, unschedulable, x = {}]) {
  const [tone, label] = STATUS[status]
  const [pColor, pWeight] = PRIORITY[priority]
  return {
    name,
    p: x.p,
    cells: [
      [
        // ticket 54 G11：有待确认变更（TaskListItemVO.hasPendingChange）为名称后的 Warning Soft 标记，同 goal-list
        row('Name line', { gap: 8 }, T(name, { size: 'base', weight: 500, name: 'Name' }), x.pending ? badge('Warning', '有待确认变更') : null, unschedulable ? (x.tip ? unschedulableTip(unschedulable, x.tip) : badge('Warning', '不可排程')) : null, x.archived ? badge('Neutral', '已归档') : null),
        parent ? sub(`父任务：${parent}`) : null,
      ],
      [badge(tone, label), sub(started)],
      goals.length ? [line(goals[0]), goals.length > 1 ? sub(`另 ${goals.length - 1} 个：${goals.slice(1).join('、')}`) : null] : [line('独立任务', { color: 'muted-foreground' })],
      [Inst('Tag/Category', { Category: CATEGORY[cat] })],
      [line(priority, { color: pColor, weight: pWeight })],
      due ? [line(due), dueNote ? sub(dueNote[0], dueNote[1]) : null] : [line('无期限', { color: 'muted-foreground' })],
      [spent ? line(spent) : line('未记录耗时', { color: 'muted-foreground' }), sub(estimate ? `预计 ${estimate}` : '未填写预计')],
    ],
  }
}

// 「不可排程」说明（05 Q15）：悬停或键盘聚焦徽标时显示后端给出的实际原因；徽标单独可聚焦（整行是进入详情的链接，徽标不嵌套在链接内）
// 说明放在徽标上方 4px，左缘对齐徽标，向上叠在上一行之上；Tooltip 的外观沿用 Components 页
function unschedulableTip(reason, how) {
  const tip = Inst('Tooltip', { State: 'Default', Title: '不可排程', Meta: reason, name: 'Tooltip', position: 'absolute', x: 0, y: -(TOOLTIP_H + 4) })
  const ring = how === 'focus' ? [{ color: hex('ring'), weight: 2, align: 'outside' }] : undefined
  return Frame({ name: 'Unschedulable', flex: 'row', items: 'center', w: 'hug', h: 'hug', rounded: rad('full'), strokes: ring }, badge('Warning', '不可排程'), tip)
}

function header(st = {}) {
  return row(
    'List page header',
    { gap: 16, pl: 4, items: 'end' },
    Frame(
      { name: 'Title', flex: 'col', gap: 4, w: 'fill', h: 'hug' },
      T('任务', { size: '3xl', weight: 600, name: 'Page title' }),
      T('目标归属、子任务与依赖由 Goal Planning 对话维护；这里可以新建不归属目标的独立任务。', { size: 'sm', color: 'muted-foreground', name: 'Page note' }),
    ),
    btn('Primary', '新建独立任务', st.offline ? 'Disabled' : 'Default'),
  )
}

// 筛选栏内容：f 为各维度的「维度：值」，没有的维度显示为未生效；open 为浮层打开的维度（按钮为 Focus 并命名，供构建实测浮层位置）
const DIMS = ['目标', '类型', '优先级', '期限', '状态', '开始情况']
const DEFAULT_F = { 状态: '待办、已暂停' }
// archivedIdle：开关打开但状态筛选不含已完成、已取消时，开关旁显示说明（归档只适用于已完成或已取消的任务，05 Q3.5；不自动修改状态筛选）
function filters({ f = DEFAULT_F, open, offline, archived = false, archivedIdle = false } = {}) {
  const off = offline ? 'Disabled' : undefined
  return [
    ...DIMS.map((d) => (f[d] ? filter(`${d}：${f[d]}`, true, off ?? (open === d ? 'Focus' : 'Default'), open === d ? `Filter/${d}` : undefined) : filter(d, false, off ?? (open === d ? 'Focus' : 'Default'), open === d ? `Filter/${d}` : undefined))),
    Inst('Switch', { Checked: archived ? 'True' : 'False', State: offline ? 'Disabled' : 'Default', Label: '包含已归档' }),
    archivedIdle ? T('当前状态筛选不含已完成、已取消，没有可显示的已归档任务', { size: 'xs', color: 'muted-foreground', name: 'Archived note' }) : null,
  ]
}
const FILTERS = () => filters()

export function taskList({ width, height, name, st = {} }) {
  const tasks = st.tasks ?? TASKS
  return Frame(
    { name, flex: 'col', w: width, h: height ?? 'hug', bg: col('background'), overflow: height ? 'hidden' : undefined },
    Inst('Shell/TopBar', { Page: 'tasks', Connection: st.connection ?? 'Connected', GoalCount: 'Shown', ...(st.taskCount ? { TaskCount: 'Shown' } : {}), w: 'fill' }),
    Frame(
      { name: 'Body', flex: 'col', gap: 16, w: 'fill', h: 'hug', px: 32, pt: 12, pb: 24 },
      header(st),
      Frame(
        { name: 'Main column', flex: 'col', gap: 12, w: 'fill', h: 'hug' },
        st.banner,
        filterBar({
          search: searchBox(st),
          filters: st.filters ? filters(st.filters) : FILTERS(),
          clear: st.clear ?? (st.offline ? 'Disabled' : true),
          count: st.count ?? `共 ${tasks.length} 项`,
          sort: sortButton(st.sortLabel ?? '排序：期限（近到远）', st.offline ? 'Disabled' : st.sortOpen ? 'Focus' : 'Default', st.sortOpen ? 'Sort' : undefined),
        }),
        st.table ?? listTable('Task list', TASK_COLUMNS, tasks.map(taskRow)),
      ),
    ),
    st.toast ? Frame({ name: 'Toast layer', position: 'absolute', x: 0, y: 64, w: width, h: 40, flex: 'row', justify: 'center' }, st.toast) : null,
    st.popover ? Frame({ name: 'Popover layer', position: 'absolute', x: st.popover.x, y: FILTER_TOP + 32 + POPOVER_GAP, w: 'hug', h: 'hug', flex: 'col' }, st.popover.content) : null,
    st.overlay ? overlay(width, height, st.overlay) : null,
  )
}

export const TASK_LIST_ARTBOARDS = [
  { name: 'task-list / 1440×900', width: 1440, x: 0, y: 0, jsx: () => taskList({ width: 1440, height: 900, name: 'task-list / 1440×900' }) },
  { name: 'task-list / 1366×768', width: 1366, x: 1600, y: 0, jsx: () => taskList({ width: 1366, height: 768, name: 'task-list / 1366×768' }) },
  { name: 'task-list / 1366 / 全高', width: 1366, x: 3126, y: 0, jsx: () => taskList({ width: 1366, name: 'task-list / 1366 / 全高' }) },
]

// ---------- 状态变体（ticket 34 检查点 1 后用户决定在本 ticket 内完成）----------
// 筛选栏按钮顶端在默认版面中的 y（顶部导航 56 + 页头），浮层在触发按钮下方 POPOVER_GAP；构建实测核对两者
export const FILTER_TOP = 140
export const POPOVER_GAP = 4
const OPTION_W = 228

// 浮层：Menu/Option 选项（Multi 复选、Single 单选）；extra 为选项下方的附加内容（自定义区间、说明）
const option = (Kind, Label, checked = false, State = 'Default') => Inst('Menu/Option', { Kind, Checked: checked ? 'True' : 'False', State, Label, w: 'fill' })
export function optionsBox(name, kind, items, ...extra) {
  return Frame(
    { name: `Popover/${name}`, flex: 'col', gap: 0, w: OPTION_W, h: 'hug', p: 4, bg: col('card'), stroke: col('border'), rounded: rad('md') },
    items.map(([label, on, st]) => option(kind, label, on, st)),
    extra.length ? [Frame({ name: 'Spacer', w: 'fill', h: 4 }), divider(), Frame({ name: 'Extra', flex: 'col', gap: 8, w: 'fill', h: 'hug', px: 8, pt: 8, pb: 4 }, extra)] : null,
  )
}
const caption = (text) => T(text, { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Caption' })

// 各维度的选项。目标含「不归属任何目标」；类型为任务类活动标签（停用的标签不列出）；期限与开始情况为单选
const GOAL_OPTIONS = (on = []) => [['Java 后端', on.includes('Java 后端')], ['数据库专项', on.includes('数据库专项')], ['DevOps', on.includes('DevOps')], ['不归属任何目标', on.includes('不归属任何目标')]]
const goalBox = () => optionsBox('目标', 'Multi', GOAL_OPTIONS(['Java 后端', '数据库专项']).map((o, i) => (i === 2 ? [...o, 'Hover'] : o)), caption('共享任务同时属于多个所选目标时只列一次。'))
const SORTS = ['期限（近到远）', '优先级（高到低）', '最近执行（新到旧）', '最近更新（新到旧）', '名称']
const sortBox = () => optionsBox('排序', 'Single', SORTS.map((l, i) => [l, i === 0, i === 2 ? 'Hover' : 'Default']), caption('期限相同按优先级，再按任务 ID 稳定排序；缺少排序字段（如无期限、从未执行）的任务排在最后。'))

// 示例任务（补充）：已完成、已取消与已归档任务；完成或取消的任务不显示逾期与剩余天数
const T_ = Object.fromEntries(TASKS.map((t) => [t[0], t]))
const DONE = {
  索引原理: ['MySQL 索引原理', null, 'completed', '已开始', ['数据库专项'], '学习', '中', '11月14日', null, '3 小时 30 分', '2 小时'],
  第一部分: ['索引与 B+ 树（第 1–15 题）', '刷 MySQL 面试题', 'completed', '已开始', MYSQL_GOALS, '学习', '高', '11月20日', null, '1 小时 10 分', '1 小时 30 分'],
  评审纪要: ['订单服务需求评审纪要', null, 'cancelled', '未开始', ['Java 后端 · 项目实践'], '规划', '低', '11月10日', null, null, '1 小时'],
  隔离级别: ['MySQL 事务隔离级别笔记', null, 'cancelled', '未开始', ['数据库专项'], '学习', '中', '11月15日', null, null, '40 分钟'],
  基础语法: ['Java 基础语法复习', null, 'completed', '已开始', ['Java 后端 · 基础'], '复习', '中', '10月20日', null, '3 小时', '3 小时', null, { archived: true }],
  JVM: ['JVM 内存模型笔记', null, 'completed', '已开始', ['Java 后端 · 基础'], '学习', '高', '11月2日', null, '4 小时 20 分', '4 小时', null, { archived: true }],
}
// 清除筛选后：全部未归档任务（status=all），按默认排序；同一期限按优先级
const ALL = [
  DONE.评审纪要, T_['编写订单服务单元测试'], DONE.索引原理, DONE.隔离级别, T_['整理面试笔记'], T_['订单服务接口文档'], DONE.第一部分, ...TASKS.slice(3),
]
const pick = (pred) => TASKS.filter(pred)
const inGoals = (gs) => (t) => t[4].some((g) => gs.some((x) => g.startsWith(x)))
// 新建成功的独立任务（05 Q7）：示例「备份笔记库」，期限 11-19，按默认排序插在「订单服务接口文档」之后
const NEW_TASK = ['备份笔记库', null, 'todo', '未开始', [], '工作', '中', '11月19日', ['还有 3 天'], null, '30 分钟']
const withNew = (p) => [...TASKS.slice(0, 3), [...NEW_TASK, null, { p }], ...TASKS.slice(3)]

// 空状态：卡片内居中说明
const emptyTable = (title, text, action) =>
  Frame(
    { name: 'Task list', flex: 'col', items: 'center', justify: 'center', gap: 6, w: 'fill', h: 240, bg: col('card'), stroke: col('border'), rounded: rad('lg') },
    T(title, { size: 'lg', weight: 600, name: 'Empty title' }),
    T(text, { size: 'sm', color: 'muted-foreground', name: 'Empty text' }),
    action ? Frame({ name: 'Spacer', w: 1, h: 6 }) : null,
    action,
  )
const loadingTable = () =>
  Frame(
    { name: 'Task list', flex: 'col', w: 'fill', h: 'hug', bg: col('card'), stroke: col('border'), rounded: rad('lg'), overflow: 'hidden' },
    row('List head', { gap: LIST_GAP, h: 36, px: 16 }, TASK_COLUMNS.map(([label, w]) => Frame({ name: `Head/${label}`, flex: 'row', items: 'center', w, h: 'hug' }, T(label, { size: 'xs', weight: 500, color: 'muted-foreground', name: 'Label' })))),
    [0, 1, 2, 3, 4, 5, 6, 7, 8].flatMap(() => [divider(), Frame({ name: 'Skeleton row', flex: 'col', w: 'fill', h: 'hug', px: 16, py: 12 }, sk('fill', 'Block', 34))]),
  )

// 新建独立任务（05 Q7.1）：名称必填；类型为任务类活动标签，可不选；优先级默认「中」（schema MEDIUM）；期限、预计耗时（分钟，大于 0）与完成标准可选。
// 不选目标、父任务与依赖（05 Q7.2）。成功后关闭弹窗；提交中防止重复提交；失败保留内容，重试使用同一幂等键，不会重复新建
const errText = (text) => T(text, { size: 'xs', color: 'destructive', w: 'fill', name: 'Error' })
function createDialog(state = 'Default') {
  const err = state === 'Error'
  const busy = state === 'Loading'
  return dialog(
    '新建独立任务',
    [
      T('独立任务不归属任何目标；归属目标、子任务与依赖由 Goal Planning 对话维护。', { size: 'sm', color: 'muted-foreground', w: 'fill', name: 'Dialog note' }),
      state === 'Failed' ? alert('Danger', '新建失败：无法连接本地服务。填写的内容已保留，可以重试；重试不会重复新建。') : null,
      formField('名称（必填）', input('Input', err ? '' : '备份笔记库', err ? 'Error' : 'Default'), err ? errText('请填写任务名称') : null),
      pair(formField('类型', input('Select', '工作')), formField('优先级', input('Select', '中'))),
      pair(formField('期限', input('Date', '2026-11-19')), formField('预计耗时（分钟）', input('Input', err ? '0' : '30', err ? 'Error' : 'Default'), err ? errText('预计耗时须大于 0 分钟') : null)),
      formField('完成标准', input('Textarea', 'Obsidian 笔记库完整备份到移动硬盘，抽查 3 篇笔记能正常打开', state === 'Default' ? 'Focus' : 'Default')),
      T('类型只列出任务类活动标签，可不选；优先级默认为「中」。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Field hint' }),
    ],
    [
      T(busy ? '正在新建…' : '有未保存的修改', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Footer note' }),
      btn('Secondary', '取消', busy ? 'Disabled' : 'Default'),
      btn('Primary', busy ? '新建中…' : state === 'Failed' ? '重试' : '新建', busy ? 'Loading' : 'Default'),
    ],
    560,
  )
}

const ARCHIVED = [DONE.基础语法, DONE.JVM, DONE.评审纪要, DONE.索引原理, DONE.隔离级别, DONE.第一部分]
const MULTI = { 目标: 'Java 后端、数据库专项', 类型: '学习、复习', 期限: '7 天内到期', 状态: '待办、已暂停', 开始情况: '未开始' }
const VARIANT_LIST = [
  ['筛选浮层 目标', { filters: { f: { ...DEFAULT_F, 目标: 'Java 后端、数据库专项' }, open: '目标' }, tasks: pick(inGoals(['Java 后端', '数据库专项'])), popover: { x: 32 + SEARCH_W + 8, content: goalBox() } }],
  ['排序菜单', { sortOpen: true, popover: { x: 1440 - 32 - OPTION_W, content: sortBox() } }],
  ['多条件筛选 换行', { width: 1366, height: 768, filters: { f: MULTI }, tasks: [T_['整理面试笔记'], T_['算法练习：二叉树遍历'], T_['复习 Java 集合框架']] }],
  ['不可排程说明 悬停', { tasks: TASKS.map((t) => (t[11] ? [...t, { tip: 'hover', p: { bg: col('secondary') } }] : t)) }],
  ['包含已归档', { filters: { f: { 状态: '已完成、已取消' }, archived: true }, tasks: ARCHIVED }],
  ['清除筛选后 全部未归档任务', { filters: { f: {} }, clear: false, tasks: ALL }],
  ['筛选无结果', { filters: { f: { ...DEFAULT_F, 目标: 'DevOps', 类型: '复习' } }, count: '共 0 项', table: emptyTable('没有符合筛选条件的任务', '已归档的任务不在结果中；可以调整或清除筛选条件。', btn('Secondary', '清除筛选')) }],
  ['没有任何任务', { count: '共 0 项', table: emptyTable('还没有任务', '任务由 Goal Planning 对话创建并归属目标；不归属目标的事项可以点右上角「新建独立任务」。') }],
  ['加载中', { count: '加载中…', table: loadingTable() }],
  ['服务不可用', { connection: 'Unavailable', offline: true, filters: { offline: true, f: DEFAULT_F }, banner: alert('Danger', '无法连接本地服务。以下列表可能已过期，筛选、排序与新建已暂停；连接恢复后会重新读取。') }],
  ['新建独立任务', { overlay: { kind: 'dialog', content: createDialog() } }],
  ['新建 校验错误', { overlay: { kind: 'dialog', content: createDialog('Error') } }],
  ['新建 提交中', { overlay: { kind: 'dialog', content: createDialog('Loading') } }],
  ['新建 保存失败', { overlay: { kind: 'dialog', content: createDialog('Failed') } }],
  ['新建成功 行高亮', { tasks: withNew({ bg: col('accent') }), toast: Inst('Toast', { Tone: 'Success', Text: '已新建「备份笔记库」' }) }],
  ['新建成功 不在当前筛选', { filters: { f: { ...DEFAULT_F, 目标: 'Java 后端' } }, tasks: pick(inGoals(['Java 后端'])), toast: Inst('Toast/Action', { Tone: 'Success', Text: '已新建「备份笔记库」，不在当前筛选结果中', Action: '查看' }) }],
  ['搜索命中', { search: 'MySQL', searchFocus: true, tasks: pick((t) => t[0].includes('MySQL')), count: '共 2 项' }],
  ['搜索无结果', { search: '区块链', searchFocus: true, count: '共 0 项', table: emptyTable('没有符合搜索与筛选条件的任务', '可以换个关键词，或调整、清除筛选条件。', btn('Secondary', '清除筛选')) }],
  // ticket 54 G11（追加在末尾）：任务有待确认的历史归属更正时，行内标记与顶栏「任务」徽标对应
  ['有待确认变更', { taskCount: true, tasks: TASKS.map((t) => (t[0] === '刷 MySQL 面试题' ? [...t, null, { pending: true }].slice(0, 13) : t)) }],
]

// ---------- 局部状态汇总板 ----------
const tile = (title, w, ...kids) => Frame({ name: `State/${title}`, flex: 'col', gap: 10, w, h: 'hug' }, T(title, { size: 'sm', weight: 600, color: 'muted-foreground' }), ...kids)
const openFilter = (label, active, box) => Frame({ name: 'Open filter', flex: 'col', gap: POPOVER_GAP, w: 'hug', h: 'hug' }, filter(label, active, 'Focus'), box)
function localSheet() {
  const tiles = [
    tile('类型（多选：任务类活动标签）', 260, openFilter('类型：学习、复习', true, optionsBox('类型', 'Multi', [['学习', true], ['复习', true], ['实践'], ['工作'], ['规划']]))),
    tile('优先级（多选）', 260, openFilter('优先级', false, optionsBox('优先级', 'Multi', [['高'], ['中', false, 'Hover'], ['低']]))),
    tile('状态（多选，四态）', 260, openFilter('状态：待办、已暂停', true, optionsBox('状态', 'Multi', [['待办', true], ['已暂停', true], ['已完成'], ['已取消']], caption('已归档的任务另由「包含已归档」控制。')))),
    tile('开始情况（单选，派生）', 260, openFilter('开始情况：未开始', true, optionsBox('开始情况', 'Single', [['不限'], ['已开始'], ['未开始', true]], caption('有有效执行时段，或相关计划项为进行中、已完成，即为已开始（05 Q8）。')))),
    tile('期限（单选；按当前业务日期）', 260, openFilter('期限：7 天内到期', true, optionsBox('期限', 'Single', [['不限'], ['已逾期'], ['7 天内到期', true], ['无期限'], ['自定义区间']], caption('7 天内到期：含今天在内的连续 7 个业务日期，不含已逾期。')))),
    tile('期限 · 自定义区间', 260, openFilter('期限：11月16日–11月30日', true, optionsBox('期限区间', 'Single', [['不限'], ['已逾期'], ['7 天内到期'], ['无期限'], ['自定义区间', true]], input('Date', '2026-11-16'), input('Date', '2026-11-30', 'Focus'), caption('两个日期都填写后生效，包含首尾两天；无期限的任务不在结果中。')))),
    tile(
      '筛选栏 · 「包含已归档」打开但不起作用（状态筛选不含已完成、已取消；不自动修改状态筛选）',
      1376,
      filterBar({ search: searchBox(), filters: filters({ archived: true, archivedIdle: true }), count: '共 14 项', sort: sortButton('排序：期限（近到远）') }),
    ),
    tile(
      '列表行：默认、悬停、键盘焦点、新建高亮（整行进入 task-detail）',
      1376,
      listTable('Row states', TASK_COLUMNS, [
        taskRow(T_['订单服务接口文档']),
        taskRow([...T_['算法练习：二叉树遍历'], null, { p: { bg: col('secondary') } }]),
        taskRow([...T_['复习 Java 集合框架'], null, { p: { strokes: [{ color: hex('ring'), weight: 2, align: 'inside' }] } }]),
        taskRow([...NEW_TASK, null, { p: { bg: col('accent') } }]),
      ]),
    ),
    tile(
      '「不可排程」说明 · 键盘焦点（Tab 聚焦徽标时显示同一说明，Esc 关闭）',
      700,
      // 说明伸出行的上缘，所以这里的行容器不裁切内容（列表卡片本身裁切圆角，上方另有表头与行）
      Frame(
        { name: 'Tip host', flex: 'col', w: 'fill', h: 'hug', pt: TOOLTIP_H + 8 },
        row('Tip row', { gap: 8, px: 16, py: 9, bg: col('card'), stroke: col('border'), rounded: rad('lg') }, T('准备简历与投递清单', { size: 'base', weight: 500, name: 'Name' }), unschedulableTip(T_['准备简历与投递清单'][11], 'focus')),
      ),
    ),
  ]
  return Frame({ name: 'task-list / 局部状态', flex: 'row', wrap: true, items: 'start', gap: 40, rowGap: 40, w: W * 2 + 160, h: 'hug', p: 40, bg: col('background') }, tiles)
}

const W = 1440
const H = 900
// 变体从 y 1200 起排（避开高 1074 的「1366 / 全高」），每行 4 张
const VY = 1200
export const TASK_LIST_VARIANTS = [
  ...VARIANT_LIST.map(([name, st], i) => {
    const full = `task-list / 变体 / ${name}`
    const w = st.width ?? W
    return { name: full, width: w, x: (i % 4) * (W + 160), y: VY + Math.floor(i / 4) * (H + 200), jsx: () => taskList({ width: w, height: st.height ?? H, name: full, st }) }
  }),
  { name: 'task-list / 局部状态', width: W * 2 + 160, x: 0, y: VY + Math.ceil(VARIANT_LIST.length / 4) * (H + 200), jsx: localSheet },
]
