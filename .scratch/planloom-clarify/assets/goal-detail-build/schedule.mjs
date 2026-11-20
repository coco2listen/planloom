// schedule 页面画板（schedule 设计 ticket 36）。
// 用户决定（2026-11-17）：两栏 912/440（主栏周模板、作息例外、活动标签；右栏可分配预算、专注与休息、复习默认间隔、研究建议）；
// 星期标签 + 当日有效作息带 + 时段表；显式保存 + 生效预览弹窗；自定义标签复用十种 color/label-*。
// 规则来源：06 Q1–Q31、schema 的 week_template_slot（按开始所在本地星期定义，end_time <= start_time 表示跨本地午夜）与
// schedule_exception_slot（按本地日期时刻保存，首末可锚定业务日起止）；day-plan 的作息色带与固定占用斜线纹理。
// 业务日按可配置日界划分（ADR 0001），页面只读显示日界，修改入口在设置（03 Q15、06 Q17）。
// 示例数据为演示（不是需求事实）：业务日 2026-11-16 周一，日界 04:00；七天当前同模板；两条待生效例外与一条已过期例外。
// 状态参数 st：dirty / saveFailed / partial / conflict / unconfigured / loading / offline / exception / gap / slots / banner / overlay / popover / toast。
import { Frame, T, Inst, Icon, col, rad } from './lib.mjs'
import { card, row, spacer, divider, btn, badge, alert, overlay } from './page.mjs'
import { CATEGORY } from './components.mjs'
import { hatch } from './day-plan.mjs'

const W = 1440
const H = 900
const DAY_START = 4
const DAY_END = 28
const BAND_H = 40

// ---------- 示例数据 ----------
const DAYS = ['星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日']
const LIFE = new Set(['用餐', '运动', '睡眠', '休息', '自由'])

// 周模板时段：[开始, 结束, 活动标签, 具体活动名称, 固定占用]；时刻按业务日小时数，次日加 24。
// 一周模板按「开始所在的本地星期」归属：23:00–次日 07:30 记在星期一；00:00–04:00 计入星期一，04:00–07:30 计入星期二（Q3.5、Q18）。
export const SLOTS = [
  [7.5, 8, '用餐', '早餐'],
  [8, 9.5, '复习', '晨间复习'],
  [9.5, 12, '学习', 'Spring 事务'],
  [12, 13, '用餐', '午餐'],
  [13, 14, '休息', '午休'],
  [14, 16, '实践', '订单接口'],
  [16, 17, '工作', '上班', true],
  [17, 19.5, '学习', '算法练习'],
  [19.5, 20.5, '用餐', '晚餐'],
  [20.5, 23, '学习', 'MySQL 面试题'],
  [23, 31.5, '睡眠', '睡觉'],
]

// 选中星期一业务日的有效作息：开头 04:00–07:30 的睡眠承接星期日 23:00–07:30；23:00–次日 07:30 在业务日止于 04:00。
const PREV_TAIL = [4, 7.5, '睡眠', '由星期日 23:00–07:30 延续']

export const TAGS = [
  ['学习', 'study', '任务类'],
  ['复习', 'review', '任务类'],
  ['实践', 'practice', '任务类'],
  ['工作', 'work', '任务类'],
  ['规划', 'planning', '任务类'],
  ['用餐', 'meal', '生活类', true],
  ['运动', 'exercise', '生活类', true],
  ['睡眠', 'sleep', '生活类', false],
  ['休息', 'rest', '生活类', false],
  ['自由', 'free', '生活类', false],
  ['通勤', 'planning', '生活类', false, 'custom'],
]

const EXCEPTIONS = [
  ['11月18日', '星期三', '2 天后', '19:30–20:30 用餐改为自由', '覆盖 1 个时段，其余同周模板'],
  ['11月21日', '星期六', '5 天后', '08:00–12:00 学习与复习改为自由', '覆盖 2 个时段，其余同周模板'],
  ['11月14日', '星期六', '已过期', '16:00–17:00 工作改为自由', '已过期的例外保留在配置历史中，只按当时配置解释', true],
]

// 任务类标签的可分配预算：只计未标固定占用的时段；工作标为固定占用，单列说明、不计入。
const BUDGET_LABELS = [
  ['学习', 'study'],
  ['复习', 'review'],
  ['实践', 'practice'],
]
const INTERVALS = [1, 3, 7, 14, 30]
export const SCHEDULE_SLOT_COUNT = SLOTS.length
export const SCHEDULE_BAND_SEGMENT_COUNT = SLOTS.length + 1

// ---------- 状态与辅助 ----------
let S = {}
const isOff = () => Boolean(S.offline)
const state = (s = 'Default') => (isOff() ? 'Disabled' : s)
const act = (Variant, Label, s = 'Default', p = {}) => btn(Variant, Label, state(s), p)
const moreBtn = () => Inst('IconButton', { Icon: 'More', Variant: 'Plain', State: state('Default') })
const sk = (w, shape = 'Line', h) => Inst('Skeleton', { Shape: shape, w, ...(h ? { h } : {}) })
const note = (text, color = 'muted-foreground', size = 'xs') => T(text, { size, color, w: 'fill', name: 'Note' })
const fmt = (h) => {
  const t = ((h % 24) + 24) % 24
  const hh = Math.floor(t)
  const mm = Math.round((t - hh) * 60)
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
}
const timeText = (s, e) => (e >= 24 ? `${fmt(s)} – 次日 ${fmt(e)}` : `${fmt(s)} – ${fmt(e)}`)
const catBg = (cat) => col(`label-${CATEGORY[cat]}`)
const catAccent = (cat) => col(`label-${CATEGORY[cat]}-accent`)
const field = (name, w, ...kids) =>
  Frame({ name, flex: 'row', items: 'center', gap: 8, w, h: 32, px: 10, rounded: rad('md'), bg: isOff() ? col('disabled') : col('card'), stroke: isOff() ? undefined : col('border-strong') }, ...kids)
const input = (Kind, Value, State = 'Default', p = {}) => Inst('Field/Input', { Kind, State: state(State), Value, w: 'fill', ...p })
const effectiveFor = (slots) => [PREV_TAIL, ...slots.map(([s, e, cat, name, fixed]) => [s, Math.min(e, DAY_END), cat, name, fixed])]
const minutes = (slots, label) => slots.reduce((m, [s, e, cat, , fixed]) => (cat === label && !fixed ? m + (Math.min(e, DAY_END) - s) * 60 : m), 0)
const duration = (m) => {
  const h = Math.floor(m / 60)
  const mm = Math.round(m % 60)
  return [h ? `${h} 小时` : '', mm ? `${mm} 分` : ''].filter(Boolean).join(' ') || '0 分钟'
}
const budgetRows = (slots) => BUDGET_LABELS.map(([label, key]) => [label, key, duration(minutes(slots, label))])
const budgetTotal = (slots) => BUDGET_LABELS.reduce((m, [label]) => m + minutes(slots, label), 0)

// ---------- 页头与生效条 ----------
function header() {
  const ex = S.exception
  const title = ex ? `${ex.date} 作息例外` : '作息'
  const titleNode = ex
    ? row('Title row', { gap: 10, w: 'hug' }, T(title, { size: '3xl', weight: 600, name: 'Page title' }), badge('Info', '整日替换周模板'))
    : T(title, { size: '3xl', weight: 600, name: 'Page title' })
  const actions = ex
    ? row('Page actions', { gap: 8, w: 'hug' }, act('Secondary', '取消'), act('Primary', '保存例外'))
    : S.unconfigured
      ? act('Ghost', '配置历史', 'Disabled')
      : act('Ghost', '配置历史')
  return S.loading
    ? row('Page header', { gap: 16, pl: 4, items: 'end' }, Frame({ name: 'Title', flex: 'col', gap: 4, w: 'fill', h: 'hug' }, T('作息', { size: '3xl', weight: 600, name: 'Page title' }), sk(520)), actions)
    : row(
        'Page header',
        { gap: 16, pl: 4, items: 'end' },
        Frame({ name: 'Title', flex: 'col', gap: 4, w: 'fill', h: 'hug' }, titleNode, ex && T('只影响该业务日期，不修改周模板；保存后立即生效。', { size: 'sm', color: 'muted-foreground', name: 'Page note' })),
        actions,
      )
}

// 生效条：日界只读显示（修改入口在设置）；修改默认从下一个业务日起生效（Q17）。
function effectiveStrip() {
  if (S.loading)
    return Frame({ name: 'Effective strip', flex: 'row', items: 'center', gap: 10, w: 'fill', h: 44, px: 14, bg: col('card'), stroke: col('border'), rounded: rad('md') }, sk(220), sk(1), sk(160), spacer(), sk(180))
  const sep = Frame({ name: 'Separator', w: 1, h: 16, bg: col('border-strong') })
  const left = S.unconfigured
    ? badge('Warning', '未配置')
    : S.exception
      ? [badge('Info', '例外编辑'), T(`正在编辑 ${S.exception.date} ${S.exception.weekday} 的整日例外`, { size: 'sm', name: 'Exception state' })]
      : [Icon('circle-check', 16, 'success-foreground'), T('当前作息自 2026-11-02 起生效', { size: 'sm', name: 'Effective since' })]
  const right = S.unconfigured
    ? null
    : S.exception
      ? T('保存后立即生效', { size: 'xs', color: 'muted-foreground', name: 'Effective rule' })
      : isOff() ? badge('Neutral', '上次读取') : S.partial ? badge('Warning', '部分未保存') : S.saveFailed
        ? row('Save failed', { gap: 6, w: 'hug' }, Inst('Status/Save', { State: 'Failed' }), btn('Link', '重试'))
        : S.dirty
          ? badge('Warning', '未保存')
          : S.conflict
            ? Inst('Status/Save', { State: 'Conflict', Pending: '默认专注时长' })
            : Inst('Status/Save', { State: 'Saved' })
  return Frame(
    { name: 'Effective strip', flex: 'row', items: 'center', gap: 10, w: 'fill', h: 44, px: 14, bg: col('muted'), rounded: rad('md') },
    left,
    sep,
    T('业务日 04:00–次日 04:00', { size: 'sm', color: 'foreground-soft', name: 'Business day' }),

    spacer(),
    S.editWeek && !S.unconfigured ? T('周模板修改从下一个业务日起生效', { size: 'xs', color: 'muted-foreground', name: 'Effective rule' }) : null,
    right,
  )
}

// 部分保存结果（ticket 54 G16）：周模板、作息设置、复习默认间隔是三个独立写入，分别记录结果；
// 已保存的不重复提交，失败的保留为未保存，重试只提交失败的对象（ticket 50 Q1）
const SAVE_RESULTS = [
  ['周模板', true, '已保存，自 2026-11-17 起生效'],
  ['专注与休息', true, '已保存'],
  ['复习默认间隔', false, '保存失败，修改保留为未保存'],
]
function partialBar() {
  const failed = SAVE_RESULTS.filter(([, ok]) => !ok).map(([n]) => n).join('、')
  return Frame(
    { name: 'Save result', flex: 'col', gap: 8, w: 'fill', h: 'hug', px: 14, py: 12, bg: col('warning-soft'), stroke: col('warning-dot'), rounded: rad('md') },
    row(
      'Save result head',
      { gap: 10, items: 'center' },
      Icon('triangle-alert', 16, 'warning'),
      T(`部分修改未保存：${failed}保存失败，其余修改已保存。`, { size: 'sm', weight: 500, color: 'warning', name: 'Dirty state' }),
      spacer(),
      btn('Secondary', '重试未保存的修改'),
      btn('Ghost', '放弃未保存的修改'),
    ),
    SAVE_RESULTS.map(([name, ok, text]) =>
      row(
        `Save result/${name}`,
        { gap: 8, items: 'center', pl: 26 },
        Icon(ok ? 'circle-check' : 'circle-x', 14, ok ? 'success-foreground' : 'destructive-hover'),
        T(name, { size: 'sm', weight: 500, name: 'Object' }),
        // 警示底上的失败文字用 destructive-hover（5.78:1）；destructive 只有 4.43:1，低于 WCAG AA
        T(text, { size: 'sm', color: ok ? 'muted-foreground' : 'destructive-hover', name: 'Result' }),
      ),
    ),
    row('Retry note', { pl: 26 }, T('重试只提交保存失败的对象，已保存的修改不会重复提交。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Note' })),
  )
}

// 未保存 / 保存失败 / 缺口校验操作条
function dirtyBar() {
  if (!S.dirty) return null
  if (S.partial) return partialBar()
  const failed = S.saveFailed
  const invalid = S.gap
  const bg = failed ? col('destructive-soft') : invalid ? col('warning-soft') : col('accent')
  const stroke = failed ? col('destructive') : invalid ? col('warning-dot') : col('primary')
  const icon = failed ? 'circle-x' : invalid ? 'triangle-alert' : 'circle-alert'
  const color = failed ? 'destructive-hover' : invalid ? 'warning' : 'accent-foreground'
  const text = failed ? '保存失败：修改尚未生效，可以重试；重试不会重复保存。' : invalid ? '12:00–13:00 未覆盖，补齐时段后才能保存。' : '有未保存的修改'
  return Frame(
    { name: 'Dirty bar', flex: 'row', items: 'center', gap: 10, w: 'fill', h: 56, px: 14, bg, stroke, rounded: rad('md') },
    Icon(icon, 16, color),
    T(text, { size: 'sm', weight: 500, color, name: 'Dirty state' }),
    failed || invalid ? null : T('周模板 · 1 个时段修改', { size: 'xs', color, name: 'Dirty detail' }),
    spacer(),
    failed ? null : T('生效版本：2026-11-17', { size: 'xs', color, name: 'Effective date' }),
    failed ? btn('Secondary', '重试') : null,
    btn('Ghost', '放弃修改'),
    failed ? null : btn('Primary', '保存修改', invalid ? 'Disabled' : 'Default'),
  )
}

// ---------- 周模板 ----------
function weekTabs(contentW) {
  // 七个等宽标签：用固定宽度 + space-between，避免 1366 下按内容取整时最后一个标签溢出父级
  const tabW = Math.floor((contentW - 48) / 7)
  return row(
    'Weekdays',
    { justify: 'space-between', w: 'fill' },
    DAYS.map((d, i) =>
      Frame(
        { name: `Day tab/${d}`, flex: 'row', items: 'center', justify: 'center', h: 32, w: tabW, rounded: rad('md'), bg: i === 0 ? col('accent') : col('card'), stroke: i === 0 ? col('primary') : col('border-strong') },
        T(d, { size: 'sm', weight: i === 0 ? 500 : 400, color: i === 0 ? 'accent-foreground' : 'foreground-soft', name: 'Label' }),
      ),
    ),
  )
}

// 有效作息色带：横跨业务日 04:00–次日 04:00；固定占用叠斜线纹理；过窄的时段只留色块（名称在时段表中）。
function band(contentW, segments) {
  const segs = segments.map(([s, e, cat, , fixed]) => {
    const x = Math.round(((s - DAY_START) / 24) * contentW)
    const w = Math.round(((e - DAY_START) / 24) * contentW) - x
    return Frame(
      { name: `Activity/${fmt(s)} ${cat}`, position: 'absolute', x, y: 0, w, h: BAND_H, bg: catBg(cat), overflow: 'hidden' },
      fixed ? hatch(w, BAND_H) : null,
      w >= 30 ? Frame({ name: 'Label wrap', position: 'absolute', x: 0, y: 0, w, h: BAND_H, flex: 'row', items: 'center', justify: 'center' }, T(cat, { size: 'xs', color: 'neutral-foreground', name: 'Label' })) : null,
    )
  })
  return Frame({ name: 'Band', w: 'fill', h: BAND_H, bg: col('card'), stroke: col('border'), rounded: rad('md'), overflow: 'hidden' }, segs)
}

function bandCaption() {
  const day = S.exception ? `${S.exception.date} ${S.exception.weekday}` : S.unconfigured ? '示例 · 星期一' : '星期一'
  return row(
    'Band caption',
    { gap: 8, items: 'center' },
    T('有效作息', { size: 'sm', weight: 600 }),
    T(`${day} · 04:00–次日 04:00`, { size: 'xs', color: 'muted-foreground', name: 'Selected day' }),
    spacer(),
    row(
      'Legend',
      { gap: 6, w: 'hug' },
      Frame({ name: 'Hatch sample', w: 12, h: 12, stroke: col('border-strong'), rounded: rad('xs'), overflow: 'hidden' }, hatch(12, 12)),
      T('固定占用', { size: 'xs', color: 'muted-foreground' }),
    ),
  )
}

function ticks() {
  const values = ['04:00', '08:00', '12:00', '16:00', '20:00', '00:00 次日', '04:00']
  return row('Ticks', { justify: 'space-between', w: 'fill', h: 18 }, values.map((v) => T(v, { size: 'xs', color: 'muted-foreground', name: `Tick/${v}` })))
}

function timeField(s, e) {
  return field(`Time/${fmt(s)}`, 180, Icon('clock', 16, 'muted-foreground'), T(timeText(s, e), { size: 'sm', color: isOff() ? 'muted-foreground' : 'foreground', name: 'Value', w: 'fill' }))
}

function tagField(s, cat) {
  return field(
    `Tag/${fmt(s)}`,
    200,
    Frame({ name: 'Dot', w: 8, h: 8, rounded: rad('full'), bg: catAccent(cat) }),
    T(cat, { size: 'sm', color: isOff() ? 'muted-foreground' : 'foreground', name: 'Value', w: 'fill' }),
    Icon('chevron-down', 14, 'muted-foreground'),
  )
}

function nameField(name) {
  return field(`Name/${name}`, 'fill', T(name || '可选', { size: 'sm', color: isOff() ? 'muted-foreground' : name ? 'foreground' : 'muted-foreground', name: 'Value', w: 'fill' }))
}

function fixedCell(cat, fixed) {
  return Frame(
    { name: 'Fixed', flex: 'row', items: 'center', w: 96, h: 'hug' },
    LIFE.has(cat)
      ? T('不可分配', { size: 'xs', color: 'muted-foreground', name: 'Value' })
      : Inst('Switch', { Checked: fixed ? 'True' : 'False', State: state('Default'), Label: '固定' }),
  )
}

function slotRow([s, e, cat, name, fixed]) {
  return row(
    `Slot/${fmt(s)}`,
    { gap: 12, h: 40, px: 4, items: 'center' },
    timeField(s, e),
    tagField(s, cat),
    nameField(name),
    fixedCell(cat, fixed),
    Frame({ name: 'Actions', flex: 'row', items: 'center', justify: 'end', w: 28, h: 'hug' }, moreBtn()),
  )
}

function slotTable(slots) {
  const head = (label, w, name = label) => Frame({ name: `Head/${name}`, flex: 'row', items: 'center', w, h: 'hug' }, T(label, { size: 'xs', weight: 500, color: 'muted-foreground', name: 'Label' }))
  return Frame(
    { name: 'Slot table', flex: 'col', w: 'fill', h: 'hug' },
    row('Slot head', { gap: 12, h: 30, px: 4, items: 'center' }, head('时段', 180), head('活动标签', 200), head('具体名称', 'fill'), head('固定占用', 96), Frame({ name: 'Head/Actions', flex: 'row', items: 'center', w: 28, h: 30 })),
    slots.flatMap((slot, i) => [i ? divider() : null, slotRow(slot)]),
  )
}

function addSlot() {
  return Frame(
    { name: 'Add slot', flex: 'row', items: 'center', justify: 'center', gap: 6, w: 'fill', h: 32, stroke: isOff() ? col('border') : col('border-strong'), dashPattern: [4, 3], rounded: rad('sm') },
    Icon('plus', 14, 'foreground-soft'),
    T('添加时段', { size: 'sm', color: 'foreground-soft', name: 'Label' }),
  )
}

function coverage(slots) {
  const invalid = S.gap
  const unconfigured = S.unconfigured
  const icon = invalid ? 'triangle-alert' : unconfigured ? 'info' : 'circle-check'
  const color = invalid ? 'warning' : unconfigured ? 'info-foreground' : 'success-foreground'
  const text = invalid ? '12:00–13:00 未覆盖 · 补齐后才能保存' : unconfigured ? '示例模板尚未保存 · 保存后生效' : '已完整覆盖 04:00–次日 04:00 · 无缺口或重叠'
  return row(
    'Coverage',
    { gap: 6, items: 'center' },
    Icon(icon, 14, color),
    T(text, { size: 'xs', color: invalid ? 'warning' : unconfigured ? 'info-foreground' : 'muted-foreground', name: 'Coverage' }),
    spacer(),
    T(`${slots.length} 个时段`, { size: 'xs', color: 'muted-foreground', name: 'Count' }),
  )
}

function loadingWeek() {
  return card(
    'Week template',
    { gap: 12 },
    row('Week header', { gap: 12, items: 'center' }, T('周模板', { size: 'lg', weight: 600, w: 'fill' }), sk(112)),
    row('Weekdays', { justify: 'space-between', w: 'fill' }, DAYS.map((d) => sk(Math.floor((W - 560 - 48) / 7), 'Block', 32))),
    row('Band caption', { gap: 8, items: 'center' }, sk(80), sk(180), spacer(), sk(80)),
    sk('fill', 'Block', 40),
    row('Ticks', { justify: 'space-between', w: 'fill' }, ['04:00', '08:00', '12:00', '16:00', '20:00', '00:00', '04:00'].map(() => sk(36))),
    sk(520),
    Frame({ name: 'Slot table', flex: 'col', gap: 10, w: 'fill', h: 'hug' }, [0, 1, 2, 3, 4, 5].map(() => sk('fill', 'Block', 38))),
    sk('fill', 'Block', 32),
  )
}

function weekTemplate(width) {
  if (S.loading) return loadingWeek()
  const contentW = width - 560
  const ex = S.exception
  const slots = S.slots ?? SLOTS
  const segments = effectiveFor(slots)
  const isException = Boolean(ex)
  const isUnconfigured = Boolean(S.unconfigured)
  const editing = S.editWeek || S.dirty || S.unconfigured || isException
  const title = isException ? '当日时段' : isUnconfigured ? '周模板（示例）' : '周模板'
  const noteText = isException
    ? `复制自${ex.weekday}周模板。`
    : isUnconfigured
      ? '可先编辑示例，再保存并启用。'
      : null
  const action = isException
    ? act('Link', '恢复周模板')
    : isUnconfigured
      ? act('Primary', '保存并启用')
      : editing ? act('Ghost', '复制到其他星期') : act('Secondary', '编辑周模板')
  return card(
    'Week template',
    { gap: 12 },
    row(
      'Week header',
      { gap: 12, items: 'center' },
      Frame(
        { name: 'Title', flex: 'col', gap: 2, w: 'fill', h: 'hug' },
        T(title, { size: 'lg', weight: 600 }),
        noteText ? T(noteText, { size: 'xs', color: 'muted-foreground', name: 'Note' }) : null,
      ),
      action,
    ),
    isException ? null : weekTabs(contentW),
    bandCaption(),
    band(contentW, segments),
    ticks(),
    editing && note(
      isException
        ? '整日替换周模板；开头睡眠承接前一日 23:00–07:30；跨日时段按业务日 04:00 切分归属。'
        : isUnconfigured
          ? '示例模板；开头 04:00–07:30 的睡眠承接星期日 23:00–07:30；跨日时段按业务日 04:00 切分归属。'
          : '开头 04:00–07:30 的睡眠承接星期日 23:00–07:30；跨日时段按业务日 04:00 切分归属。',
    ),
    editing ? slotTable(slots) : null,
    editing ? addSlot() : null,
    coverage(slots),
  )
}

// ---------- 作息例外 ----------
function exceptionRow([date, weekday, rel, summary, detail, expired]) {
  const editing = S.exception && S.exception.date === date
  return Frame(
    { name: `Exception/${date}`, flex: 'row', items: 'center', gap: 16, w: 'fill', h: 48, px: 4, ...(editing ? { bg: col('accent'), rounded: rad('sm') } : {}) },
    Frame(
      { name: 'Date', flex: 'col', gap: 0, w: 150, h: 'hug' },
      editing
        ? row('Date line', { gap: 6, w: 'hug' }, T(date, { size: 'base', weight: 500, color: 'foreground', name: 'Date' }), badge('Info', '编辑中'))
        : T(date, { size: 'base', weight: 500, color: expired ? 'muted-foreground' : 'foreground', name: 'Date' }),
      T(`${weekday} · ${rel}`, { size: 'xs', color: 'muted-foreground', name: 'Relative' }),
    ),
    Frame(
      { name: 'Summary', flex: 'col', gap: 0, w: 'fill', h: 'hug' },
      T(summary, { size: 'sm', color: expired ? 'muted-foreground' : 'foreground-soft', name: 'Summary' }),
      T(detail, { size: 'xs', color: 'muted-foreground', name: 'Detail' }),
    ),
    expired ? T('只读', { size: 'xs', color: 'muted-foreground', name: 'Read only' }) : moreBtn(),
  )
}

function exceptions() {
  if (S.loading)
    return card(
      'Exceptions',
      { gap: 10 },
      row('Exceptions header', { gap: 12, items: 'start' }, Frame({ name: 'Title', flex: 'col', gap: 2, w: 'fill', h: 'hug' }, T('作息例外', { size: 'lg', weight: 600 }), sk(340)), sk(88)),
      Frame({ name: 'Exception list', flex: 'col', gap: 10, w: 'fill', h: 'hug' }, [0, 1, 2].map(() => sk('fill', 'Block', 42))),
    )
  if (S.unconfigured)
    return card(
      'Exceptions',
      { gap: 10 },
      row(
        'Exceptions header',
        { gap: 12, items: 'start' },
        Frame({ name: 'Title', flex: 'col', gap: 2, w: 'fill', h: 'hug' }, T('作息例外', { size: 'lg', weight: 600 }), T('整日替换周模板，只影响该业务日期；只能编辑今天及未来日期。', { size: 'xs', color: 'muted-foreground', name: 'Note' })),
        act('Secondary', '新建例外', 'Disabled'),
      ),
      Frame(
        { name: 'Exception empty', flex: 'col', items: 'center', gap: 6, w: 'fill', h: 132, bg: col('card'), rounded: rad('md') },
        T('配置周模板后才能新建作息例外', { size: 'sm', color: 'foreground-soft', name: 'Empty title' }),
        T('作息例外会整日替换某一业务日的周模板；先保存示例周模板，再为个别日期设置例外。', { size: 'xs', color: 'muted-foreground', name: 'Empty text' }),
      ),
    )
  const future = EXCEPTIONS.filter((e) => !e[5])
  const expired = EXCEPTIONS.filter((e) => e[5])
  const group = (text) => T(text, { size: 'xs', weight: 500, color: 'muted-foreground', name: `Group/${text}` })
  return card(
    'Exceptions',
    { gap: 10 },
    row(
      'Exceptions header',
      { gap: 12, items: 'start' },
      Frame({ name: 'Title', flex: 'col', gap: 2, w: 'fill', h: 'hug' }, T('作息例外', { size: 'lg', weight: 600 }), T('整日替换周模板，只影响该业务日期；只能编辑今天及未来日期。', { size: 'xs', color: 'muted-foreground', name: 'Note' })),
      act('Secondary', '新建例外', S.exception ? 'Disabled' : 'Default'),
    ),
    Frame(
      { name: 'Exception list', flex: 'col', gap: 4, w: 'fill', h: 'hug' },
      group('接下来'),
      future.map((e) => exceptionRow(e)),
      divider(),
      group('已过期'),
      expired.map((e) => exceptionRow(e)),
    ),
  )
}

// ---------- 活动标签 ----------
function tagRow([name, key, kind, include, custom]) {
  return Frame(
    { name: `Tag/${name}`, flex: 'row', items: 'center', gap: 16, h: 36, px: 4, w: 'fill' },
    Frame(
      { name: 'Tag name', flex: 'row', items: 'center', gap: 8, w: 'fill', h: 'hug' },
      Frame({ name: 'Dot', w: 8, h: 8, rounded: rad('full'), bg: col(`label-${key}-accent`) }),
      T(name, { size: 'sm', weight: 500, color: isOff() ? 'muted-foreground' : 'foreground', name: 'Name' }),
      custom ? badge('Neutral', '自定义') : null,
    ),
    Frame({ name: 'Category', flex: 'row', items: 'center', w: 72, h: 'hug' }, T(kind, { size: 'sm', color: isOff() ? 'muted-foreground' : 'foreground-soft', name: 'Value' })),
    Frame(
      { name: 'Include', flex: 'row', items: 'center', w: 140, h: 'hug' },
      kind === '任务类' ? T('始终纳入', { size: 'xs', color: 'muted-foreground', name: 'Value' }) : Inst('Switch', { Checked: include ? 'True' : 'False', State: state('Default'), Label: '纳入计划' }),
    ),
    Frame({ name: 'Color', flex: 'row', items: 'center', w: 56, h: 'hug' }, Frame({ name: 'Swatch', w: 20, h: 20, rounded: rad('full'), bg: col(`label-${key}-accent`), stroke: col('border-strong') })),
    Frame({ name: 'Actions', flex: 'row', items: 'center', justify: 'end', w: 28, h: 'hug' }, moreBtn()),
  )
}

function labels() {
  const head = (label, w, n) => Frame({ name: `Head/${n}`, flex: 'row', items: 'center', w, h: 'hug' }, T(label, { size: 'xs', weight: 500, color: 'muted-foreground', name: 'Label' }))
  if (S.loading)
    return card(
      'Tags',
      { gap: 10 },
      row('Tags header', { gap: 12, items: 'start' }, Frame({ name: 'Title', flex: 'col', gap: 2, w: 'fill', h: 'hug' }, T('活动标签', { size: 'lg', weight: 600 }), sk(300)), sk(88)),
      Frame({ name: 'Tag table', flex: 'col', gap: 10, w: 'fill', h: 'hug' }, [0, 1, 2, 3, 4, 5].map(() => sk('fill', 'Block', 30))),
    )
  return card(
    'Tags',
    { gap: 10 },
    row(
      'Tags header',
      { gap: 12, items: 'start' },
      Frame(
        { name: 'Title', flex: 'col', gap: 2, w: 'fill', h: 'hug' },
        T('活动标签', { size: 'lg', weight: 600 }),
        T('任务类与生活类；生活类可选择是否纳入计划与记录。', { size: 'xs', color: 'muted-foreground', name: 'Note' }),
      ),
      act('Secondary', '新建标签'),
    ),
    Frame(
      { name: 'Tag table', flex: 'col', w: 'fill', h: 'hug' },
      row('Tag head', { gap: 16, h: 30, px: 4, items: 'center' }, head('标签', 'fill', 'Tag'), head('类别', 72, 'Category'), head('纳入计划与记录', 140, 'Include'), head('颜色', 56, 'Color'), Frame({ name: 'Head/Actions', flex: 'row', items: 'center', w: 28, h: 30 })),
      TAGS.flatMap((t, i) => [i ? divider() : null, tagRow(t)]),
    ),
  )
}

// ---------- 右栏 ----------
function budget() {
  if (S.loading)
    return card(
      'Budget',
      { gap: 10 },
      T('可分配预算', { size: 'lg', weight: 600 }),
      sk(180),
      sk('fill', 'Block', 32),
      sk(100),
      divider(),
      row('Budget total', { gap: 8, items: 'end' }, sk(70), spacer(), sk(70)),
      [0, 1, 2].map(() => row('Budget row', { gap: 8, w: 'fill' }, sk(8), sk(40), spacer(), sk(60))),
      divider(),
      sk(220),
    )
  const ex = S.exception
  const slots = S.slots ?? SLOTS
  const rows = budgetRows(slots)
  const total = budgetTotal(slots)
  const date = ex ? '2026-11-18' : '2026-11-16'
  const dateNote = ex ? '星期三 · 例外' : '星期一 · 今天'
  const fixedMinutes = slots.reduce((total, [start, end, , , fixed]) => total + (fixed ? (Math.min(end, DAY_END) - start) * 60 : 0), 0)
  const fixedNote = `已排除固定占用 ${duration(fixedMinutes)}。`
  const notes = S.unconfigured
    ? ['尚未配置周模板，目前没有可分配时段。']
    : ex
      ? [fixedNote, '按该业务日的作息例外计算；与周模板的差异只影响此日。']
      : [fixedNote, '生活类时段不可分配。']
  return card(
    'Budget',
    { gap: 10 },
    T('可分配预算', { size: 'lg', weight: 600 }),

    input('Date', date, S.unconfigured ? 'Disabled' : 'Default'),
    T(dateNote, { size: 'xs', color: 'muted-foreground', name: 'Date note' }),
    divider(),
    row(
      'Budget total',
      { gap: 8, items: 'end' },
      T('任务类可分配', { size: 'sm', color: 'muted-foreground', name: 'Label' }),
      spacer(),
      T(S.unconfigured ? '0 小时' : duration(total), { size: 'xl', weight: 600, name: 'Value' }),
    ),
    S.unconfigured
      ? null
      : Frame(
          { name: 'Budget rows', flex: 'col', gap: 8, w: 'fill', h: 'hug' },
          rows.map(([label, key, value]) =>
            row(
              `Budget/${label}`,
              { gap: 8, w: 'fill' },
              Frame({ name: 'Dot', w: 8, h: 8, rounded: rad('full'), bg: col(`label-${key}-accent`) }),
              T(label, { size: 'sm', name: 'Label' }),
              spacer(),
              T(value, { size: 'sm', weight: 500, name: 'Value' }),
            ),
          ),
        ),
    divider(),
    ...notes.map((t) => note(t)),
  )
}

function preferenceSummary() {
  return card('Schedule preferences', { gap: 8 },
    row('Preference summary header', {}, T('规划偏好', { size: 'lg', weight: 600 }), spacer(), act('Ghost', '编辑偏好')),
    note('专注 50 分钟 · 休息 10 分钟'),
    note('复习间隔 1、3、7、14、30 天 · 研究建议已关闭'))
}

function focusRest() {
  if (S.loading)
    return card('Focus and rest', { gap: 12 }, T('专注与休息', { size: 'lg', weight: 600 }), sk(120), [0, 1].map(() => row('Config row', { gap: 12, items: 'center' }, sk(80), spacer(), sk(104, 'Block', 32))), sk(220))
  if (!S.preferences && !S.conflict && !S.partial) return preferenceSummary()
  const conflict = S.conflict
  return card(
    'Focus and rest',
    { gap: 12 },
    T('专注与休息', { size: 'lg', weight: 600 }),
    T('只适用于任务类计划项。', { size: 'xs', color: 'muted-foreground', name: 'Note' }),
    row(
      '默认专注时长',
      { gap: 12, items: 'center' },
      T('默认专注时长', { size: 'sm', name: 'Label' }),
      conflict ? badge('Warning', '待解决') : null,
      spacer(),
      input('Input', S.partial ? '45 分钟' : '50 分钟', conflict ? 'Error' : 'Default', { w: 104 }),
    ),
    conflict
      ? Frame(
          { name: 'Field conflict', flex: 'col', gap: 8, w: 'fill', h: 'hug', p: 10, rounded: rad('md'), stroke: col('warning-dot') },
          row('Conflict head', { gap: 6, items: 'start' }, Icon('triangle-alert', 16, 'warning'), T('默认专注时长已被其他渠道修改，请选择保留哪一个值', { size: 'sm', color: 'warning', w: 'fill' })),
          Inst('Choice', { Checked: 'False', Label: '保留其他修改：45 分钟', Meta: '11月16日 14:12 · Web 设置' }),
          Inst('Choice', { Checked: 'True', Label: '使用本页的修改：50 分钟', Meta: '将基于最新版本重新提交' }),
          row('Conflict actions', { gap: 8, justify: 'end' }, btn('Primary', '确认')),
        )
      : null,
    row(
      '默认休息时长',
      { gap: 12, items: 'center' },
      T('默认休息时长', { size: 'sm', name: 'Label' }),
      spacer(),
      input('Input', '10 分钟', 'Default', { w: 104 }),
    ),
    note('单块调整即修改计划项时段；相邻任务类计划项间隔小于休息时长时报告「缺少必要休息」。'),
  )
}

function reviewIntervals() {
  if (S.loading)
    return card('Review intervals', { gap: 10 }, T('复习默认间隔', { size: 'lg', weight: 600 }), sk(220), [0, 1, 2, 3, 4].map(() => row('Interval', { gap: 12, items: 'center' }, sk(60), spacer(), sk(88, 'Block', 32))), sk(200))
  return card(
    'Review intervals',
    { gap: 10 },
    T('复习默认间隔', { size: 'lg', weight: 600 }),
    T('第 1 轮从任务完成日算起，之后按相邻间隔推导。', { size: 'xs', color: 'muted-foreground', name: 'Note' }),
    Frame(
      { name: 'Intervals', flex: 'col', gap: 8, w: 'fill', h: 'hug' },
      INTERVALS.map((d, i) =>
        row(
          `Interval/${i + 1}`,
          { gap: 12, items: 'center' },
          T(`第 ${i + 1} 轮`, { size: 'sm', name: 'Label' }),
          spacer(),
          input('Input', `${S.partial && i === 1 ? 4 : d} 天`, S.partial && i === 1 ? 'Error' : 'Default', { w: 88 }),
        ),
      ),
    ),
    S.partial ? note('保存失败：第 2 轮 3 天 → 4 天 尚未保存，可以重试。', 'destructive') : null,
    note('新序列开启时保存快照；修改不追溯已有序列；单个序列可在任务详情调整。'),
  )
}

function research() {
  if (S.loading)
    return card('Research advice', { gap: 10 }, T('研究建议', { size: 'lg', weight: 600 }), sk(200, 'Block', 32), sk(260))
  return card(
    'Research advice',
    { gap: 10 },
    T('研究建议', { size: 'lg', weight: 600 }),
    Inst('Switch', { Checked: 'False', State: state('Default'), Label: '允许 AI 参考研究建议' }),
    note('开启后，Plan Tomorrow 可以提出有研究依据的建议，并说明依据、适用限制与不确定性；是否采纳仍由你决定。', 'muted-foreground', 'sm'),
  )
}

// ---------- 画板 ----------
export function schedule({ width, height, name, st = {} }) {
  S = st
  const banner = st.banner ?? (S.unconfigured
    ? alert('Warning', '保存周模板前，草稿无法发布，Plan Tomorrow 不会生成具体排程。')
    : S.offline
      ? alert('Danger', '无法连接本地服务。以下作息可能已过期；编辑、保存与新建已暂停，连接恢复后会重新读取。')
      : null)
  const page = Frame(
    { name, flex: 'col', w: width, h: height ?? 'hug', bg: col('background'), overflow: height ? 'hidden' : undefined },
    Inst('Shell/TopBar', { Page: 'schedule', Connection: st.connection ?? (S.offline ? 'Unavailable' : 'Connected'), GoalCount: 'Shown', w: 'fill' }),
    Frame(
      { name: 'Body', flex: 'col', gap: 16, w: 'fill', h: 'hug', px: 32, pt: 12, pb: 24 },
      header(),
      effectiveStrip(),
      banner,
      dirtyBar(),
      Frame(
        { name: 'Workspace', flex: 'row', items: 'start', gap: 24, w: 'fill', h: 'hug' },
        Frame({ name: 'Main column', flex: 'col', gap: 16, w: 'fill', h: 'hug' }, weekTemplate(width), exceptions(), (S.labels || S.loading) ? labels() : row('Manage activity labels', {}, T('活动标签', { size: 'lg', weight: 600 }), spacer(), act('Secondary', '管理标签'))),
        Frame({ name: 'Aside', flex: 'col', gap: 16, w: 440, h: 'hug' }, budget(), focusRest(), (S.preferences || S.partial || S.conflict || S.loading) && [reviewIntervals(), research()]),
      ),
    ),
    st.toast ? Frame({ name: 'Toast layer', position: 'absolute', x: 0, y: 64, w: width, h: 40, flex: 'row', justify: 'center' }, st.toast) : null,
    st.popover ? Frame({ name: 'Popover layer', position: 'absolute', x: 0, y: 0, w: width, h: height ?? 900 }, st.popover) : null,
    st.overlay ? overlay(width, height, st.overlay) : null,
  )
  S = {}
  return page
}

export const SCHEDULE_ARTBOARDS = [
  { name: 'schedule / 1440×900', width: 1440, x: 0, y: 0, jsx: () => schedule({ width: 1440, height: 900, name: 'schedule / 1440×900' }) },
  { name: 'schedule / 1366×768', width: 1366, x: 1600, y: 0, jsx: () => schedule({ width: 1366, height: 768, name: 'schedule / 1366×768' }) },
  { name: 'schedule / 1366 / 全高', width: 1366, x: 3126, y: 0, jsx: () => schedule({ width: 1366, name: 'schedule / 1366 / 全高' }) },
]
