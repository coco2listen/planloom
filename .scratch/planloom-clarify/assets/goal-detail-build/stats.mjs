// stats 页面画板（stats 设计 ticket 38）。
// 用户决定（2026-11-17）：单栏分析页；默认「月」，示例业务日期 2026-11-16；
// 主图 = 实际投入堆叠柱（计划内 / 计划外）+ 预计折线，分类投入用环形图，跨周期变化用另一次折线趋势；不做明细表。
// 统计口径：计划预计时长、计划内实际投入、计划外实际投入、总实际投入（04 Q13）；周期按业务日期划分，周从周一开始，
// 包含当前业务日期的周期标「不完整」；未结束的执行时段不计入并在页面提示（04 Q19）。
// 归属：执行时段发生时所属任务的目标（05 Q9）；多目标共享任务分别计入各目标，全局总量去重（05 Q2.6）；
// 活动类别维度按计划项 / 计划外活动的活动标签归并。
// 示例数据为演示（不是需求事实）：目标名沿用 goal-detail / goal-list，业务日期 2026-11-16 周一，当前时刻 14:20。
import { Frame, T, Inst, Icon, Svg, col, rad, hex } from './lib.mjs'
import { card, row, spacer, divider, btn, badge, alert } from './page.mjs'

const AXIS_W = 48
const CHART_H = 180
const GAP = 8

const C = { inPlan: 'label-practice-accent', outPlan: 'label-study-accent', planned: 'label-free-accent', average: 'label-exercise-accent' }

const hm = (m) => `${Math.floor(m / 60)} 小时 ${m % 60} 分`
const hmShort = (m) => (m === 0 ? '0' : m % 60 === 0 ? `${m / 60} 小时` : `${m} 分`)
const clampY = (v) => Math.min(CHART_H - 2, Math.max(2, v))
const sum = (list, f) => list.reduce((n, x) => n + f(x), 0)

// ---------- 示例数据 ----------
// [业务日, 计划内分钟, 计划外分钟, 计划预计分钟]；月视图只画到当前业务日，之后为未来日期。
const NOV = [
  ['11/1', 60, 30, 120],
  ['11/2', 90, 0, 120],
  ['11/3', 120, 20, 150],
  ['11/4', 60, 0, 120],
  ['11/5', 80, 40, 120],
  ['11/6', 60, 0, 120],
  ['11/7', 30, 30, 60],
  ['11/8', 0, 0, 0],
  ['11/9', 80, 20, 120],
  ['11/10', 60, 0, 90],
  ['11/11', 50, 0, 120],
  ['11/12', 40, 0, 90],
  ['11/13', 30, 20, 60],
  ['11/14', 60, 0, 60],
  ['11/15', 0, 60, 0],
  ['11/16', 180, 40, 240],
]
const NOV_TODAY = 15
const WEEKEND = new Set(['11/1', '11/7', '11/8', '11/14', '11/15', '11/21', '11/22', '11/28', '11/29'])
const NOV_SLOTS = [
  ...NOV.map(([label, inPlan, outPlan, planned], i) => ({ label, inPlan, outPlan, planned, today: i === NOV_TODAY, weekend: WEEKEND.has(label) })),
  ...Array.from({ length: 14 }, (_, i) => ({ label: `11/${17 + i}`, inPlan: 0, outPlan: 0, planned: 0, weekend: WEEKEND.has(`11/${17 + i}`) })),
]

// 目标：[名称, 总实际, 计划内, 计划外, 图表色]；总量合计 21 小时（计划内 16 小时 40 分 + 计划外 4 小时 20 分）
const NOV_GOALS = [
  ['Java 后端', 730, 640, 90, 'label-study-accent'],
  ['未归属', 260, 140, 120, 'label-free-accent'],
  ['DevOps', 200, 150, 50, 'label-practice-accent'],
  ['数据库专项', 70, 70, 0, 'label-review-accent'],
]
// 活动类别：[名称, 总实际, 计划内, 计划外, 类别色]；合计同上。计划项与计划外活动都必有活动标签，没有「未归类」（ticket 51 Q4）
const NOV_CATEGORIES = [
  ['学习', 440, 400, 40, 'label-study-accent'],
  ['实践', 380, 240, 140, 'label-practice-accent'],
  ['复习', 180, 160, 20, 'label-review-accent'],
  ['工作', 90, 90, 0, 'label-work-accent'],
  ['运动', 80, 20, 60, 'label-exercise-accent'],
  ['规划', 50, 50, 0, 'label-planning-accent'],
  ['用餐', 40, 40, 0, 'label-meal-accent'],
]
// 共享投入示例（G19）：DevOps 与 Java 后端共享任务的 1 小时执行时段分别计入两个目标；去重后的总量仍为 21 小时，重复计入 1 小时
const NOV_GOALS_SHARED = [
  ['Java 后端', 730, 640, 90, 'label-study-accent'],
  ['DevOps', 260, 210, 50, 'label-practice-accent'],
  ['未归属', 260, 140, 120, 'label-free-accent'],
  ['数据库专项', 70, 70, 0, 'label-review-accent'],
]

// 近 6 个月：[标签, 总实际, 计划预计]；11 月为当前不完整月份
const MONTH_TREND = [
  ['6月', 2060, 2160],
  ['7月', 1690, 1800],
  ['8月', 2380, 2520],
  ['9月', 1880, 1980],
  ['10月', 1610, 1800],
  ['11月', 1260, 1590],
]
// 近 8 周（截至 11/9–11/15 的完整一周）
const WEEK_TREND = [
  ['9/27', 480, 720],
  ['10/4', 660, 780],
  ['10/11', 540, 720],
  ['10/18', 840, 900],
  ['10/25', 720, 840],
  ['11/1', 600, 780],
  ['11/8', 720, 840],
  ['11/15', 600, 780],
]
// 近 14 天（截至 11/16）
const DAY_TREND = [
  ['11/3', 60, 120],
  ['11/4', 90, 120],
  ['11/5', 120, 150],
  ['11/6', 60, 120],
  ['11/7', 120, 120],
  ['11/8', 0, 0],
  ['11/9', 100, 120],
  ['11/10', 60, 90],
  ['11/11', 50, 120],
  ['11/12', 40, 90],
  ['11/13', 50, 60],
  ['11/14', 60, 60],
  ['11/15', 60, 0],
  ['11/16', 220, 240],
]

// 上周（11/9–11/15，完整）示例：计划内 8 小时 10 分 + 计划外 1 小时 50 分 = 10 小时；预计 13 小时
const WEEK_SLOTS = [
  ['11/9', 120, 20, 180],
  ['11/10', 90, 0, 150],
  ['11/11', 60, 30, 120],
  ['11/12', 100, 0, 150],
  ['11/13', 70, 20, 120],
  ['11/14', 50, 0, 60],
  ['11/15', 0, 40, 0],
].map(([label, inPlan, outPlan, planned]) => ({ label, inPlan, outPlan, planned, weekend: label === '11/14' || label === '11/15' }))
const WEEK_GOALS = [
  ['Java 后端', 320, 270, 50, 'label-study-accent'],
  ['DevOps', 120, 100, 20, 'label-practice-accent'],
  ['未归属', 100, 60, 40, 'label-free-accent'],
  ['数据库专项', 60, 60, 0, 'label-review-accent'],
]
const WEEK_CATEGORIES = [
  ['学习', 200, 190, 10, 'label-study-accent'],
  ['实践', 180, 120, 60, 'label-practice-accent'],
  ['复习', 80, 70, 10, 'label-review-accent'],
  ['工作', 60, 60, 0, 'label-work-accent'],
  ['运动', 40, 20, 20, 'label-exercise-accent'],
  ['规划', 30, 30, 0, 'label-planning-accent'],
  ['用餐', 10, 0, 10, 'label-meal-accent'],
]

// 今天（11/16 截至 14:20，含运行中计时）：计划内 3 小时 + 计划外 40 分 = 3 小时 40 分；预计 4 小时
const DAY_SLOTS = [
  { label: '04–08', inPlan: 30, outPlan: 0, planned: 60 },
  { label: '08–12', inPlan: 90, outPlan: 0, planned: 120 },
  { label: '12–16', inPlan: 60, outPlan: 40, planned: 60, today: true },
  { label: '16–20', inPlan: 0, outPlan: 0, planned: 0 },
  { label: '20–24', inPlan: 0, outPlan: 0, planned: 0 },
  { label: '00–04', inPlan: 0, outPlan: 0, planned: 0 },
]
const DAY_GOALS = [
  ['Java 后端', 90, 60, 30, 'label-study-accent'],
  ['DevOps', 60, 60, 0, 'label-practice-accent'],
  ['未归属', 40, 30, 10, 'label-free-accent'],
  ['数据库专项', 30, 30, 0, 'label-review-accent'],
]
const DAY_CATEGORIES = [
  ['学习', 90, 90, 0, 'label-study-accent'],
  ['实践', 70, 30, 40, 'label-practice-accent'],
  ['复习', 30, 30, 0, 'label-review-accent'],
  ['规划', 30, 30, 0, 'label-planning-accent'],
]

const totals = (slots) => ({
  inPlan: sum(slots, (s) => s.inPlan),
  outPlan: sum(slots, (s) => s.outPlan),
  planned: sum(slots, (s) => s.planned),
})
const kpiOf = (slots) => {
  const t = totals(slots)
  return { ...t, total: t.inPlan + t.outPlan }
}

const PERIODS = {
  month: {
    key: 'month',
    tab: '月',
    label: '2026年11月',
    capsule: '2026年11月',
    range: '11月1日–11月30日',
    sub: '截至 11月16日',
    badge: '不完整',
    chartNote: '按天汇总',
    slots: NOV_SLOTS,
    max: 240,
    ticks: 4,
    goals: NOV_GOALS,
    categories: NOV_CATEGORIES,
    trend: { title: '近 6 个月投入', slots: MONTH_TREND.map(([label, total, planned], i) => ({ label, inPlan: total, outPlan: 0, planned, today: i === 5, incomplete: i === 5 })), max: 2880, ticks: 4, note: '11 月尚未结束，标记为不完整；月均只计完整月份。' },
  },
  week: {
    key: 'week',
    tab: '周',
    label: '2026年11月9日–11月15日',
    capsule: '11月9日–11月15日',
    range: '11月9日–11月15日',
    sub: '上周 · 已结束',
    badge: null,
    chartNote: '按天汇总',
    slots: WEEK_SLOTS,
    max: 240,
    ticks: 4,
    goals: WEEK_GOALS,
    categories: WEEK_CATEGORIES,
    trend: { title: '近 8 周投入', slots: WEEK_TREND.map(([label, total, planned], i) => ({ label, inPlan: total, outPlan: 0, planned, today: i === 7 })), max: 960, ticks: 4, note: '按周汇总；周从周一开始，均已结束。' },
  },
  day: {
    key: 'day',
    tab: '日',
    label: '2026年11月16日 星期一',
    capsule: '11月16日 周一',
    range: '11月16日',
    sub: '今天 · 14:20',
    badge: '不完整',
    chartNote: '按 4 小时时段汇总',
    slots: DAY_SLOTS,
    max: 180,
    ticks: 3,
    goals: DAY_GOALS,
    categories: DAY_CATEGORIES,
    trend: { title: '近 14 天投入', slots: DAY_TREND.map(([label, total, planned], i) => ({ label, inPlan: total, outPlan: 0, planned, today: i === 13, incomplete: i === 13 })), max: 240, ticks: 4, note: '按天汇总；今天尚未结束，日均只计完整日期。' },
  },
}

// ---------- 页面状态 ----------
let S = {}
const isOff = () => Boolean(S.offline)
const state = (s = 'Default') => (isOff() ? 'Disabled' : s)
// 两个日视图使用独立的已知样例事实。分类卡始终读取该日未筛选的分布。
const d = () => {
  const period = PERIODS[S.period ?? 'month']
  if (!S.scope && !S.noExecution) return period
  const actual = [[0, 0], [60, 0], [0, 30], [0, 0], [0, 0], [0, 0]]
  const slots = period.slots.map((s, i) => ({
    ...s, inPlan: S.noExecution ? 0 : actual[i][0], outPlan: S.noExecution ? 0 : actual[i][1],
    planned: S.noExecution ? s.planned : (i === 1 ? 90 : 0),
  }))
  const trendSlots = period.trend.slots.map((s, i, all) => i === all.length - 1
    ? { ...s, ...totals(slots) }
    : S.scope ? { ...s, inPlan: Math.floor(s.inPlan / 3), outPlan: 0, planned: Math.floor(s.planned / 3) } : s)
  return { ...period, slots, trend: { ...period.trend, slots: trendSlots } }
}
const dim = () => (S.dimension === 'category' ? 'category' : 'goal')
const sk = (w, shape = 'Line', h) => Inst('Skeleton', { Shape: shape, w, ...(h ? { h } : {}) })
const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
const tooltipTitle = (slot, i) => (S.period === 'day' ? `${slot.label} 时段` : `11月${slot.label.split('/')[1]}日 ${(S.period ?? 'month') === 'month' ? WEEK[i % 7] : WEEK[(i + 1) % 7]}`)

// ---------- 通用小组件 ----------
// 图例实例化 Chart/Legend（ticket 19 收口决定）：组件已对齐这里的实际规格（文字 12、高度随内容、pill 形状），像素不变
const legend = (label, color, kind = 'dot') =>
  Inst('Chart/Legend', {
    Kind: kind === 'dash' ? 'Planned' : kind === 'line' ? 'Average' : kind === 'pill' ? 'Actual' : color === C.outPlan ? 'OutPlan' : 'InPlan',
    Label: label,
    name: `Legend/${label}`,
  })

const segmented = (name, options, selected, w = 56) => {
  const off = isOff()
  return Frame(
    { name, flex: 'row', gap: 2, p: 2, bg: col('muted'), rounded: rad('md') },
    options.map(([key, label]) =>
      Frame(
        { name: `Option/${label}`, flex: 'row', items: 'center', justify: 'center', w, h: 32, rounded: rad('sm'), bg: selected === key && !off ? col('card') : undefined, stroke: selected === key && !off ? col('border') : undefined },
        T(label, { size: 'sm', weight: selected === key ? 500 : 400, color: off ? 'muted-foreground' : selected === key ? 'foreground' : 'foreground-soft', name: 'Label' }),
      ),
    ),
  )
}

// 页头
function pageHeader() {
  return row(
    'Page header',
    { gap: 16, pl: 4, items: 'end' },
    Frame(
      { name: 'Title', flex: 'col', gap: 4, w: 'fill', h: 'hug' },
      T('统计', { size: '3xl', weight: 600, name: 'Page title' }),
    ),
  )
}

// 筛选条：周期（日 / 周 / 月）、日期切换、当前周期是否完整、统计维度与范围
function filterBar(width) {
  const p = d()
  const off = isOff()
  const scope = S.scope ? `${dim() === 'category' ? '类别' : '目标'}：${S.scope}` : dim() === 'category' ? '全部类别' : '全部目标'
  const capsule = S.loading
    ? sk(132, 'Block', 32)
    : Frame(
        { name: 'Period capsule', flex: 'row', items: 'center', gap: 6, h: 32, px: 12, rounded: rad('full'), bg: off ? col('disabled') : S.picker ? col('accent') : col('card'), stroke: off ? undefined : S.picker ? col('primary') : col('border-strong') },
        Icon('calendar-days', 14, off ? 'muted-foreground' : S.picker ? 'accent-foreground' : 'muted-foreground'),
        T(p.capsule, { size: 'sm', weight: 500, color: off ? 'muted-foreground' : S.picker ? 'accent-foreground' : 'foreground', name: 'Period label' }),
        Icon('chevron-down', 14, off ? 'muted-foreground' : S.picker ? 'accent-foreground' : 'muted-foreground'),
      )
  const nav = S.loading
    ? row('Period nav', { gap: 8, w: 'hug', items: 'center' }, sk(28, 'Block', 28), capsule, sk(28, 'Block', 28), sk(28), sk(56))
    : row(
        'Period nav',
        { gap: 8, w: 'hug', items: 'center' },
        Inst('IconButton', { Icon: 'ChevronLeft', Variant: 'Plain', State: state('Default') }),
        capsule,
        Inst('IconButton', { Icon: 'ChevronRight', Variant: 'Plain', State: state('Default') }),
        btn('Link', '今天', off ? 'Disabled' : 'Default'),
        row(
          'Period state',
          { gap: 5, w: 'hug', items: 'center' },
          Frame({ name: 'Dot', w: 6, h: 6, rounded: rad('full'), bg: col(p.badge ? 'warning-dot' : 'success') }),
          T(p.badge ? p.badge : '已结束', { size: 'xs', color: p.badge ? 'warning' : 'muted-foreground', name: 'Period state' }),
        ),
      )
  return Frame(
    { name: 'Filter bar', flex: 'row', items: 'center', gap: 16, w: 'fill', h: 64, px: 16, bg: col('card'), stroke: col('border'), rounded: rad('lg') },
    segmented('Period', [['day', '日'], ['week', '周'], ['month', '月']], S.period ?? 'month', 52),
    Frame({ name: 'Separator', w: 1, h: 24, bg: col('divider') }),
    nav,
    spacer(),
    S.loading ? sk(180, 'Block', 32) : segmented('Dimension', [['goal', '按目标'], ['category', '按活动类别']], dim(), 88),
    S.loading ? sk(95, 'Block', 32) : Inst('Filter/Button', { Kind: 'Filter', Active: S.scope ? 'True' : 'False', State: S.filterOpen ? 'Focus' : state('Default'), Label: scope }),
  )
}

// 四项口径
function kpiStrip() {
  const p = d()
  const k = S.empty ? { inPlan: 0, outPlan: 0, planned: 0, total: 0 } : kpiOf(p.slots)
  const cell = (name, icon, tone, label, value, sub) =>
    Frame(
      { name: `KPI/${name}`, flex: 'col', gap: 4, w: 'fill', h: 'hug' },
      row('KPI label', { gap: 6, items: 'center', w: 'hug' }, Icon(icon, 14, tone), T(label, { size: 'sm', color: 'muted-foreground', name: 'Label' })),
      T(value, { size: '2xl', weight: 600, name: 'Value' }),
      sub && T(sub, { size: 'xs', color: 'muted-foreground', name: 'Sub' }),
    )
  const sep = () => Frame({ name: 'Divider', w: 1, h: 'fill', bg: col('divider') })
  if (S.loading)
    return card(
      'KPI',
      { gap: 0, py: 16 },
      row(
        'KPI row',
        { items: 'stretch', gap: 20, w: 'fill' },
        [1, 2, 3, 4].flatMap((i) => [i > 1 ? sep() : null, Frame({ name: `KPI skeleton/${i}`, flex: 'col', gap: 4, w: 'fill', h: 'hug' }, sk(88), sk(132, 'Block', 28), sk(160))]),
      ),
    )
  const none = S.empty
  return card(
    'KPI',
    { gap: 0, py: 16 },
    row(
      'KPI row',
      { items: 'stretch', gap: 20, w: 'fill' },
      cell('Total', 'clock', 'muted-foreground', '总实际投入', hm(k.total), null),
      sep(),
      cell('Planned', 'calendar', 'muted-foreground', '计划预计时长', S.empty ? '—' : hm(k.planned), S.empty ? '没有正式计划' : null),
      sep(),
      cell('InPlan', 'circle-check', 'muted-foreground', '计划内实际投入', hm(k.inPlan), none ? null : k.planned === k.inPlan ? '与预计相同' : `比预计${k.planned > k.inPlan ? '少' : '多'} ${hm(Math.abs(k.planned - k.inPlan))}`),
      sep(),
      cell('OutPlan', 'chart-spline', 'muted-foreground', '计划外实际投入', hm(k.outPlan), null),
    ),
  )
}

function unfinishedNote() {
  return alert('Warning', '有尚未计入的执行时段：11月16日 13:30 开始的计时仍在进行中，结束后按开始业务日期计入统计。')
}

// ---------- 图表 ----------
// 折线用旋转的细框拼接：OpenPencil 0.16.0 会把非方形 SVG 拉伸为正方形，长路径无法直接画；
// 实现阶段由 Recharts 3 画真正的折线与虚线。
function lineSegments(points, color, { width = 1.5, dash = 0, gap = 0, prefix = 'Line', opacity } = {}) {
  const out = []
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1]
    const [x1, y1] = points[i]
    const dx = x1 - x0
    const dy = y1 - y0
    const len = Math.hypot(dx, dy)
    if (len < 0.5) continue
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI
    const step = dash ? dash + gap : len
    for (let d = 0; d < len; d += step) {
      const l = Math.min(dash || len, len - d)
      if (l <= 0.5) continue
      const cx = x0 + (dx * (d + l / 2)) / len
      const cy = y0 + (dy * (d + l / 2)) / len
      out.push(Frame({ name: `${prefix}/${i}/${out.length}`, position: 'absolute', x: cx - l / 2, y: cy - width / 2, w: l, h: width, bg: col(color), rotation: angle, opacity }))
    }
  }
  return out
}

function dots(points, color, filled, prefix = 'Dot', opacity) {
  return points.map(([x, y], i) =>
    Frame({ name: `${prefix}/${i}`, position: 'absolute', x: x - 3, y: y - 3, w: 6, h: 6, rounded: rad('full'), bg: filled ? col(color) : col('card'), stroke: filled ? undefined : col(color), strokeWidth: filled ? undefined : 1.5, opacity }),
  )
}

function plot(name, slots, { max, ticks, w, average, hover }) {
  const n = slots.length
  const slotW = w / n
  const barW = n > 20 ? 16 : n > 10 ? 20 : 30
  const y = (v) => CHART_H - (v / max) * CHART_H
  // 周末底色：让 30 天的月度图有节奏，不改变柱与折线
  const bands = slots.flatMap((s, i) => (s.weekend ? [Frame({ name: `Weekend/${s.label}`, position: 'absolute', x: slotW * i + 0.5, y: 0, w: slotW - 1, h: CHART_H, bg: col('secondary') })] : [])).concat(hover !== undefined ? [Frame({ name: 'Hover band', position: 'absolute', x: slotW * hover + 0.5, y: 0, w: slotW - 1, h: CHART_H, bg: col('secondary') })] : [])
  const grid = []
  for (let i = 0; i <= ticks; i++)
    grid.push(Frame({ name: `Grid/${i}`, position: 'absolute', x: 0, y: y((max / ticks) * i), w, h: 1, bg: col(i === 0 ? 'track' : 'divider') }))
  const bars = slots.flatMap((s, i) => {
    const cx = slotW * (i + 0.5)
    const hi = (s.inPlan / max) * CHART_H
    const ho = (s.outPlan / max) * CHART_H
    return [
      hi > 0 ? Frame({ name: `Bar/${s.label}/计划内`, position: 'absolute', x: cx - barW / 2, y: CHART_H - hi, w: barW, h: hi, bg: col(C.inPlan), stroke: col('border-strong'), strokeWidth: 1, opacity: 0.55 }) : null,
      ho > 0 ? Frame({ name: `Bar/${s.label}/计划外`, position: 'absolute', x: cx - barW / 2, y: CHART_H - hi - ho, w: barW, h: ho, bg: col(C.outPlan), stroke: col('border-strong'), strokeWidth: 1, opacity: 0.55 }) : null,
    ]
  })
  // 预计折线：计划为 0 的日期断开，不把缺失记录画成零
  const planned = []
  let run = []
  const flush = () => {
    if (!run.length) return
    planned.push(...lineSegments(run, C.planned, { width: 1.5, dash: 7, gap: 5, prefix: 'Planned line', opacity: 0.65 }))
    planned.push(...dots(run, C.planned, false, 'Planned dot', 0.65))
    run = []
  }
  slots.forEach((s, i) => {
    if (s.planned > 0) run.push([slotW * (i + 0.5), clampY(y(s.planned))])
    else flush()
  })
  flush()
  const avgNodes = average
    ? [
        Frame({ name: 'Average line', position: 'absolute', x: 0, y: Math.round(y(average)), w, h: 1.5, bg: col(C.average), opacity: 0.7 }),
        Frame(
          { name: 'Average label', position: 'absolute', x: w - 152, y: Math.max(0, Math.round(y(average)) - 20), w: 148, h: 18, px: 4, bg: col('card'), rounded: rad('xs'), flex: 'row', justify: 'end' },
          T(`记录日均 ${hm(average)}`, { size: 'xs', color: 'muted-foreground', name: 'Label' }),
        ),
      ]
    : []
  const labels = slots.map((s, i) =>
    Frame(
      { name: `X/${s.label}`, position: 'absolute', x: slotW * i + 0.5, y: CHART_H + 4, w: slotW - 1, h: 18, flex: 'row', justify: 'center' },
      T(s.label, { size: 'xs', color: s.today ? 'foreground' : 'muted-foreground', weight: s.today ? 500 : 400, name: 'Label' }),
    ),
  )
  const hoverNodes = hover === undefined || !slots[hover] ? [] : (() => {
    const s = slots[hover]
    const cx = slotW * (hover + 0.5)
    const total = s.inPlan + s.outPlan
    const top = y(total)
    return [
      total > 0 ? Frame({ name: 'Hover outline', position: 'absolute', x: cx - barW / 2 - 3, y: top - 3, w: barW + 6, h: Math.max(0, (total / max) * CHART_H) + 6, rounded: rad('xs'), stroke: col('ring'), strokeWidth: 2 }) : null,
      Inst('Chart/Tooltip', {
        Title: tooltipTitle(s, hover),
        Planned: hm(s.planned),
        InPlan: hm(s.inPlan),
        OutPlan: hm(s.outPlan),
        Total: hm(total),
        name: 'Chart tooltip',
        position: 'absolute',
        x: Math.min(w - 216, cx + barW / 2 + 12),
        y: 4,
      }),
    ]
  })()
  return Frame({ name: `Plot/${name}`, w, h: CHART_H + 22 }, ...bands, ...grid, ...bars, ...planned, ...avgNodes, ...labels, ...hoverNodes)
}

function trendPlot(name, slots, { max, ticks, w, empty }) {
  const n = slots.length
  const slotW = w / n
  const y = (v) => CHART_H - (v / max) * CHART_H
  const band = slots.flatMap((s, i) => (s.today ? [Frame({ name: 'Current period', position: 'absolute', x: slotW * i + 0.5, y: 0, w: slotW - 1, h: CHART_H, bg: col('secondary') })] : []))
  const grid = []
  for (let i = 0; i <= ticks; i++)
    grid.push(Frame({ name: `Grid/${i}`, position: 'absolute', x: 0, y: y((max / ticks) * i), w, h: 1, bg: col(i === 0 ? 'track' : 'divider') }))
  const actualPoints = slots.map((s, i) => [slotW * (i + 0.5), clampY(y(s.inPlan))])
  const actual = empty ? [] : [...lineSegments(actualPoints, C.inPlan, { width: 2.5, prefix: 'Actual line', opacity: 0.7 }), ...dots(actualPoints, C.inPlan, true, 'Actual dot', 0.8)]
  const planned = []
  let run = []
  const flush = () => {
    if (!run.length) return
    planned.push(...lineSegments(run, C.planned, { width: 1.5, dash: 7, gap: 5, prefix: 'Trend planned', opacity: 0.65 }))
    planned.push(...dots(run, C.planned, false, 'Trend planned dot', 0.65))
    run = []
  }
  if (!empty)
    slots.forEach((s, i) => {
      if (s.planned > 0) run.push([slotW * (i + 0.5), clampY(y(s.planned))])
      else flush()
    })
  flush()
  const labels = slots.map((s, i) =>
    Frame(
      { name: `X/${s.label}`, position: 'absolute', x: slotW * i + 0.5, y: CHART_H + 4, w: slotW - 1, h: 18, flex: 'row', justify: 'center' },
      T(s.label, { size: 'xs', color: s.today ? 'foreground' : 'muted-foreground', weight: s.today ? 500 : 400, name: 'Label' }),
    ),
  )
  return Frame({ name: `Plot/${name}`, w, h: CHART_H + 22 }, ...band, ...grid, ...actual, ...planned, ...labels)
}

function yAxis(max, ticks) {
  const labels = []
  for (let i = 0; i <= ticks; i++)
    labels.push(
      Frame(
        { name: `Y/${i}`, position: 'absolute', x: 0, y: Math.min(CHART_H, Math.max(0, CHART_H - (CHART_H / ticks) * i - 9)), w: AXIS_W, h: 18, flex: 'row', justify: 'end' },
        T(hmShort((max / ticks) * i), { size: 'xs', color: 'muted-foreground', name: 'Label' }),
      ),
    )
  return Frame({ name: 'Y axis', w: AXIS_W, h: CHART_H + 22 }, ...labels)
}

const summaryChip = (icon, text) =>
  row(`Summary/${text}`, { gap: 6, w: 'hug', items: 'center' }, Icon(icon, 14, 'muted-foreground'), T(text, { size: 'xs', color: 'muted-foreground', name: 'Text' }))

function mainChart(width) {
  const p = d()
  const chartW = width - 152
  const header = (note = p.chartNote, showLegend = true) =>
    row(
      'Chart header',
      { gap: 12, items: 'center' },
      T('投入与预计', { size: 'lg', weight: 600 }),
      S.loading ? sk(80) : T(note, { size: 'xs', color: 'muted-foreground', name: 'Note' }),
      spacer(),
      showLegend ? legend('计划内', C.inPlan) : null,
      showLegend ? legend('计划外', C.outPlan) : null,
      showLegend ? legend('预计', C.planned, 'dash') : null,
      showLegend && S.period !== 'day' ? legend('日均', C.average, 'line') : null,
    )
  if (S.loading)
    return card(
      'Main chart',
      { gap: 12 },
      header(),
      sk('fill', 'Block', CHART_H + 22),
      sk(320),
    )
  if (S.empty) {
    const zero = p.slots.map((s) => ({ ...s, inPlan: 0, outPlan: 0, planned: 0 }))
    return card(
      'Main chart',
      { gap: 12 },
      header('本期还没有记录', false),
      row(
        'Chart body',
        { gap: GAP, items: 'start', w: 'fill' },
        yAxis(p.max, p.ticks),
        Frame(
          { name: 'Empty plot', w: chartW, h: CHART_H + 22 },
          plot('Empty', zero, { max: p.max, ticks: p.ticks, w: chartW }),
          Frame(
            { name: 'Empty state', position: 'absolute', x: 0, y: 0, w: chartW, h: CHART_H, flex: 'col', items: 'center', justify: 'center', gap: 6 },
            Icon('chart-spline', 24, 'subtle-foreground'),
            T('本期还没有执行记录', { size: 'sm', weight: 500, color: 'foreground-soft', name: 'Empty title' }),
          ),
        ),
      ),
      T('预计取各业务日最后有效正式版本，仅与计划内投入比较。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Chart note' }),
    )
  }
  const k = kpiOf(p.slots)
  const active = p.slots.filter((s) => s.inPlan + s.outPlan > 0)
  // 记录日均 = 总实际投入 ÷ 有记录的业务日期数（recordedDailyAverageSeconds）；日视图按四小时分桶，只有一个业务日期，
  // 不画日均线，分桶数用「有记录 n 个时段」（recordedBucketCount）另行表达（ticket 51 Q7、补充一）
  const isDay = S.period === 'day'
  const avg = !isDay && active.length ? Math.round(k.total / active.length) : 0
  const peak = active.reduce((best, s) => (s.inPlan + s.outPlan > best.inPlan + best.outPlan ? s : best), active[0] ?? { label: '—', inPlan: 0, outPlan: 0 })
  const share = k.total ? Math.round((k.inPlan / k.total) * 100) : 0
  return card(
    'Main chart',
    { gap: 12 },
    header(),
    active.length ? row('Chart summary', { gap: 20, items: 'center', w: 'fill' }, summaryChip('chart-spline', isDay ? `有记录 ${active.length} 个时段` : `有记录 ${active.length} 天`), summaryChip('clock', `最高 ${peak.label} ${hm(peak.inPlan + peak.outPlan)}`), summaryChip('flag-triangle-right', `计划内占比 ${share}%`)) : T('已有正式计划，尚无执行记录。', { size: 'sm', name: 'Planned without execution' }),
    row('Chart body', { gap: GAP, items: 'start', w: 'fill' }, yAxis(p.max, p.ticks), plot('Main', p.slots, { max: p.max, ticks: p.ticks, w: chartW, average: avg, hover: S.hover })),
    T('预计取各业务日最后有效正式版本，仅与计划内投入比较。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Chart note' }),
  )
}

// 分类投入环形图：按目标或活动类别；中心为总实际投入，右侧图例列出数值与占比，底部为计划内/计划外构成条
const breakdownNote = () =>
  dim() === 'category'
    ? '按计划项与计划外活动的活动标签统计；每段投入只属于一个类别，环形图构成与占比一致。'
    : '按执行时段发生时的目标归属统计。环形图按各目标投入之和显示构成；占比是占总实际投入的比例，共享任务同时计入多个目标时合计可超过 100%。'
function donutCard(width) {
  const p = d()
  const rows = dim() === 'category' ? p.categories : S.shared ? NOV_GOALS_SHARED : p.goals
  const header = () =>
    row('Breakdown header', { gap: 8, items: 'center' }, T('分类投入', { size: 'lg', weight: 600 }), spacer(), T(S.scope ? '全部目标 · 不受范围筛选影响' : dim() === 'category' ? '按活动类别' : '按目标', { size: 'xs', color: 'muted-foreground', name: 'Dimension' }))
  if (S.loading)
    return card(
      'Breakdown',
      { gap: 12, w: 440 },
      header(),
      row('Breakdown skeleton', { gap: 16, items: 'start', w: 'fill' }, sk(168, 'Block', 168), Frame({ name: 'Legend skeleton', flex: 'col', gap: 12, w: 'fill', h: 'hug' }, [1, 2, 3, 4].map((i) => row(`Skeleton legend/${i}`, { gap: 8, w: 'fill' }, sk(8), sk(90), spacer(), sk(64))))),
      sk('fill', 'Block', 6),
      sk(240),
    )
  if (S.empty || S.noExecution)
    return card(
      'Breakdown',
      { gap: 12, w: 440 },
      header(),
      Frame(
        { name: 'Empty breakdown', h: 168, w: 'fill', flex: 'col', items: 'center', justify: 'center', gap: 6 },
        Icon('chart-spline', 24, 'subtle-foreground'),
        T('本期还没有分类投入', { size: 'sm', weight: 500, color: 'foreground-soft', name: 'Empty title' }),
      ),
      T('按执行时段发生时的目标归属统计；多目标共享任务分别计入各目标，总量不重复。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Breakdown note' }),
    )
  // 环形图按各项实际投入之和画构成（distributionBasisPoints）；中心与占比的分母是去重后的总实际投入（totalActualSeconds），
  // 占比按原始值四舍五入到 0.1%，不为凑 100% 调整（ticket 51 Q3）；共享投入时目标维度合计超过 100%
  const total = sum(rows, (r) => r[1])
  const k = kpiOf(PERIODS[S.period ?? 'month'].slots)
  const dedup = k.total
  const overlap = total - dedup
  const inPlan = k.inPlan
  const outPlan = k.outPlan
  const pctIn = dedup ? Math.round((inPlan / dedup) * 100) : 0
  const size = 168
  const thickness = 24
  const cx = size / 2
  const cy = size / 2
  const r = (size - thickness) / 2
  const inner = r - thickness
  const pct = (v) => Math.round((v / dedup) * 1000) / 10
  const shares = rows.map((r2) => pct(r2[1]))
  let angle = -Math.PI / 2
  const paths = rows.map(([, value, , , color]) => {
    const step = (value / total) * Math.PI * 2
    const a0 = angle + 0.012
    const a1 = angle + step - 0.012
    angle += step
    const span = Math.max(0.004, a1 - a0)
    const large = span > Math.PI ? 1 : 0
    const pt = (radius, a) => [cx + radius * Math.cos(a), cy + radius * Math.sin(a)]
    const [x0, y0] = pt(r, a0)
    const [x1, y1] = pt(r, a1)
    const [x2, y2] = pt(inner, a1)
    const [x3, y3] = pt(inner, a0)
    return { d: `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}L${x2.toFixed(2)} ${y2.toFixed(2)}A${inner} ${inner} 0 ${large} 0 ${x3.toFixed(2)} ${y3.toFixed(2)}Z`, fill: hex(color) }
  })
  const donut = Frame(
    { name: 'Donut', w: size, h: size },
    Frame({ name: 'Donut ring', w: size, h: size, opacity: 0.55 }, Svg('Donut', size, size, paths)),
    Frame(
      { name: 'Center', position: 'absolute', x: (size - 104) / 2, y: (size - 44) / 2, w: 104, h: 44, flex: 'col', items: 'center', justify: 'center', gap: 0 },
      T(hm(dedup), { size: 'lg', weight: 600, name: 'Center value' }),
      T('总实际投入', { size: 'xs', color: 'muted-foreground', name: 'Center label' }),
    ),
  )
  const list = Frame(
    { name: 'Legend list', flex: 'col', gap: 10, w: 'fill', h: 'hug' },
    rows.map(([label, value, , , color], i) =>
      row(
        `Legend/${label}`,
        { gap: 8, w: 'fill', items: 'center' },
        Frame({ name: 'Dot', w: 8, h: 8, rounded: rad('full'), bg: col(color), stroke: col('border-strong'), strokeWidth: 1 }),
        T(label, { size: 'sm', color: 'foreground-soft', w: 'fill', name: 'Label' }),
        T(hm(value), { size: 'sm', weight: 500, name: 'Value' }),
        T(`${shares[i].toFixed(1)}%`, { size: 'xs', color: 'muted-foreground', w: 40, name: 'Share' }),
      ),
    ),
  )
  return card(
    'Breakdown',
    { gap: 12, w: 440 },
    header(),
    row('Breakdown body', { gap: 16, items: 'start', w: 'fill' }, donut, list),
    Frame(
      { name: 'Composition', flex: 'col', gap: 6, w: 'fill', h: 'hug' },
      Frame(
        { name: 'Composition bar', flex: 'row', w: 'fill', h: 6, rounded: rad('full'), overflow: 'hidden', stroke: col('border-strong'), strokeWidth: 1 },
        Frame({ name: 'InPlan', w: Math.round((408 * inPlan) / dedup), h: 6, bg: col(C.inPlan), opacity: 0.55 }),
        Frame({ name: 'OutPlan', w: 'fill', h: 6, bg: col(C.outPlan), opacity: 0.55 }),
      ),
      row('Composition labels', { gap: 12, items: 'center', w: 'fill' }, legend('计划内', C.inPlan), legend('计划外', C.outPlan), spacer(), T(`${pctIn}% / ${100 - pctIn}%`, { size: 'xs', color: 'muted-foreground', name: 'Ratio' })),
    ),
    overlap > 0
      ? alert('Info', `共享投入 ${hmShort(overlap)}：部分执行时段同时计入多个目标，各目标合计 ${hm(total)}，比总实际投入多 ${hmShort(overlap)}，占比合计 ${shares.reduce((a, b) => a + b, 0).toFixed(1)}%。`)
      : null,
    T(breakdownNote(), { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Breakdown note' }),
  )
}

function trendCard(width) {
  const p = d()
  const chartW = width - 64 - 440 - 24 - 32 - AXIS_W - GAP
  const header = (showLegend = true) =>
    row(
      'Trend header',
      { gap: 8, items: 'center' },
      T(p.trend.title, { size: 'lg', weight: 600 }),
      spacer(),
      showLegend ? legend('实际', C.inPlan, 'pill') : null,
      showLegend ? legend('预计', C.planned, 'dash') : null,
    )
  if (S.loading)
    return card('Trend', { gap: 12 }, header(), row('Trend summary', { gap: 20 }, sk(120), sk(160)), sk('fill', 'Block', CHART_H + 22), sk(240))
  if (S.empty) {
    const zero = p.trend.slots.map((s) => ({ ...s, inPlan: 0, outPlan: 0, planned: 0 }))
    return card(
      'Trend',
      { gap: 12 },
      header(false),
      row(
        'Trend body',
        { gap: GAP, items: 'start', w: 'fill' },
        yAxis(p.trend.max, p.trend.ticks),
        Frame(
          { name: 'Empty trend', w: chartW, h: CHART_H + 22 },
          trendPlot('Empty', zero, { max: p.trend.max, ticks: p.trend.ticks, w: chartW, empty: true }),
          Frame(
            { name: 'Empty state', position: 'absolute', x: 0, y: 0, w: chartW, h: CHART_H, flex: 'col', items: 'center', justify: 'center', gap: 6 },
            Icon('chart-spline', 24, 'subtle-foreground'),
            T('还没有可比较的周期', { size: 'sm', weight: 500, color: 'foreground-soft', name: 'Empty title' }),
          ),
        ),
      ),
      T(p.trend.note, { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Trend note' }),
    )
  }
  const slots = p.trend.slots
  const peak = slots.reduce((best, s) => (s.inPlan > best.inPlan ? s : best), slots[0])
  const complete = slots.filter((s) => !s.incomplete)
  const avg = Math.round(sum(complete, (s) => s.inPlan) / complete.length)
  const avgLabel = p.key === 'month' ? '完整月均' : p.key === 'week' ? '周均' : '完整日均'
  return card(
    'Trend',
    { gap: 12 },
    header(),
    row('Trend summary', { gap: 20, items: 'center', w: 'fill' }, summaryChip('chart-spline', `${avgLabel} ${hm(avg)}`), summaryChip('clock', `最高 ${peak.label} ${hm(peak.inPlan)}`)),
    row('Trend body', { gap: GAP, items: 'start', w: 'fill' }, yAxis(p.trend.max, p.trend.ticks), trendPlot('Trend', slots, { max: p.trend.max, ticks: p.trend.ticks, w: chartW })),
    T(p.trend.note, { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Trend note' }),
  )
}

// 日期选择浮层（时间样式方案 2）：点击胶囊打开；范围只在浮层里显示
function datePicker() {
  const cells = []
  for (let i = 0; i < 42; i++) {
    // 2026-11-01 是周日；周一开始的 6×7 网格从 10-26 起
    const start = new Date(Date.UTC(2026, 9, 26))
    const dt = new Date(start.getTime() + i * 86400000)
    const month = dt.getUTCMonth() + 1
    const day = dt.getUTCDate()
    const inMonth = month === 11
    const today = inMonth && day === 16
    const past = inMonth && day <= 16
    cells.push(
      Frame(
        { name: `Day/${month}/${day}`, flex: 'col', items: 'center', justify: 'center', w: 'fill', h: 32, rounded: rad('sm'), bg: today ? col('accent') : undefined, stroke: today ? col('primary') : undefined, strokeWidth: today ? 1 : undefined },
        T(`${day}`, { size: 'xs', weight: today ? 600 : 400, color: !inMonth || !past ? 'muted-foreground' : today ? 'accent-foreground' : 'foreground', name: 'Day' }),
      ),
    )
  }
  const weekHead = ['一', '二', '三', '四', '五', '六', '日'].map((w) =>
    Frame({ name: `Weekday/${w}`, flex: 'row', items: 'center', justify: 'center', w: 'fill', h: 18 }, T(w, { size: 'xs', color: 'muted-foreground', name: 'Weekday' })),
  )
  return Frame(
    { name: 'Popover/日期选择', position: 'absolute', x: 281, y: 172, w: 360, h: 'hug', p: 16, bg: col('card'), stroke: col('border'), rounded: rad('lg'), flex: 'col', gap: 12 },
    row('Picker head', { gap: 8, items: 'center' }, T('选择统计周期', { size: 'xs', color: 'muted-foreground' }), spacer(), Inst('IconButton', { Icon: 'Close', Variant: 'Plain', State: 'Default' })),
    row(
      'Month nav',
      { gap: 8, items: 'center' },
      Inst('IconButton', { Icon: 'ChevronLeft', Variant: 'Plain', State: 'Default' }),
      T('2026年', { size: 'xs', color: 'muted-foreground', name: 'Year' }),
      T('11月', { size: 'lg', weight: 600, name: 'Month' }),
      spacer(),
      Inst('IconButton', { Icon: 'ChevronRight', Variant: 'Plain', State: 'Default' }),
    ),
    Frame({ name: 'Weekdays', flex: 'row', gap: 0, w: 'fill', h: 'hug' }, weekHead),
    Frame({ name: 'Calendar', flex: 'col', gap: 2, w: 'fill', h: 'hug' }, [0, 1, 2, 3, 4, 5].map((r) => row(`Week/${r + 1}`, { gap: 2, w: 'fill', items: 'stretch' }, cells.slice(r * 7, r * 7 + 7)))),
    divider(),
    row('Picker footer', { gap: 8, items: 'center' }, T('11月1日–11月30日 · 截至 11月16日', { size: 'xs', color: 'muted-foreground', name: 'Range' }), spacer(), btn('Link', '今天')),
  )
}

// 范围筛选浮层：不改变统计维度，只收窄目标或类别
function scopeMenu(width) {
  const labels = dim() === 'category' ? ['全部类别', '学习', '复习', '实践', '工作', '规划'] : ['全部目标', 'Java 后端', '数据库专项', 'DevOps', '未归属']
  return Frame(
    { name: 'Popover/范围', position: 'absolute', x: width - 48 - 228, y: 172, w: 228, h: 'hug', p: 4, bg: col('card'), stroke: col('border'), rounded: rad('md'), flex: 'col', gap: 0 },
    labels.map((label, i) => Inst('Menu/Option', { Kind: 'Single', Checked: i === 0 ? 'True' : 'False', State: 'Default', Label: label, w: 220 })),
  )
}

// ---------- 画板 ----------
export function stats({ width, height, name, st = {} }) {
  S = st
  const p = d()
  const page = Frame(
    { name, flex: 'col', w: width, h: height ?? 'hug', bg: col('background'), overflow: height ? 'hidden' : undefined },
    Inst('Shell/TopBar', { Page: 'stats', Connection: st.connection ?? (isOff() ? 'Unavailable' : 'Connected'), GoalCount: 'Shown', w: 'fill' }),
    Frame(
      { name: 'Body', flex: 'col', gap: 16, w: 'fill', h: 'hug', px: 32, pt: 12, pb: 24 },
      pageHeader(),
      filterBar(width),
      st.banner ?? (isOff() ? alert('Danger', '无法连接本地服务。统计可能已过期；筛选与日期切换已暂停，连接恢复后会重新读取。') : null),
      kpiStrip(),
      !S.empty && !S.noExecution && !S.loading && p.badge && !isOff() ? unfinishedNote() : null,
      mainChart(width),
      Frame(
        { name: 'Breakdown row', flex: 'row', items: 'stretch', gap: 24, w: 'fill', h: 'hug' },
        donutCard(width),
        trendCard(width),
      ),
    ),
    st.picker ? Frame({ name: 'Popover layer', position: 'absolute', x: 0, y: 0, w: width, h: height ?? 900 }, datePicker()) : null,
    st.filterOpen ? Frame({ name: 'Popover layer', position: 'absolute', x: 0, y: 0, w: width, h: height ?? 900 }, scopeMenu(width)) : null,
    st.toast ? Frame({ name: 'Toast layer', position: 'absolute', x: 0, y: 64, w: width, h: 40, flex: 'row', justify: 'center' }, st.toast) : null,
  )
  S = {}
  return page
}

export const STATS_ARTBOARDS = [
  { name: 'stats / 1440×900', width: 1440, x: 0, y: 0, jsx: () => stats({ width: 1440, height: 900, name: 'stats / 1440×900' }) },
  { name: 'stats / 1366×768', width: 1366, x: 1600, y: 0, jsx: () => stats({ width: 1366, height: 768, name: 'stats / 1366×768' }) },
  { name: 'stats / 1366 / 全高', width: 1366, x: 3126, y: 0, jsx: () => stats({ width: 1366, name: 'stats / 1366 / 全高' }) },
]
