// day-plan 页面画板（day-plan 设计 ticket 26）。版面沿用 goal-detail 的 32 + 912 + 24 + 440 + 32：
// 左栏为缩略时间轴与计划项列表、计划外活动，右栏为常驻的选中计划项详情（页面信息栏，不是侧边浮层）。
// 示例场景与数据取自已删除的 v1 提示词（be43f6d），按已确认的规则修订：11月16日 周一（今天），当前时刻 14:20，日界 04:00，
// 正式计划第 3 版，选中第 3 个计划项。目标路径沿用 goal-detail 的「Java 后端」；「DevOps」目标为示例数据。
// 颜色分工（2026-11-16 用户确认）：类别色（color/label-*）只表示活动标签——计划项整行与作息色带用底色，时间轴计划项块用强调色；
// 执行状态用 Exec/Status 的文字加圆点；选中用主色左侧细条加细描边；警示用 Alert/Inline。四者互不覆盖。
import { Frame, T, Svg, col, rad, hex, Inst } from './lib.mjs'
import { card, row, spacer, divider, btn, badge, overlay } from './page.mjs'
import { EXEC, CATEGORY } from './components.mjs'

// ---------- 示例数据 ----------
// 有效作息（v1 提示词）：[开始, 结束, 活动标签, 固定占用]；时刻用小时数，次日时刻加 24
export const SCHEDULE = [
  [4, 7.5, '睡眠'],
  [7.5, 8, '用餐'],
  [8, 9.5, '复习'],
  [9.5, 11, '实践'],
  [11, 12, '学习'],
  [12, 12.5, '用餐'],
  [12.5, 13.5, '休息'],
  [13.5, 16, '实践'],
  [16, 17, '工作', true],
  [17, 18, '学习'],
  [18, 19, '用餐'],
  [19, 21.5, '学习'],
  [21.5, 23, '自由'],
  [23, 28, '睡眠'],
]

export const ITEMS = [
  { id: 1, start: 8.5, end: 9 + 20 / 60, time: '08:30–09:20', dur: '50 分钟', cat: '复习', review: '复习 · 第 2 轮', title: 'MySQL 索引原理', goal: null, status: 'Done', actual: '50 分钟', reviewConfirm: true },
  { id: 2, start: 9.5, end: 11, time: '09:30–11:00', dur: '1 小时 30 分', cat: '实践', title: '实现订单接口', goal: 'Java 后端 · 项目实践', status: 'Done', actual: '1 小时 25 分' },
  { id: 3, start: 11 + 10 / 60, end: 12, time: '11:10–12:00', dur: '50 分钟', cat: '学习', title: '刷 MySQL 面试题', goal: 'Java 后端 · 面试准备', tags: ['时间不够'], status: 'Undone', actual: '45 分钟' },
  { id: 4, start: 13.5, end: 14 + 10 / 60, time: '13:30–14:10', dur: '40 分钟', cat: '实践', title: 'Docker 入门：镜像与容器', goal: 'DevOps', status: 'InProgress', running: '计时中 00:50:12', overtime: true },
  { id: 5, start: 14 + 20 / 60, end: 15 + 10 / 60, time: '14:20–15:10', dur: '50 分钟', cat: '实践', title: '编写订单服务单元测试', goal: 'Java 后端 · 项目实践', status: 'NotStarted', due: true },
  { id: 6, start: 16.5, end: 17 + 10 / 60, time: '16:30–17:10', dur: '40 分钟', cat: '学习', title: '整理面试笔记', goal: 'Java 后端 · 面试准备', status: 'NotStarted', conflict: '排程冲突：占用固定活动（工作 16:00–17:00）' },
  { id: 7, start: 19, end: 20.5, time: '19:00–20:30', dur: '1 小时 30 分', cat: '学习', title: '算法练习：二叉树遍历', goal: 'Java 后端 · 面试准备', status: 'NotStarted' },
]

const UNPLANNED = [{ time: '12:40–13:10', dur: '30 分钟', cat: '实践', title: '排查本地 MySQL 连接问题', meta: '关联任务：实现订单接口', actual: '30 分钟' }]

const NOW = 14 + 20 / 60
const bg = (cat) => col(`label-${CATEGORY[cat]}`)
const accent = (cat) => col(`label-${CATEGORY[cat]}-accent`)
const metaText = (it) => [it.goal, it.cat].filter(Boolean).join(' · ')

// 当前画板的状态参数
let S = {}

// ---------- 日期工具栏 ----------
// 横跨整个工作区（x 32–1408），直接放在页面背景上；第一行日期与页面操作，第二行正式计划摘要
export const sep = () => Frame({ name: 'Separator', w: 1, h: 12, bg: col('border-strong') })

function summary() {
  if (S.summary !== undefined) return S.summary
  const items = S.items ?? ITEMS
  const n = (k) => items.filter((it) => it.status === k).length
  const life = items.filter((it) => it.life).length
  return row(
    'Day plan summary',
    { gap: 12 },
    T(S.version ?? '正式计划 · 第 3 版', { size: 'sm', color: 'foreground-soft', name: 'Plan version' }),
    sep(),
    T(`共 ${items.length} 项${life ? `（含生活计划项 ${life}）` : ''}`, { size: 'sm', color: 'foreground-soft', name: 'Total' }),
    sep(),
    row(
      'Status counts',
      { gap: 14, w: 'hug' },
      ['Done', 'InProgress', 'Undone', 'NotStarted'].map((k) =>
        row(`Count/${k}`, { gap: 6, w: 'hug' }, Frame({ name: 'Dot', w: 7, h: 7, rounded: rad('full'), bg: col(EXEC[k][0]) }), T(`${EXEC[k][1]} ${n(k)}`, { size: 'sm', color: 'muted-foreground' })),
      ),
    ),
  )
}

// 日期与日期切换：day-draft 沿用（11-17 不是今天时「今天」为 Default）
export function dateHeading(day = '16日', weekday = '星期一', ...extra) {
  return Frame(
    { name: 'Date', flex: 'col', gap: 0, w: 'hug', h: 'hug' },
    T('2026 年 11 月', { size: 'xs', color: 'muted-foreground', name: 'Month' }),
    row('Day line', { gap: 8, w: 'hug', items: 'end' }, T(day, { size: '3xl', weight: 600, name: 'Day' }), Frame({ name: 'Weekday wrap', flex: 'row', w: 'hug', h: 'hug', pb: 4, gap: 10, items: 'center' }, T(weekday, { size: 'base', color: 'muted-foreground', name: 'Weekday' }), ...extra)),
  )
}

export function dateNav(today = 'Current') {
  return row(
    'Date nav',
    { gap: 8, w: 'hug' },
    Inst('IconButton', { Icon: 'ChevronLeft', Variant: 'Outline', State: 'Default' }),
    Inst('IconButton', { Icon: 'ChevronRight', Variant: 'Outline', State: 'Default' }),
    Inst('Pill/Today', { State: today }),
    Inst('IconButton', { Icon: 'CalendarDays', Variant: 'Outline', State: 'Default' }),
  )
}

function toolbar() {
  return Frame(
    { name: 'Date toolbar', flex: 'col', gap: 14, w: 'fill', h: 'hug', pt: 2, pb: 2 },
    row(
      'Toolbar main',
      { gap: 20, items: 'end' },
      dateHeading(...(S.date ?? [])),
      dateNav(S.today),
      spacer(),
      row('Page actions', { gap: 8, w: 'hug' }, S.actions ?? [btn('Link', '编辑当日作息例外'), btn('Ghost', '版本历史'), btn('Secondary', '开始复盘')]),
    ),
    summary(),
  )
}

// ---------- 双轨缩略时间轴 ----------
// 宽 128：左内边距 4 | 刻度 38 | 5 | 活动轨 45 | 5 | 任务轨 24 | 右内边距 7。两轨共用同一时间坐标：
// 从配置的日界起按业务日实际时长等比例显示（示例 04:00 到次日 04:00，轨道高 608，每小时约 25.3px）；轴长不写死 24 小时
const TRACK_H = 608
const DAY_START = 4
const PPH = TRACK_H / 24
const HEAD = 30
const PAD = 10
const y = (h) => Math.round(HEAD + PAD + (h - DAY_START) * PPH)
const fmt = (h) => `${String(Math.floor(h) % 24).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`
const abs = (name, x, top, w, h, p = {}, ...kids) => Frame({ name, position: 'absolute', x, y: top, w, h, ...p }, ...kids)
const TX = 4
const TW = 38
const AX = TX + TW + 5
const AW = 45
const KX = AX + AW + 5
const KW = 24
const tick = (text, color = 'muted-foreground', weight = 400) => T(text, { size: 'xs', weight, color, name: 'Label' })
// 供 day-review 的「计划 / 实际」双轨时间轴复用同一时间坐标与刻度
export const TL = { y, fmt, abs, tick, TX, TW, TRACK_H, DAY_START, PAD }

// 固定占用：斜线纹理（方形画布裁剪到时段大小）
export function hatch(w, h) {
  const side = Math.max(w, h)
  const paths = []
  for (let k = -side; k < side; k += 6) paths.push({ d: `M${k} ${side}L${k + side} 0`, stroke: hex('connector'), width: 1 })
  return Svg('Hatch', w, h, paths)
}

// 任务轨块：类别强调色，无文字与图标；选中为主色 2px 描边，悬停同步为 ring 色 2px 描边
function block(it, selected, hover) {
  const st = it.id === selected ? 'primary' : it.id === hover ? 'ring' : null
  return abs(`Task/${it.id}`, KX, y(it.start) + 1, KW, Math.max(4, y(it.end) - y(it.start) - 2), {
    bg: accent(it.cat),
    rounded: rad('xs'),
    strokes: st ? [{ color: hex(st), weight: 2, align: 'outside' }] : undefined,
  })
}

// items、schedule、now 默认为 day-plan 的示例；now 为 null 时不画当前时刻（如查看未来日期的草稿）
// hoverActivity：悬停的作息块（「时刻 标签」），块以 ring 色描边并配合悬停说明解释语义（固定占用等，批次 3）
export function timeline({ items = ITEMS, schedule = SCHEDULE, now = NOW, selected, hover, hoverActivity, unconfigured } = {}) {
  const H = y(DAY_START + 24) + PAD + 8
  return Frame(
    { name: 'Timeline', w: 128, h: H, bg: col('card'), stroke: col('page-day-border'), rounded: rad('lg') },
    // 轨道标题：独立一行，不与 04:00 刻度重叠
    abs('Head/时间', TX, 8, TW, 18, {}, tick('时间')),
    abs('Head/活动', AX, 8, AW, 18, { flex: 'row', justify: 'center' }, tick('活动')),
    abs('Head/任务', KX, 8, KW, 18, { flex: 'row', justify: 'center' }, tick('任务')),
    [4, 8, 12, 16, 20, 28].map((t) => abs(`Tick/${fmt(t)}`, TX, y(t) - 9, TW, 18, {}, tick(fmt(t)))),
    // 跨午夜刻度用双行：00:00 / 次日
    abs('Tick/次日 00:00', TX, y(24) - 9, TW, 36, { flex: 'col' }, tick('00:00'), tick('次日')),
    schedule.map(([s, e, label, fixed]) => {
      const h = y(e) - y(s) - 2
      return abs(
        `Activity/${fmt(s)} ${label}`,
        AX,
        y(s) + 1,
        AW,
        h,
        { bg: bg(label), rounded: rad('xs'), overflow: 'hidden', strokes: hoverActivity === `${fmt(s)} ${label}` ? [{ color: hex('ring'), weight: 2, align: 'outside' }] : undefined },
        fixed ? abs('Fixed', 0, 0, AW, h, {}, hatch(AW, h)) : null,
        // 放不下文字的短时段只留色块，名称在悬停说明中显示；不旋转、不缩小文字
        h >= 18 ? abs('Label wrap', 0, 0, AW, h, { flex: 'row', items: 'center', justify: 'center' }, T(label, { size: 'xs', color: 'neutral-foreground', name: 'Label' })) : null,
      )
    }),
    // 作息未配置：不显示虚构的作息色带（06 Q31.6）
    unconfigured ? abs('Unconfigured', AX, y(DAY_START) + 1, AW, TRACK_H - 2, { rounded: rad('xs'), stroke: col('border-strong'), flex: 'col', items: 'center', pt: 8 }, T('未配置', { size: 'xs', color: 'muted-foreground', name: 'Label' })) : null,
    items.map((it) => block(it, selected, hover)),
    // 当前时刻：刻度列显示时刻，细线横跨两条轨道；静态，不闪烁
    now == null ? null : abs('Now label', TX, y(now) - 9, TW, 18, { bg: col('card') }, tick(fmt(now), 'destructive', 500)),
    now == null ? null : abs('Now line', AX, y(now), KX + KW - AX, 1.5, { bg: col('destructive') }),
  )
}

// ---------- 计划项列表 ----------
// 行结构固定：时段 | 名称与归属、提示 | 执行状态与实际耗时 | 当前状态下可执行的操作。点击行主体（操作控件以外）选中并显示右侧详情
const ACTUAL_W = 108
const REVIEW_PLAN_NOTE = '计划层修改请在日计划中进行'
const ACTION_W = 92

function actual(it) {
  // day-review 以计划与实际对比替换本列
  if (S.actual) return S.actual(it)
  if (it.life && !it.actual)
    return Frame({ name: 'Actual', flex: 'col', gap: 0, w: ACTUAL_W, h: 'hug' }, T('未记录', { size: 'sm', color: 'muted-foreground', name: 'Value' }), T('可选记录', { size: 'xs', color: 'muted-foreground', name: 'Caption' }))
  if (it.running)
    return Frame(
      { name: 'Actual', flex: 'col', gap: 0, w: ACTUAL_W, h: 'hug' },
      T(it.running, { size: 'sm', weight: 500, color: 'info-foreground', name: 'Running' }),
      it.overtime ? T('已超出计划时长', { size: 'xs', color: 'warning', name: 'Overtime' }) : null,
    )
  return Frame(
    { name: 'Actual', flex: 'col', gap: 0, w: ACTUAL_W, h: 'hug' },
    T(it.actual ? `实耗 ${it.actual}` : '未记录耗时', { size: 'sm', color: it.actual ? 'foreground-soft' : 'muted-foreground', name: 'Value' }),
  )
}

// 复盘页（review）只保留停止运行中的计时，不从复盘页开始新的计时
// 已完成：不显示计时（再次计时须先明确恢复执行，04 Q21.5）；已完成的复习计划项提供「确认复习达标」
function action(it) {
  const off = S.offline
  const kid =
    it.reviewed ? T(it.reviewed, { size: 'xs', color: 'success-foreground', name: 'Reviewed' })
    : it.status === 'Done'
      ? it.reviewConfirm ? btn('Link', '确认复习达标', off ? 'Disabled' : 'Default') : null
      : S.mode === 'past' || S.mode === 'future' || (S.mode === 'review' && !it.running) ? null
      : Inst('Timer/Button', { State: off || it.timerDisabled ? 'Disabled' : it.running ? 'Running' : 'Idle' })
  return Frame({ name: 'Action', flex: 'row', items: 'center', justify: 'end', w: ACTION_W, h: 36 }, kid)
}

function planItem(it) {
  const selected = it.id === S.selected
  const hovered = it.id === S.hover
  return Frame(
    {
      name: `Plan item/${it.id}`, flex: 'row', w: 'fill', h: 'hug', bg: bg(it.cat), rounded: rad('md'), overflow: 'hidden',
      strokes: selected ? [{ color: hex('primary'), weight: 1, align: 'inside' }] : hovered ? [{ color: hex('ring'), weight: 1, align: 'inside' }] : undefined,
    },
    Frame({ name: 'Selection', w: 3, h: 'fill', bg: selected ? col('primary') : undefined }),
    Frame(
      { name: 'Content', flex: 'col', gap: 4, w: 'fill', h: 'hug', pl: 9, pr: 8, py: 8 },
      row(
      'Main',
      { gap: 12, items: 'center' },
      Frame({ name: 'Time', flex: 'col', gap: 0, w: 92, h: 'hug' }, T(it.time, { size: 'base', weight: 500, name: 'Range' }), T(it.dur, { size: 'xs', color: 'muted-foreground', name: 'Duration' })),
      Frame(
        { name: 'Body', flex: 'col', gap: 2, w: 'fill', h: 'hug' },
        // 宽度不足（1366）时提示徽标换到下一行，不压住右侧状态列
        row(
          'Title line',
          { gap: 6, wrap: true, rowGap: 4 },
          it.review ? badge('Neutral', it.review) : null,
          T(it.title, { size: 'base', weight: 500, name: 'Title' }),
          (it.tags ?? []).filter((tag) => !(it.id === S.selected && S.aside === undefined && (S.detail?.chips ?? DETAIL.chips).includes(tag))).map((tag) => badge('Neutral', tag)),
          it.due ? badge('Warning', '已到计划时间') : null,
          it.life ? badge('Neutral', '生活计划项') : null,
        ),
        it.review && !it.goal && it.cat === '复习' ? null : T(metaText(it), { size: 'xs', color: 'muted-foreground', name: 'Meta' }),
      ),
      Frame({ name: 'Status group', flex: 'row', items: 'center', gap: 12, w: 'hug', h: 'hug' }, Inst('Exec/Status', { Status: it.status, State: S.offline || S.mode === 'future' ? 'Disabled' : 'Default' }), actual(it)),
      action(it),
      ),
      it.conflict ? Frame({ name: 'Conflict', flex: 'row', w: 'fill', h: 'hug', pl: 104 }, Inst('Alert/Inline', { Tone: 'Warning', Text: it.conflict })) : null,
      it.extra ? Frame({ name: 'Extra', flex: 'row', w: 'fill', h: 'hug', pl: 104 }, it.extra) : null,
    ),
  )
}

function planList() {
  if (S.planList !== undefined) return S.planList
  return card(
    'Plan items',
    { gap: 8, px: 12, pb: 12, stroke: col('page-day-border') },
    row('List header', { gap: 8, pl: 4, h: 32 }, T('计划项', { size: 'lg', weight: 600 }), spacer(),
      S.unplanned === null ? null : btn('Ghost', '记录计划外活动', S.offline ? 'Disabled' : 'Default'),
      S.mode === 'past' ? T('业务日已结束，计划已冻结', { size: 'xs', color: 'muted-foreground', name: 'Frozen' })
      : S.mode === 'review' ? T(S.planNote ?? REVIEW_PLAN_NOTE, { size: 'xs', color: 'muted-foreground', name: 'Plan layer note' })
      : btn('Secondary', '新增计划项', S.offline ? 'Disabled' : 'Default')),
    S.listNotice ?? null,
    Frame({ name: 'Items', flex: 'col', gap: 6, w: 'fill', h: 'hug' }, (S.items ?? ITEMS).map(planItem)),
  )
}

// 计划外活动：独立分区，行同样按活动标签着色；没有执行状态与计划时段，不与正式计划行混排
function unplanned() {
  if (S.unplanned === null) return null
  return card(
    'Unplanned activities',
    { gap: 8, px: 12, pb: 12, stroke: col('page-day-border') },
    row(
      'Unplanned header',
      { gap: 8, pl: 4, h: 32 },
      T('计划外活动', { size: 'lg', weight: 600 }),
      spacer(),
      S.planList === undefined ? null : btn('Secondary', '记录计划外活动', S.offline ? 'Disabled' : 'Default'),
    ),
    (S.unplanned ?? UNPLANNED).map((u) => {
      // 选中（ticket 42）：与计划项相同，主色左侧细条加细描边，右栏显示计划外活动详情
      const selected = u.title === S.selectedUnplanned
      return Frame(
        { name: 'Unplanned item', flex: 'row', w: 'fill', h: 'hug', bg: bg(u.cat), rounded: rad('md'), strokes: selected ? [{ color: hex('primary'), weight: 1, align: 'inside' }] : undefined },
        Frame({ name: 'Selection', w: 3, h: 'fill', bg: selected ? col('primary') : undefined }),
        row(
          'Content',
          { gap: 12, items: 'center', pl: 9, pr: 8, py: 8 },
          Frame({ name: 'Time', flex: 'col', gap: 0, w: 92, h: 'hug' }, T(u.time, { size: 'base', weight: 500, name: 'Range' }), T(u.dur, { size: 'xs', color: 'muted-foreground', name: 'Duration' })),
          Frame(
            { name: 'Body', flex: 'col', gap: 2, w: 'fill', h: 'hug' },
            // 关联原任务并标记为复习的计划外活动（06 Q24）：标题前显示复习轮次
            // 已作废的计划外活动（ticket 54 批次 5）：名称弱化并标「已作废」，耗时不计入
            u.voided ? row('Title line', { gap: 6 }, T(u.title, { size: 'base', weight: 500, color: 'muted-foreground', name: 'Title' }), badge('Neutral', '已作废'))
            : u.review ? row('Title line', { gap: 6, wrap: true, rowGap: 4 }, badge('Neutral', u.review), T(u.title, { size: 'base', weight: 500, name: 'Title' })) : T(u.title, { size: 'base', weight: 500, name: 'Title' }),
            T(`${u.cat} · ${u.meta}`, { size: 'xs', color: 'muted-foreground', name: 'Meta' }),
          ),
          u.running
            ? Frame({ name: 'Actual', flex: 'col', gap: 0, w: ACTUAL_W, h: 'hug' }, T(u.running, { size: 'sm', weight: 500, color: 'info-foreground', name: 'Running' }))
            : Frame({ name: 'Actual', flex: 'col', gap: 0, w: ACTUAL_W, h: 'hug' }, T(u.actual, { size: 'sm', color: u.voided ? 'muted-foreground' : 'foreground-soft', name: 'Value' }), T(u.voided ? '不计入' : '实际耗时', { size: 'xs', color: 'muted-foreground', name: 'Caption' })),
          // timer：计划外活动的计时按钮（ticket 54 G6，Idle / Running），与计划项同在行操作列
          u.timer ? Frame({ name: 'Action', flex: 'row', items: 'center', justify: 'end', w: ACTION_W, h: 36 }, Inst('Timer/Button', { State: S.offline ? 'Disabled' : u.timer }))
          : u.action ? Frame({ name: 'Action', flex: 'row', items: 'center', justify: 'end', w: ACTION_W, h: 36 }, u.action) : Frame({ name: 'Action', w: ACTION_W, h: 36 }),
        ),
      )
    }),
  )
}

// ---------- 详情栏 ----------
const label = (text) => T(text, { size: 'sm', color: 'foreground-soft', name: 'Label', w: 64 })
const fieldLine = (l, ...kids) => row(`Field/${l}`, { gap: 12, items: 'center' }, label(l), Frame({ name: 'Control', flex: 'row', items: 'center', gap: 8, w: 'fill', h: 'hug' }, ...kids))
const group = (name, title, ...kids) => Frame({ name, flex: 'col', gap: 8, w: 'fill', h: 'hug' }, T(title, { size: 'sm', weight: 600, color: 'muted-foreground', name: 'Group title' }), ...kids)

// 执行时段行（计划项与计划外活动共用）：[时段, 时长, 状态]，状态 voided 为已作废（不计入实际耗时）、running 为计时中、
// activity 为随计划外活动一起作废（voidSource ACTIVITY，恢复活动时一并恢复；ticket 54 批次 5）；
// menu 为「⋯」展开的菜单（ticket 54 批次 4 入口方案），右缘与「⋯」对齐（控件列宽 322）；向上展开，
// 因为菜单画在行内，向下会被之后的行与分组压住，向上则位于之前绘制的内容之上
const CONTROL_W = 322
const MENU_H = 104
const segmentRow = ([r, du, state], off, menu) =>
  row(
    'Segment',
    { gap: 8, h: 28 },
    T(r, { size: 'base', name: 'Range', ...(state === 'voided' || state === 'activity' ? { color: 'muted-foreground' } : {}) }),
    T(du, { size: 'sm', color: state === 'running' ? 'info-foreground' : 'muted-foreground', name: 'Duration' }),
    state === 'voided' ? badge('Neutral', '已作废') : state === 'activity' ? badge('Neutral', '随活动作废') : null,
    spacer(),
    Inst('IconButton', { Icon: 'More', Variant: 'Plain', State: off ? 'Disabled' : menu ? 'Hover' : 'Default' }),
    menu ? Frame({ name: 'Popover/执行时段菜单', position: 'absolute', x: CONTROL_W - menu.w, y: -(menu.h ?? MENU_H) - 4, w: menu.w, h: menu.h ?? MENU_H, flex: 'col', items: 'end', justify: 'end' }, menu.node) : null,
  )

// 备注行（计划项与计划外活动共用）。more 显示「⋯」（ticket 54 批次 4 入口方案），为 { w, h, node } 时菜单展开，同样向上展开；
// voided 为已作废的备注（ticket 54 批次 5）：原文弱化只读，标「已作废」。行宽为右栏卡片内宽 NOTE_W
const NOTE_W = 398
const noteField = (input, text, { more, voided, off } = {}) =>
  row(
    'Field/备注',
    { gap: 12, items: 'start' },
    Frame({ name: 'Label wrap', flex: 'row', items: 'center', w: 64, h: 32 }, label('备注')),
    voided
      ? Frame({ name: 'Voided note', flex: 'col', gap: 4, w: 'fill', h: 'hug', px: 12, py: 8, bg: col('muted'), rounded: rad('md') }, badge('Neutral', '已作废'), T(text, { size: 'sm', color: 'muted-foreground', w: 'fill', name: 'Text' }))
      : input,
    more ? Inst('IconButton', { Icon: 'More', Variant: 'Plain', State: off ? 'Disabled' : more.node ? 'Hover' : 'Default' }) : null,
    more?.node ? Frame({ name: 'Popover/备注菜单', position: 'absolute', x: NOTE_W - more.w, y: -more.h - 4, w: more.w, h: more.h, flex: 'col', items: 'end', justify: 'end' }, more.node) : null,
  )

// 选中计划项的执行事实（默认为第 3 项）；变体按需覆盖。slot 为插在对应字段之后的状态节点（保存失败、同字段冲突、互斥提示等）
export const DETAIL = {
  actual: '45 分钟',
  progress: '40%',
  segments: [['11:10–11:55', '45 分钟']],
  chips: ['时间不够'],
  position: '讲到 MVCC',
  problem: '间隙锁的加锁范围还不清楚',
  disposition: '继续',
  note: '明天先做两道锁相关的题',
  reason: '属于进行中的面试准备阶段；上午学习时段容量足够，安排在订单接口之后。',
  save: 'Saved',
  deleteNote: '已有执行事实，不能删除',
  slot: {},
}

function detail() {
  const it = (S.items ?? ITEMS).find((x) => x.id === S.selected)
  const d = { ...DETAIL, ...S.detail }
  const slot = (k) => d.slot[k] ?? null
  const fut = S.mode === 'future'
  const past = S.mode === 'past'
  // 复盘页只核对执行事实，不提供计划层修改（新增、改时段、删除），计划层修改在日计划中进行（ticket 31 用户决定）
  const review = S.mode === 'review'
  // 未来日期只开放备注（04 Q25）；断连时全部禁用
  const inp = (Kind, Value, p = {}, onlyNote) => Inst('Field/Input', { Kind, State: S.offline || (fut && !onlyNote) ? 'Disabled' : 'Default', Value, w: 'fill', ...p })
  const blank = (v) => (v ? v : '未填写')
  const feedbackOpen = d.feedbackOpen || ['position', 'problem', 'disposition', 'dispositionField'].some((key) => d.slot[key])
  return card(
    'Plan item detail',
    { gap: 12, stroke: col('page-day-border') },
    Frame(
      { name: 'Detail header', flex: 'col', gap: 6, w: 'fill', h: 'hug' },
      // 关联任务的名称可点击，进入任务详情（ticket 33）：静止态不变，悬停（titleHover）显示下划线
      row('Title row', { gap: 8 }, T(it.title, { size: 'lg', weight: 600, name: 'Title', textDecoration: S.titleHover ? 'underline' : undefined }), spacer(), Inst('Status/Save', { State: d.save, ...(d.savePending ? { Pending: d.savePending } : {}) }), slot('save')),
      row('Meta row', { gap: 8 }, it.goal ? T(it.goal, { size: 'sm', color: 'muted-foreground', name: 'Goal' }) : null, it.review ? T(it.review, { size: 'sm', color: 'muted-foreground', name: 'Review' }) : null, Inst('Tag/Category', { Category: CATEGORY[it.cat] })),
    ),
    slot('top'),
    slot('review'),
    divider(),
    group(
      'Execution group',
      '执行概况',
      fut ? Inst('Alert', { Tone: 'Info', Text: '未来日期只能填写备注；执行状态、计时与补录在当天开放。', w: 'fill' }) : null,
      // resume：已完成的计划项在此恢复执行并计时（ticket 54 G7）；未完成的计划项从行内计时按钮进入同一确认
      fieldLine('执行状态', Inst('Exec/Status', { Status: it.status, State: S.offline || fut ? 'Disabled' : 'Default' }), d.resume ? btn('Link', '恢复执行并计时', S.offline ? 'Disabled' : 'Default') : null),
      // 实际耗时与估计进度：浅中性信息区，数值为已记录的事实，估计进度为用户自评的选填值
      Frame(
        { name: 'Selected item effort', flex: 'row', gap: 0, w: 'fill', h: 'hug', bg: col('secondary'), rounded: rad('md') },
        Frame(
          { name: 'Actual', flex: 'col', gap: 2, w: 'fill', h: 'hug', px: 12, py: 10 },
          T('实际耗时', { size: 'xs', color: 'muted-foreground', name: 'Caption' }),
          T(d.actual ?? '未记录', { size: 'xl', weight: 600, color: d.actual ? 'foreground' : 'muted-foreground', name: 'Value' }),
        ),
        // 生活计划项不关联任务，没有估计进度（06 Q16.3）
        d.life ? null : Frame({ name: 'Divider', w: 1, h: 56, bg: col('border') }),
        d.life
          ? null
          : Frame(
              { name: 'Progress', flex: 'col', gap: 4, w: 'fill', h: 'hug', px: 12, py: 10 },
              T('估计进度（选填）', { size: 'xs', color: 'muted-foreground', name: 'Caption' }),
              row('Progress input', { gap: 8 }, inp('Input', blank(d.progress), { w: 72 }), T('按任务整体估计', { size: 'xs', color: 'muted-foreground', name: 'Hint' })),
            ),
      ),
      row(
        'Field/执行时段',
        { gap: 12, items: 'start' },
        Frame({ name: 'Label wrap', flex: 'row', items: 'center', w: 64, h: 28 }, label('执行时段')),
        Frame(
          { name: 'Control', flex: 'col', gap: 2, w: 'fill', h: 'hug' },
          d.segments.length
            ? d.segments.map((sg, i) => segmentRow(sg, S.offline, d.segmentMenu?.index === i ? d.segmentMenu : null))
            : row('Segment', { gap: 8, h: 28 }, T('暂无执行时段', { size: 'sm', color: 'muted-foreground', name: 'Empty' })),
          fut ? null : btn('Link', '补录时段', S.offline ? 'Disabled' : 'Default'),
        ),
      ),
    ),
    divider(),
    review && !S.reviewEdit && !S.detail ? group(
      'Review feedback facts', '执行反馈',
      d.life ? null : T([d.chips.join('、'), d.position, d.problem, d.disposition].filter(Boolean).join(' · ') || '未填写', { size: 'sm', w: 'fill', name: 'Feedback facts' }),
      d.note ? T(d.note, { size: 'sm', w: 'fill', name: 'Execution note' }) : null,
      btn('Secondary', '修正执行反馈', S.offline ? 'Disabled' : 'Default'),
    ) : group(
      'Feedback group',
      '执行反馈',
      d.life ? null : fieldLine('快捷反馈', row('Chips', { gap: 6, w: 'hug' }, ['时间不够', '时间太长', '暂时不想做'].map((l) => Inst('Chip/Toggle', { Selected: d.chips.includes(l) ? 'True' : 'False', State: S.offline || fut ? 'Disabled' : d.chipHover === l ? 'Hover' : 'Default', Label: l })))),
      slot('chips'),
      // 已作废的快捷反馈（取消勾选即作废，04 Q7、Q23）：可撤销作废或永久删除（ticket 54 批次 4 入口方案）
      d.voidedChips
        ? row('Voided feedback', { gap: 8, pl: 76 }, T(`已作废：${d.voidedChips.join('、')}`, { size: 'xs', color: 'muted-foreground', name: 'Text' }), spacer(), btn('Link', '撤销作废'), btn('Link', '永久删除'))
        : null,
      slot('voidedChips'),
      d.life ? null : Inst('Disclosure', {
        State: feedbackOpen ? 'Expanded' : 'Collapsed', Label: feedbackOpen ? '收起反馈详情' : '位置、问题与处置意愿', w: 'fill',
      }),
      feedbackOpen ? [
        fieldLine('执行位置', inp('Input', blank(d.position))),
        slot('position'),
        fieldLine('问题', inp('Input', blank(d.problem))),
        slot('problem'),
        slot('dispositionField') ?? fieldLine('处置意愿', inp('Select', blank(d.disposition), { w: 160 })),
        slot('disposition'),
      ] : null,
      // noteMore：备注的「⋯」（作废、撤销作废、永久删除，ticket 54 批次 4 入口方案）；noteVoided：备注已作废
      noteField(inp('Textarea', blank(d.note), { h: 56 }, true), d.note, { more: d.noteMore, voided: d.noteVoided, off: S.offline }),
      slot('note'),
    ),
    divider(),
    group(
      'Plan group',
      '计划安排',
      // 过去业务日计划层已冻结（03 Q10）、复盘页不修改计划层：不提供时段编辑与删除
      fieldLine('时段', T(`${it.time} · ${it.dur}`, { size: 'base', name: 'Value' }), spacer(), past || review ? null : Inst('IconButton', { Icon: 'Pencil', Variant: 'Plain', State: S.offline ? 'Disabled' : 'Default' })),
      past
        ? T('业务日已结束，计划层已冻结；执行记录仍可补录与修正。', { size: 'xs', color: 'muted-foreground', name: 'Frozen' })
        : review
          ? null
          : row('Delete', { gap: 8 }, btn('Link', '删除计划项', d.deleteNote || S.offline ? 'Disabled' : 'Default'), d.deleteNote ? T(d.deleteNote, { size: 'xs', color: 'muted-foreground' }) : null),
    ),
    d.reason
      ? [
          divider(),
          Frame(
            { name: 'AI reason', flex: 'col', gap: 6, w: 'fill', h: 'hug' },
            T('AI 安排理由', { size: 'xs', weight: 500, color: 'muted-foreground', name: 'Group title' }),
            Frame({ name: 'Reason box', flex: 'col', w: 'fill', h: 'hug', px: 12, py: 8, bg: col('muted'), rounded: rad('md') }, T(d.reason, { size: 'sm', color: 'foreground-soft', w: 'fill', name: 'Reason' })),
          ),
        ]
      : null,
  )
}

// ---------- 计划外活动详情（ticket 42）----------
// 与计划项详情同一右栏，day-plan 与 day-review 共用（ticket 31 用户决定 2）。字段按 04 Q9、Q17、Q22–Q24：执行时段与补录、关联任务、
// 估计进度、执行位置、问题、备注；没有快捷反馈（04 Q23.4）；关联任务后才有处置意愿（04 Q24）。活动可作废（04 Q7）。
// u：活动（title、cat、task、review、actual、segments）；o：save、savePending、offline、timer（Idle / Running）、progress、position、problem、disposition、note、
// voidNote（作废禁用的原因）、noteMore、noteVoided（同计划项详情）、slot（top、review、disposition、note 等插在对应位置的状态节点）。
// u.voided 为已作废的活动（ticket 54 批次 5）：字段只读，不能计时与补录，底部为撤销作废与永久删除
export function unplannedDetail(u, o = {}) {
  const slot = (k) => o.slot?.[k] ?? null
  const off = o.offline || u.voided
  const inp = (Kind, Value, p = {}) => Inst('Field/Input', { Kind, State: off ? 'Disabled' : 'Default', Value: Value || '未填写', w: 'fill', ...p })
  return card(
    'Unplanned activity detail',
    { gap: 12, stroke: col('page-day-border') },
    Frame(
      { name: 'Detail header', flex: 'col', gap: 6, w: 'fill', h: 'hug' },
      row('Title row', { gap: 8 }, T(u.title, { size: 'lg', weight: 600, name: 'Title' }), spacer(), Inst('Status/Save', { State: o.save ?? 'Saved', ...(o.savePending ? { Pending: o.savePending } : {}) })),
      row('Meta row', { gap: 8 }, T('计划外活动', { size: 'sm', color: 'muted-foreground', name: 'Kind' }), u.review ? T(u.review, { size: 'sm', color: 'muted-foreground', name: 'Review' }) : null, Inst('Tag/Category', { Category: CATEGORY[u.cat] }), u.voided ? badge('Neutral', '已作废') : null),
    ),
    slot('top'),
    divider(),
    group(
      'Activity group',
      '活动信息',
      // 复习活动关联的原任务已完成（复习序列在任务完成确认后开启，06 Q8），不再提供「确认任务完成」（ticket 54 G1）
      fieldLine('关联任务', T(u.task ?? '未关联任务', { size: 'base', color: u.task ? 'foreground' : 'muted-foreground', name: 'Value' }), spacer(), u.task && !u.review ? btn('Link', '确认任务完成', off ? 'Disabled' : 'Default') : null),
      T('不改变正式计划；关联任务后投入仍计入计划外实际投入。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Hint' }),
      btn('Link', '编辑名称、标签与关联任务', off ? 'Disabled' : 'Default'),
    ),
    slot('review'),
    divider(),
    group(
      'Execution group',
      '执行概况',
      Frame(
        { name: 'Selected item effort', flex: 'row', gap: 0, w: 'fill', h: 'hug', bg: col('secondary'), rounded: rad('md') },
        Frame(
          { name: 'Actual', flex: 'col', gap: 2, w: 'fill', h: 'hug', px: 12, py: 10 },
          T('实际耗时', { size: 'xs', color: 'muted-foreground', name: 'Caption' }),
          T(u.actual, { size: 'xl', weight: 600, name: 'Value' }),
          T(u.voided ? '已作废，不计入实际投入' : '计入计划外实际投入', { size: 'xs', color: 'muted-foreground', name: 'Planned' }),
        ),
        Frame({ name: 'Divider', w: 1, h: 56, bg: col('border') }),
        Frame(
          { name: 'Progress', flex: 'col', gap: 4, w: 'fill', h: 'hug', px: 12, py: 10 },
          T('估计进度（选填）', { size: 'xs', color: 'muted-foreground', name: 'Caption' }),
          row('Progress input', { gap: 8 }, inp('Input', o.progress, { w: 72 }), T(u.task ? '按任务整体估计' : '按本项工作估计', { size: 'xs', color: 'muted-foreground', name: 'Hint' })),
        ),
      ),
      row(
        'Field/执行时段',
        { gap: 12, items: 'start' },
        Frame({ name: 'Label wrap', flex: 'row', items: 'center', w: 64, h: 28 }, label('执行时段')),
        Frame(
          { name: 'Control', flex: 'col', gap: 2, w: 'fill', h: 'hug' },
          u.segments.map((sg) => segmentRow(sg, off)),
          // timer：详情中的开始与停止计时（ticket 54 G6，Idle / Running），与行内计时按钮等效；只在今天传入。已作废的活动不能计时与补录
          u.voided
            ? T('随活动作废的时段在恢复活动时一并恢复；单独作废的时段保持作废。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Voided hint' })
            : o.timer
            ? row('Segment actions', { gap: 16, w: 'hug' }, btn('Link', o.timer === 'Running' ? '停止计时' : '开始计时', off ? 'Disabled' : 'Default'), btn('Link', '补录时段', off ? 'Disabled' : 'Default'))
            : btn('Link', '补录时段', off ? 'Disabled' : 'Default'),
        ),
      ),
    ),
    divider(),
    group(
      'Feedback group',
      '执行反馈',
      fieldLine('执行位置', inp('Input', o.position)),
      slot('position'),
      fieldLine('问题', inp('Input', o.problem)),
      slot('problem'),
      u.task
        ? slot('dispositionField') ?? fieldLine('处置意愿', inp('Select', o.disposition, { w: 160 }))
        : fieldLine('处置意愿', T('关联任务后才能记录处置意愿', { size: 'sm', color: 'muted-foreground', name: 'Value' })),
      slot('disposition'),
      noteField(inp('Textarea', o.note, { h: 56 }), o.note, { more: o.noteMore, voided: o.noteVoided, off }),
      slot('note'),
    ),
    divider(),
    u.voided
      ? row('Void', { gap: 8 }, btn('Link', '撤销作废', o.offline ? 'Disabled' : 'Default'), btn('Link', '永久删除', o.offline ? 'Disabled' : 'Default'), T('永久删除前先预览删除范围', { size: 'xs', color: 'muted-foreground', w: 'fill' }))
      : row('Void', { gap: 8 }, btn('Link', '作废计划外活动', o.voidNote || off ? 'Disabled' : 'Default'), o.voidNote ? T(o.voidNote, { size: 'xs', color: 'muted-foreground', w: 'fill' }) : null),
  )
}

// ---------- 画板 ----------
// 结构：顶部导航 → 全宽日期工具栏 → 三栏工作区（时间轴 128 | 16 | 计划工作区 | 20 | 任务详情 430）。
// 三栏在同一个水平自动布局容器内顶端对齐；各栏高度随内容，整页自然纵向滚动，不设栏内滚动条。
// st：selected（选中计划项 id）、hover（悬停同步的计划项 id）、tooltip（时间轴悬停说明的位置与文字）、offline、connection；
// task-detail（ticket 33）另用：titleHover（右栏计划项名称悬停，进入任务详情的入口）；
// 状态变体（ticket 28）另用：mode（today / past / future）、date、today、actions、version、summary、items、schedule（null 为作息未配置）、now、
// unplanned（null 为不显示分区）、planList、listNotice、banner、timelineNode、aside（null 为不显示右栏）、detail、overlay、toast；
// day-review（ticket 31）另用：mode review（只保留停止计时，不提供计划层修改）、actual（计划与实际对比列）、beforeList（计划项之前的复盘概况）
// 以及计划外活动的 review（复习轮次）与 action（行操作）；
// day-review 状态变体（ticket 42）另用：selectedUnplanned（选中的计划外活动标题，右栏用 aside 传入 unplannedDetail()）、planNote（复盘页计划层说明）
export function dayPlan({ width, height, name, st = {} }) {
  S = { selected: 3, ...st }
  const items = S.items ?? ITEMS
  const tl = S.timelineNode ?? timeline({ items, schedule: S.schedule === null ? [] : S.schedule ?? SCHEDULE, now: 'now' in S ? S.now : NOW, selected: S.selected, hover: S.hover, hoverActivity: S.hoverActivity, unconfigured: S.schedule === null })
  const page = Frame(
    { name, flex: 'col', w: width, h: height ?? 'hug', bg: col('page-day-background'), overflow: height ? 'hidden' : undefined },
    Inst('Shell/TopBar', { Page: 'day', Connection: S.connection ?? 'Connected', GoalCount: 'Shown', w: 'fill' }),
    Frame(
      { name: 'Body', flex: 'col', gap: 16, w: 'fill', h: 'hug', px: 32, pt: 16, pb: 24 },
      toolbar(),
      S.banner ?? null,
      Frame(
        { name: 'Workspace', flex: 'row', items: 'start', gap: 20, w: 'fill', h: 'hug' },
        Frame({ name: 'Plan area', flex: 'row', items: 'start', gap: 16, w: 'fill', h: 'hug' }, tl, Frame({ name: 'Lists', flex: 'col', gap: 16, w: 'fill', h: 'hug' }, S.beforeList ?? null, planList(), unplanned(), S.afterList ?? null)),
        S.aside === null ? null : Frame({ name: 'Aside', flex: 'col', gap: 16, w: 430, h: 'hug' }, S.aside ?? detail()),
      ),
    ),
    S.toast ? Frame({ name: 'Toast layer', position: 'absolute', x: 0, y: 64, w: width, h: 40, flex: 'row', justify: 'center' }, S.toast) : null,
    S.overlay ? overlay(width, height, S.overlay) : null,
    // 悬停说明画在页面最上层，按画板坐标定位（时间轴卡片右侧）
    S.tooltip ? Inst('Tooltip', { State: 'Default', Title: S.tooltip.title, Meta: S.tooltip.meta, name: 'Tooltip', position: 'absolute', x: S.tooltip.x, y: S.tooltip.y }) : null,
  )
  S = {}
  return page
}

// 悬停同步：鼠标停在时间轴第 6 项的任务块上，块与列表行同时以 ring 色描边，并显示悬停说明（选中仍为第 3 项）。
// 坐标：工作区顶端 WORKSPACE_TOP + 块位置；横向从时间轴卡片右缘外 4px 起（不压刻度、当前时刻线与任务块），纵向底边停在被悬停块上缘之上 4px，不遮住对应的列表行。
// 构建末尾实测校验说明与时间轴卡片、被悬停的列表行都不相交，且高度等于 TOOLTIP_H
export const TOOLTIP_H = 50
export const WORKSPACE_TOP = 176
const it6 = ITEMS[5]
const HOVER = { hover: 6, tooltip: { x: 32 + 128 + 4, y: WORKSPACE_TOP + y(it6.start) - TOOLTIP_H - 4, title: `${it6.time} ${it6.title}`, meta: it6.cat } }

export const DAY_PLAN_ARTBOARDS = [
  { name: 'day-plan / 1440×900', width: 1440, x: 0, y: 0, jsx: () => dayPlan({ width: 1440, height: 900, name: 'day-plan / 1440×900' }) },
  { name: 'day-plan / 1366×768', width: 1366, x: 1600, y: 0, jsx: () => dayPlan({ width: 1366, height: 768, name: 'day-plan / 1366×768' }) },
  { name: 'day-plan / 1440 / 全高', width: 1440, x: 3126, y: 0, jsx: () => dayPlan({ width: 1440, name: 'day-plan / 1440 / 全高' }) },
  { name: 'day-plan / 1366 / 全高', width: 1366, x: 4726, y: 0, jsx: () => dayPlan({ width: 1366, name: 'day-plan / 1366 / 全高' }) },
  { name: 'day-plan / 变体 / 悬停同步', width: 1440, x: 0, y: 1100, jsx: () => dayPlan({ width: 1440, height: 900, name: 'day-plan / 变体 / 悬停同步', st: HOVER }) },
]
