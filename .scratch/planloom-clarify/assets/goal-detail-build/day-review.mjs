// day-review 页面画板（day-review 设计 ticket 31）。版面沿用 day-plan：全宽日期工具栏 + 三栏工作区
// （时间轴 128 | 16 | 计划项 | 20 | 选中计划项详情 430），事实修正复用 day-plan 已确认的详情栏（用户决定）。
// 复盘特有内容：工具栏的复盘确认状态与「确认今日复盘 / 确认该日复盘」（04 Q10、Q11）；计划项之前的待核对提醒（未结束计时、仍为进行中，04 Q14.2）
// 与复盘概况（04 Q13 四口径）；计划项行以计划与实际对比替换实际耗时列（04 Q12）；时间轴两轨为「计划」「实际」。
// 示例场景：2026-11-16 周一 22:30（今天，业务日到次日 04:00 结束）复盘当天；正式计划第 3 版，选中第 3 项。
// 计划项沿用 day-plan 的 7 项，执行事实改写为当晚情况；新增的示例数据（不是需求事实）在 ticket 31 Comments 中注明。
// 颜色分工沿用 day-plan：类别色只表示活动标签；执行状态用文字加圆点；选中用主色；提醒用琥珀色。计划与实际的差值不着色，不作评价。
import { Frame, T, Icon, col, rad, hex, Inst } from './lib.mjs'
import { card, row, spacer, btn, badge } from './page.mjs'
import { CATEGORY } from './components.mjs'
import { dayPlan, ITEMS, TL } from './day-plan.mjs'

// ---------- 示例数据 ----------
// segs：有效执行时段 [开始, 结束]（小时数）；running：计时中的开始时刻；planned、spent：计划与实际分钟数（spent 不含未结束时段）
const patch = {
  1: { status: 'Done', actual: '50 分钟', planned: 50, spent: 50, segs: [[8.5, 9 + 20 / 60]], reviewConfirm: false, reviewed: '第 2 轮已达标' },
  2: { status: 'Done', actual: '1 小时 25 分', planned: 90, spent: 85, segs: [[9.5, 10 + 55 / 60]] },
  3: { status: 'Undone', actual: '45 分钟', planned: 50, spent: 45, segs: [[11 + 10 / 60, 11 + 55 / 60]] },
  4: { status: 'InProgress', actual: '45 分钟', planned: 40, spent: 45, segs: [[13.5, 14.25]], running: null, overtime: false },
  5: { status: 'Done', actual: '55 分钟', planned: 50, spent: 55, segs: [[14 + 20 / 60, 15.25]], due: false },
  6: { status: 'NotStarted', planned: 40, spent: 0, segs: [], conflict: null },
  7: { status: 'InProgress', planned: 90, spent: 0, segs: [], running: '计时中 03:25:10', runFrom: 19 + 5 / 60 },
}
export const ITEMS_REVIEW = ITEMS.map((it) => ({ ...it, ...patch[it.id] }))

export const NOW = 22.5
// 计划外活动：第二条关联原任务并标记为复习（06 Q24），复习达标尚未确认
export const UNPLANNED = [
  { time: '12:40–13:10', dur: '30 分钟', cat: '实践', title: '排查本地 MySQL 连接问题', meta: '关联任务：实现订单接口', actual: '30 分钟', segs: [[12 + 40 / 60, 13 + 10 / 60]] },
  { time: '17:20–17:50', dur: '30 分钟', cat: '复习', title: '回看 JVM 内存模型笔记', review: '复习 · 第 1 轮', meta: '关联任务：JVM 内存模型', actual: '30 分钟', segs: [[17 + 20 / 60, 17 + 50 / 60]], action: btn('Link', '确认复习达标') },
]

const hm = (m) => (m >= 60 ? `${Math.floor(m / 60)} 小时${m % 60 ? ` ${m % 60} 分` : ''}` : `${m} 分钟`)

// ---------- 计划与实际对比列（替换 day-plan 的实际耗时列，宽度相同）----------
// 有效执行时段之和与本项计划时段长度对比（04 Q12）；未记录耗时不等于零（04 Q1.3）；未结束时段不计入（04 Q14.5）
function compare(it) {
  const box = (...kids) => Frame({ name: 'Actual', flex: 'col', gap: 0, w: 108, h: 'hug' }, ...kids)
  if (it.running) return box(T(it.running, { size: 'sm', weight: 500, color: 'info-foreground', name: 'Running' }), T('未结束，不计入', { size: 'xs', color: 'warning', name: 'Caption' }))
  if (!it.spent) return box(T('未记录耗时', { size: 'sm', color: 'muted-foreground', name: 'Value' }))
  const d = it.spent - it.planned
  return box(
    T(it.actual, { size: 'sm', color: 'foreground-soft', name: 'Value' }),
    T(d === 0 ? '与计划一致' : `比计划${d > 0 ? '多' : '少'} ${hm(Math.abs(d))}`, { size: 'xs', color: 'muted-foreground', name: 'Caption' }),
  )
}

// ---------- 计划 / 实际 双轨时间轴 ----------
// 宽 128：左内边距 4 | 刻度 38 | 5 | 计划轨 35 | 5 | 实际轨 34 | 右内边距 7；时间坐标、刻度与当前时刻与 day-plan 相同。
// 计划轨为正式计划项（类别强调色）；实际轨为有效执行时段：计划内用类别强调色，计划外用类别底色加强调色细边框，计时中的时段画到当前时刻。
// 选中计划项在两轨中都为主色 2px 描边。
const { y, fmt, abs, tick, TX, TW, DAY_START } = TL
const PX = TX + TW + 5
const PW = 35
const RX = PX + PW + 5
const RW = 34
const bgc = (cat) => col(`label-${CATEGORY[cat]}`)
const acc = (cat) => col(`label-${CATEGORY[cat]}-accent`)
const accHex = (cat) => hex(`label-${CATEGORY[cat]}-accent`)

export function reviewTimeline({ items, unplanned, now, selected, selectedUnplanned, hoverUnplanned }) {
  const H = y(DAY_START + 24) + 10 + 8
  const sel = (it) => (it.id === selected ? [{ color: hex('primary'), weight: 2, align: 'outside' }] : undefined)
  const block = (name, x, w, s, e, p) => abs(name, x, y(s) + 1, w, Math.max(4, y(e) - y(s) - 2), { rounded: rad('xs'), ...p })
  return Frame(
    { name: 'Timeline', w: 128, h: H, bg: col('card'), stroke: col('page-day-border'), rounded: rad('lg') },
    abs('Head/时间', TX, 8, TW, 18, {}, tick('时间')),
    abs('Head/计划', PX, 8, PW, 18, { flex: 'row', justify: 'center' }, tick('计划')),
    abs('Head/实际', RX, 8, RW, 18, { flex: 'row', justify: 'center' }, tick('实际')),
    [4, 8, 12, 16, 20, 28].map((t) => abs(`Tick/${fmt(t)}`, TX, y(t) - 9, TW, 18, {}, tick(fmt(t)))),
    abs('Tick/次日 00:00', TX, y(24) - 9, TW, 36, { flex: 'col' }, tick('00:00'), tick('次日')),
    // 两轨的浅色底，便于看出空白时段
    abs('Track/计划', PX, y(DAY_START), PW, y(DAY_START + 24) - y(DAY_START), { bg: col('muted'), rounded: rad('xs') }),
    abs('Track/实际', RX, y(DAY_START), RW, y(DAY_START + 24) - y(DAY_START), { bg: col('muted'), rounded: rad('xs') }),
    items.map((it) => block(`Plan/${it.id}`, PX, PW, it.start, it.end, { bg: acc(it.cat), strokes: sel(it) })),
    items.flatMap((it) => [
      ...it.segs.map(([s, e], i) => block(`Actual/${it.id}.${i + 1}`, RX, RW, s, e, { bg: acc(it.cat), strokes: sel(it) })),
      it.runFrom ? block(`Actual/${it.id} running`, RX, RW, it.runFrom, now, { bg: acc(it.cat), strokes: sel(it) }) : null,
    ]),
    // 选中的计划外活动同样为主色 2px 描边（ticket 42）；悬停的计划外活动加 ring 描边并配合悬停说明（批次 3）
    unplanned.flatMap((u, k) => u.segs.map(([s, e]) => block(`Actual/unplanned ${k + 1}`, RX, RW, s, e, { bg: bgc(u.cat), strokes: [u.title === selectedUnplanned ? { color: hex('primary'), weight: 2, align: 'outside' } : { color: accHex(u.cat), weight: 1, align: 'inside' }, ...(u.title === hoverUnplanned ? [{ color: hex('ring'), weight: 2, align: 'outside' }] : [])] }))),
    // now 为 null 时不画当前时刻（过去业务日）
    now == null ? null : abs('Now label', TX, y(now) - 9, TW, 18, { bg: col('card') }, tick(fmt(now), 'destructive', 500)),
    now == null ? null : abs('Now line', PX, y(now), RX + RW - PX, 1.5, { bg: col('destructive') }),
  )
}

// ---------- 待核对提醒（04 Q14.2）----------
// 该日仍在运行的计时与仍为进行中的计划项；不阻止复盘确认（确认只代表当时的记录情况，04 Q11.3）
// off：断连时禁用提交操作（修正结束时刻、现在停止），页内定位不受影响
export function attention({ timers, inProgress, off, confirmed }) {
  const line = (text, ...acts) => row('Line', { gap: 8 }, T(text, { size: 'sm', color: 'foreground', w: 'fill', name: 'Text' }), ...acts)
  return Frame(
    { name: 'Attention', flex: 'row', items: 'start', gap: 10, w: 'fill', h: 'hug', px: 14, py: 12, rounded: rad('md'), bg: col('warning-soft') },
    Frame({ name: 'Icon wrap', flex: 'row', items: 'center', w: 16, h: 22 }, Icon('triangle-alert', 16, 'warning')),
    Frame(
      { name: 'Body', flex: 'col', gap: 6, w: 'fill', h: 'hug' },
      T(`${timers.length + inProgress.length} 项待核对`, { size: 'base', weight: 500, color: 'warning', name: 'Title' }),
      timers.map(([title, from]) => line(`「${title}」的计时仍在运行，开始于 ${from}`, btn('Link', '修正结束时刻', off ? 'Disabled' : 'Default'), btn('Secondary', '现在停止', off ? 'Disabled' : 'Default'))),
      inProgress.map(([title, last]) => line(`「${title}」仍为进行中，最近执行时段 ${last}`, btn('Link', '定位到计划项'))),
      confirmed ? null : T('可先确认复盘，计时和执行状态不会自动改变。', { size: 'xs', color: 'foreground-soft', w: 'fill', name: 'Note' }),
    ),
  )
}

export const ATTENTION = { timers: [['算法练习：二叉树遍历', '19:05']], inProgress: [['Docker 入门：镜像与容器', '13:30–14:15']] }

// ---------- 复盘概况（04 Q13 四口径）----------
// 计划预计时长取业务日结束时最后有效正式版本（04 Q12）；业务日结束前按当前版本，注明尚未结束
export function overview(o) {
  return card(
    'Review overview',
    { gap: 10, stroke: col('page-day-border') },
    row('Header', { gap: 8, pl: 4 }, T('复盘概况', { size: 'lg', weight: 600 }), spacer(), T(o.caption, { size: 'xs', color: 'muted-foreground', name: 'Caption' })),
    Frame(
      { name: 'Stats', flex: 'row', w: 'fill', h: 'hug', bg: col('secondary'), rounded: rad('md') },
      o.stats.map(([l, v, sub], i) =>
        Frame(
          { name: `Stat/${l}`, flex: 'col', gap: 2, w: 'fill', h: 'hug', px: 14, py: 10, strokeWeights: i ? { top: 0, right: 0, bottom: 0, left: 1 } : undefined, stroke: i ? col('border') : undefined },
          T(l, { size: 'xs', color: 'muted-foreground', name: 'Label' }),
          T(v, { size: 'xl', weight: 600, name: 'Value' }),
          sub ? T(sub, { size: 'xs', color: 'muted-foreground', name: 'Sub' }) : null,
        ),
      ),
    ),
    T(o.note, { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Note' }),
  )
}

export const OVERVIEW = {
  caption: '业务日至次日 04:00 结束',
  stats: [
    ['计划预计时长', '6 小时 50 分', null],
    ['计划内实际投入', '4 小时 40 分', '5 项计划项有记录'],
    ['计划外实际投入', '1 小时', '2 条计划外活动'],
    ['总实际投入', '5 小时 40 分', null],
  ],
  note: '计划预计时长以业务日结束时最后有效的正式版本为准；1 个未结束的执行时段（19:05 起）尚未计入实际投入。',
}

// ---------- 画板 ----------
// st 覆盖 dayPlan 的状态参数；默认值即本 ticket 的默认页面（今天、复盘未确认）
// 状态变体（ticket 42）另用：now（null 为过去业务日，不画当前时刻）、selectedUnplanned（时间轴同步描边）
export function dayReview({ width, height, name, st = {} }) {
  const items = st.items ?? ITEMS_REVIEW
  const unplanned = st.unplanned ?? UNPLANNED
  return dayPlan({
    width,
    height,
    name,
    st: {
      mode: 'review',
      items,
      unplanned,
      actual: compare,
      date: ['16日', '星期一', badge('Neutral', '复盘 · 未确认', 'Soft', 'Md')],
      actions: [btn('Ghost', '返回日计划'), btn('Primary', '确认今日复盘')],
      timelineNode: reviewTimeline({ items, unplanned, now: 'now' in st ? st.now : NOW, selected: st.selected === undefined ? 3 : st.selected, selectedUnplanned: st.selectedUnplanned, hoverUnplanned: st.hoverUnplanned }),
      beforeList: [attention(ATTENTION), overview(OVERVIEW)],
      ...st,
    },
  })
}

export const DAY_REVIEW_ARTBOARDS = [
  { name: 'day-review / 1440×900', width: 1440, x: 0, y: 0, jsx: () => dayReview({ width: 1440, height: 900, name: 'day-review / 1440×900' }) },
  { name: 'day-review / 1366×768', width: 1366, x: 1600, y: 0, jsx: () => dayReview({ width: 1366, height: 768, name: 'day-review / 1366×768' }) },
  { name: 'day-review / 1440 / 全高', width: 1440, x: 3126, y: 0, jsx: () => dayReview({ width: 1440, name: 'day-review / 1440 / 全高' }) },
  { name: 'day-review / 1366 / 全高', width: 1366, x: 4726, y: 0, jsx: () => dayReview({ width: 1366, name: 'day-review / 1366 / 全高' }) },
]
