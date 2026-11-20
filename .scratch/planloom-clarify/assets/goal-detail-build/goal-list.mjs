// goal-list 页面画板（goal-list 设计 ticket 35）。单栏：页头 → 横向筛选栏 → 目标列表，列表为主栏，没有吸附的侧栏（页面布局与滚动规范）。
// 用户决定（2026-11-17）：复用 task-list 的筛选栏与表格式列表；整行进入 goal-detail，无行内操作、批量操作与选择框；页头无新建按钮（F10：Web 不从零创建目标）。
// 进度表达：里程碑分段（Progress/Segment Success/Track，与 goal-detail 里程碑盒同款）+「里程碑 1/3」+ 第二行「任务 8/15 已完成」；无里程碑的目标只显示任务计数；不引入整体百分比。
// 状态徽标按状态徽标规范用 Soft Sm；优先级只用文字（高 Semibold、中 Regular、低辅助灰）；「有待确认变更」为名称后的 Warning Soft 标记（02 Q14、05 Q11.9），不加筛选条件。
// 默认筛选「状态：进行中、已暂停」以可移除标签显示；默认排序优先级高到低，同优先级按截止近到远、无截止在后，最后按目标 ID 稳定（只作稳定依据，不代表创建先后）。
// 示例数据：Java 后端沿用 goal-detail；数据库专项、DevOps 的任务归属与 task-list 一致，其余字段为示例（不是需求事实）。业务日期 2026-11-16。
import { Frame, T, Inst, col, rad, hex } from './lib.mjs'
import { row, divider, btn, badge, alert, overlay, seg } from './page.mjs'
import { filterBar, filter, sortButton, listTable, line, sub, searchBox, optionsBox, LIST_GAP, FILTER_TOP, POPOVER_GAP } from './task-list.mjs'
import { input, sk } from './day-plan-variants.mjs'

// ---------- 示例数据 ----------
// 行：[名称, 说明, 状态, 优先级, 截止, 截止说明, 里程碑已达成, 里程碑总数, 任务已完成, 任务总数, 累计投入, 本月投入, x]
// 截止说明按当前业务日期计算（ADR 0001）；无截止不判逾期。累计投入含子任务与共享任务在本目标下的归属（05 Q2.6），只计已结束的有效执行时段（04 Q14）
// x：pending 有待确认变更标记；archived 已归档徽标；p 行的状态外观（悬停、键盘焦点）
const GOALS = [
  ['Java 后端', '转向 Java 后端开发岗位', 'active', '高', '2027年3月31日', ['还有 135 天'], 1, 3, 8, 15, '46 小时 30 分', '12 小时 10 分', { pending: true }],
  ['数据库专项', '系统补齐 MySQL 与数据库原理', 'paused', '中', '2026年12月31日', ['还有 45 天'], 0, 2, 2, 7, '7 小时 20 分', '1 小时 10 分'],
  ['DevOps', '掌握容器化与部署基础', 'active', '中', null, null, 0, 1, 0, 2, '8 小时 10 分', '3 小时 20 分'],
]

// 状态徽标：列表类页面用 Soft，详情页页头保留 Solid，色调语义与 goal-detail 相同（状态徽标规范）
const STATUS = { active: ['Info', '进行中'], paused: ['Warning', '已暂停'], completed: ['Success', '已完成'], cancelled: ['Neutral', '已取消'] }
// 优先级只用字重与文字颜色区分（沿用 task-list 约定）：高 Semibold、中 Regular 正文色、低 Regular 辅助灰
const PRIORITY = { 高: ['foreground', 600], 中: ['foreground', 400], 低: ['muted-foreground', 400] }

// 列宽：名称列占剩余宽度（1440 下 720、1366 下 646）
export const GOAL_COLUMNS = [['目标', 'fill'], ['状态', 88], ['进度', 160], ['优先级', 56], ['截止', 112], ['累计投入', 128]]

// 进度：里程碑分段 + 计数（ticket 35 用户决定）。分段只表示可计数对象，不表示比例；已达成在前，与 goal-detail 里程碑盒一致
function progressCells(mDone, mTotal, tDone, tTotal) {
  if (!mTotal) return [line(`任务 ${tDone}/${tTotal} 已完成`)]
  return [
    line(`里程碑 ${mDone}/${mTotal}`),
    row('Milestone segments', { gap: 6 }, Array.from({ length: mTotal }, (_, i) => seg(i < mDone ? 'Success' : 'Track', 'fill'))),
    sub(`任务 ${tDone}/${tTotal} 已完成`),
  ]
}

function goalRow([name, desc, status, priority, due, dueNote, mDone, mTotal, tDone, tTotal, spent, month, x = {}]) {
  const [tone, label] = STATUS[status]
  const [pColor, pWeight] = PRIORITY[priority]
  const finished = status === 'completed' || status === 'cancelled'
  return {
    name,
    p: x.p,
    cells: [
      [
        row('Name line', { gap: 8 }, T(name, { size: 'base', weight: 500, name: 'Name' }), x.pending ? badge('Warning', '有待确认变更') : null, x.archived ? badge('Neutral', '已归档') : null),
        sub(desc),
      ],
      [badge(tone, label)],
      progressCells(mDone, mTotal, tDone, tTotal),
      [line(priority, { color: pColor, weight: pWeight })],
      due ? [line(due), !finished && dueNote ? sub(dueNote[0], dueNote[1]) : null] : [line('无截止', { color: 'muted-foreground' })],
      [spent ? line(spent) : line('未记录耗时', { color: 'muted-foreground' }), sub(month ? `本月 ${month}` : '本月未记录')],
    ],
  }
}

function header() {
  return row(
    'List page header',
    { gap: 16, pl: 4, items: 'end' },
    Frame(
      { name: 'Title', flex: 'row', gap: 16, items: 'center', w: 'fill', h: 'hug' },
      T('目标', { size: '3xl', weight: 600, name: 'Page title' }),
      T('创建目标请前往 Goal Planning。', { size: 'sm', color: 'muted-foreground', name: 'Page note' }),
    ),
  )
}

// 筛选栏内容：状态（四态多选）、优先级（多选）、截止（单选，预设同 task-list）；「包含已归档」开关默认关
const DIMS = ['状态', '优先级', '截止']
const DEFAULT_F = { 状态: '进行中、已暂停' }
// archivedIdle：开关打开但状态筛选不含已完成、已取消时，开关旁显示说明（归档只适用于已完成或已取消的目标，05 Q4、Q14；不自动修改状态筛选）
function filters({ f = DEFAULT_F, open, offline, archived = false, archivedIdle = false } = {}) {
  const off = offline ? 'Disabled' : undefined
  return [
    ...DIMS.map((d) => (f[d] ? filter(`${d}：${f[d]}`, true, off ?? (open === d ? 'Focus' : 'Default'), open === d ? `Filter/${d}` : undefined) : filter(d, false, off ?? (open === d ? 'Focus' : 'Default'), open === d ? `Filter/${d}` : undefined))),
    Inst('Switch', { Checked: archived ? 'True' : 'False', State: offline ? 'Disabled' : 'Default', Label: '包含已归档' }),
    archivedIdle ? T('当前状态筛选不含已完成、已取消，没有可显示的已归档目标', { size: 'xs', color: 'muted-foreground', name: 'Archived note' }) : null,
  ]
}

export function goalList({ width, height, name, st = {} }) {
  const goals = st.goals ?? GOALS
  return Frame(
    { name, flex: 'col', w: width, h: height ?? 'hug', bg: col('background'), overflow: height ? 'hidden' : undefined },
    Inst('Shell/TopBar', { Page: 'goals', Connection: st.connection ?? 'Connected', GoalCount: st.emptyLibrary ? 'Hidden' : 'Shown', w: 'fill' }),
    Frame(
      { name: 'Body', flex: 'col', gap: 16, w: 'fill', h: 'hug', px: 32, pt: 12, pb: 24 },
      header(),
      Frame(
        { name: 'Main column', flex: 'col', gap: 12, w: 'fill', h: 'hug' },
        st.banner,
        filterBar({
          search: searchBox(st),
          filters: st.filters ? filters(st.filters) : filters(),
          clear: st.clear ?? (st.offline ? 'Disabled' : true),
          count: st.count ?? `共 ${goals.length} 个`,
          sort: sortButton(st.sortLabel ?? '排序：优先级（高到低）', st.offline ? 'Disabled' : st.sortOpen ? 'Focus' : 'Default', st.sortOpen ? 'Sort' : undefined),
        }),
        st.table ?? listTable('Goal list', GOAL_COLUMNS, goals.map(goalRow)),
      ),
    ),
    st.toast ? Frame({ name: 'Toast layer', position: 'absolute', x: 0, y: 64, w: width, h: 40, flex: 'row', justify: 'center' }, st.toast) : null,
    st.popover ? Frame({ name: 'Popover layer', position: 'absolute', x: st.sortOpen ? width - 32 - OPTION_W : st.popover.x, y: FILTER_TOP + 32 + POPOVER_GAP, w: 'hug', h: 'hug', flex: 'col' }, st.popover.content) : null,
    st.overlay ? overlay(width, height, st.overlay) : null,
  )
}

export const GOAL_LIST_ARTBOARDS = [
  { name: 'goal-list / 1440×900', width: 1440, x: 0, y: 0, jsx: () => goalList({ width: 1440, height: 900, name: 'goal-list / 1440×900' }) },
  { name: 'goal-list / 1366×768', width: 1366, x: 1600, y: 0, jsx: () => goalList({ width: 1366, height: 768, name: 'goal-list / 1366×768' }) },
  { name: 'goal-list / 1366 / 全高', width: 1366, x: 3126, y: 0, jsx: () => goalList({ width: 1366, name: 'goal-list / 1366 / 全高' }) },
]

// ---------- 状态变体（检查点 1 视觉验收后用户决定在本 ticket 内完成）----------
// 浮层 x 按默认版面实测（1440）：状态 260、优先级 472、截止 562；排序浮层右缘对齐按钮（画板宽 − 32 − OPTION_W）
const STATUS_X = 260
const PRIORITY_X = 472
const DEADLINE_X = 562
const OPTION_W = 228
const caption = (text) => T(text, { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Caption' })

// 补充示例目标（不是需求事实）：已完成、已取消与已归档；完成或取消的目标只显示截止日期，不显示逾期与剩余天数
const G_ = Object.fromEntries(GOALS.map((g) => [g[0], g]))
const DONE_GOALS = {
  英语阅读: ['英语技术阅读', '无障碍阅读英文文档与博客', 'completed', '中', '2026年9月30日', null, 1, 1, 4, 4, '18 小时 40 分', null, { archived: true }],
  Spring: ['Spring Boot 入门项目', '用 Spring Boot 搭建并部署一个博客服务', 'completed', '中', '2026年10月20日', null, 2, 2, 5, 5, '32 小时 10 分', null],
  Rust: ['Rust 入门', '尝试用 Rust 写系统编程练习', 'cancelled', '低', '2026年8月31日', null, 0, 1, 0, 2, null, null, { archived: true }],
  区块链: ['区块链入门', '了解共识与智能合约的基本概念', 'cancelled', '低', '2026年11月10日', null, 0, 1, 0, 3, null, null],
}
// 清除筛选后：全部未归档目标（status=all），按默认排序（优先级 → 截止近到远 → 目标 ID）
const ALL = [G_['Java 后端'], DONE_GOALS.Spring, G_['数据库专项'], G_['DevOps'], DONE_GOALS.区块链]
// 包含已归档（状态：已完成、已取消）：按默认排序
const ARCHIVED = [DONE_GOALS.英语阅读, DONE_GOALS.Spring, DONE_GOALS.Rust, DONE_GOALS.区块链]
// 多条件换行（1366）：四态 + 三级优先级 + 自定义区间 + 包含已归档；区间 11-16 至 12-31 内只有数据库专项（无截止的目标不在区间结果中）
const MULTI_F = { 状态: '进行中、已暂停、已完成、已取消', 优先级: '高、中、低', 截止: '11月16日–12月31日' }
const MULTI_GOALS = [G_['数据库专项']]

// 空状态与加载中（沿用 task-list 的卡片内居中说明与 Skeleton 行）
const emptyTable = (title, text, action) =>
  Frame(
    { name: 'Goal list', flex: 'col', items: 'center', justify: 'center', gap: 6, w: 'fill', h: 240, bg: col('card'), stroke: col('border'), rounded: rad('lg') },
    T(title, { size: 'lg', weight: 600, name: 'Empty title' }),
    T(text, { size: 'sm', color: 'muted-foreground', name: 'Empty text' }),
    action ? Frame({ name: 'Spacer', w: 1, h: 6 }) : null,
    action,
  )
const loadingTable = () =>
  Frame(
    { name: 'Goal list', flex: 'col', w: 'fill', h: 'hug', bg: col('card'), stroke: col('border'), rounded: rad('lg'), overflow: 'hidden' },
    row('List head', { gap: LIST_GAP, h: 36, px: 16 }, GOAL_COLUMNS.map(([label, w]) => Frame({ name: `Head/${label}`, flex: 'row', items: 'center', w, h: 'hug' }, T(label, { size: 'xs', weight: 500, color: 'muted-foreground', name: 'Label' })))),
    [0, 1, 2, 3, 4, 5].flatMap(() => [divider(), Frame({ name: 'Skeleton row', flex: 'col', w: 'fill', h: 'hug', px: 16, py: 12 }, sk('fill', 'Block', 34))]),
  )

const SORTS = ['优先级（高到低）', '截止（近到远）', '最近更新（新到旧）', '累计投入（高到低）', '名称']
const VARIANT_LIST = [
  ['筛选浮层 状态', { filters: { open: '状态' }, popover: { x: STATUS_X, content: optionsBox('状态', 'Multi', [['进行中', true], ['已暂停', true], ['已完成'], ['已取消']], caption('已归档的目标另由「包含已归档」控制。')) } }],
  ['筛选浮层 优先级', { filters: { open: '优先级' }, popover: { x: PRIORITY_X, content: optionsBox('优先级', 'Multi', [['高'], ['中', false, 'Hover'], ['低']]) } }],
  ['筛选浮层 截止', { filters: { open: '截止' }, popover: { x: DEADLINE_X, content: optionsBox('截止', 'Single', [['不限'], ['已逾期'], ['7 天内到期'], ['无截止'], ['自定义区间']], caption('7 天内到期：含今天在内的连续 7 个业务日期，不含已逾期。')) } }],
  ['截止 自定义区间', { filters: { f: { ...DEFAULT_F, 截止: '11月16日–12月31日' }, open: '截止' }, goals: [G_['数据库专项']], count: '共 1 个', popover: { x: DEADLINE_X, content: optionsBox('截止', 'Single', [['不限'], ['已逾期'], ['7 天内到期'], ['无截止'], ['自定义区间', true]], input('Date', '2026-11-16'), input('Date', '2026-12-31', 'Focus'), caption('两个日期都填写后生效，包含首尾两天；无截止的目标不在结果中。')) } }],
  ['排序菜单', { sortOpen: true, popover: { content: optionsBox('排序', 'Single', SORTS.map((l, i) => [l, i === 0, i === 2 ? 'Hover' : 'Default']), caption('同优先级按截止近到远、无截止在后，最后按目标 ID 稳定排序；缺少排序字段的目标排在最后。')) } }],
  ['多条件筛选 换行', { width: 1366, height: 768, filters: { f: MULTI_F, archived: true }, goals: MULTI_GOALS, count: `共 ${MULTI_GOALS.length} 个` }],
  ['包含已归档', { filters: { f: { 状态: '已完成、已取消' }, archived: true }, goals: ARCHIVED, count: `共 ${ARCHIVED.length} 个` }],
  ['清除筛选后 全部未归档目标', { filters: { f: {} }, clear: false, goals: ALL, count: `共 ${ALL.length} 个` }],
  ['筛选无结果', { filters: { f: { ...DEFAULT_F, 优先级: '低' } }, count: '共 0 个', table: emptyTable('没有符合筛选条件的目标', '已归档的目标不在结果中；可以调整或清除筛选条件。', btn('Secondary', '清除筛选')) }],
  ['没有任何目标', { emptyLibrary: true, count: '共 0 个', table: emptyTable('还没有目标', '目标由 Goal Planning 对话创建并维护；创建后会出现在这里。') }],
  ['加载中', { count: '加载中…', table: loadingTable() }],
  ['服务不可用', { connection: 'Unavailable', offline: true, filters: { offline: true }, banner: alert('Danger', '无法连接本地服务。以下列表可能已过期，筛选与排序已暂停；连接恢复后会重新读取。') }],
  ['搜索命中', { search: 'Java', searchFocus: true, goals: [G_['Java 后端']], count: '共 1 个' }],
  ['搜索无结果', { search: '区块链', searchFocus: true, count: '共 0 个', table: emptyTable('没有符合搜索与筛选条件的目标', '可移除状态筛选，继续搜索「区块链」。', btn('Secondary', '移除状态筛选')) }],
]

// ---------- 局部状态汇总板 ----------
const tile = (title, w, ...kids) => Frame({ name: `State/${title}`, flex: 'col', gap: 10, w, h: 'hug' }, T(title, { size: 'sm', weight: 600, color: 'muted-foreground' }), ...kids)
function localSheet() {
  const tiles = [
    tile(
      '列表行：默认、悬停、键盘焦点（整行进入 goal-detail）',
      1376,
      listTable('Row states', GOAL_COLUMNS, [
        goalRow(G_['数据库专项']),
        goalRow([...G_['DevOps'], { p: { bg: col('secondary') } }]),
        goalRow([...G_['Java 后端'].slice(0, 12), { pending: true, p: { strokes: [{ color: hex('ring'), weight: 2, align: 'inside' }] } }]),
      ]),
    ),
    tile(
      '筛选栏 · 「包含已归档」打开但不起作用（状态筛选不含已完成、已取消；不自动修改状态筛选）',
      1376,
      filterBar({ search: searchBox(), filters: filters({ archived: true, archivedIdle: true }), count: '共 3 个', sort: sortButton('排序：优先级（高到低）') }),
    ),
    tile(
      '进度 · 没有里程碑的目标（只显示任务计数）',
      1376,
      listTable('Progress sample', GOAL_COLUMNS, [goalRow(['DevOps', '掌握容器化与部署基础', 'active', '中', null, null, 0, 0, 0, 2, '8 小时 10 分', '3 小时 20 分'])]),
    ),
  ]
  return Frame({ name: 'goal-list / 局部状态', flex: 'row', wrap: true, items: 'start', gap: 40, rowGap: 40, w: 1440 * 2 + 160, h: 'hug', p: 40, bg: col('background') }, tiles)
}

const W = 1440
const H = 900
// 变体从 y 1200 起排（默认全高画板高 457），每行 4 张
const VY = 1200
export const GOAL_LIST_VARIANTS = [
  ...VARIANT_LIST.map(([name, st], i) => {
    const full = `goal-list / 变体 / ${name}`
    const w = st.width ?? W
    return { name: full, width: w, x: (i % 4) * (W + 160), y: VY + Math.floor(i / 4) * (H + 200), jsx: () => goalList({ width: w, height: st.height ?? H, name: full, st }) }
  }),
  { name: 'goal-list / 局部状态', width: W * 2 + 160, x: 0, y: VY + Math.ceil(VARIANT_LIST.length / 4) * (H + 200), jsx: localSheet },
]