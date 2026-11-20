// day-versions 覆盖层画板（day-versions 设计 ticket 32）。宿主为 day-plan，入口为日期工具栏的「版本历史」。
// 用户决定：沿用侧边浮层 Popover/Panel（Kind=View，宽 440），靠右覆盖右栏位置；中栏与时间轴不变，当前选中项保留；
// 浮层打开期间右栏详情让位（不显示，栏宽保留），关闭后恢复，浮层下方不露出半截详情。
// 每个版本与上一版本比较（schema §4.4 由相邻快照按 plan_item_id 比较，时间与来源取自该版本的操作记录），可展开查看该版本的完整计划项；
// 第 1 版由草稿发布，只显示摘要「由草稿发布 · 共 N 项」与草稿来源，不逐项列为新增。
// 正式计划只有 Web 能写入（05 Q11），可改的只有时段、新增与删除（05 Q6.4–6.5），所以版本来源只有 Web；第 1 版的内容来自 AI 经 MCP 生成的草稿。
// 示例场景沿用 day-plan 默认页面：2026-11-16 周一 14:20，正式计划第 3 版（7 项），选中第 3 项。版本数据为示例（不是需求事实），见 ticket 32 Comments。
import { Frame, T, Icon, Inst, col, rad } from './lib.mjs'
import { row, spacer, divider, btn, badge, alert } from './page.mjs'
import { sidePanel } from './variants.mjs'
import { dayPlan, ITEMS, WORKSPACE_TOP } from './day-plan.mjs'
import { PAST_DAY } from './day-plan-variants.mjs'

// ---------- 示例数据 ----------
// changes：{ kind, title, was（原值，删除线）, now, id（仍在当前版本中的计划项可定位；已删除的不写） }
const at = (id, time) => (it) => (it.id === id ? { ...it, time } : it)
const without = (id) => (it) => it.id !== id
// 默认：第 2 版新增第 7 项；第 3 版把第 3 项从 11:00–11:50 移到 11:10–12:00。第 1 版即为发布时的 6 项
export const VERSIONS = [
  { no: 3, date: '11月16日', meta: '11:05 · Web', items: ITEMS, changes: [{ kind: 'Moved', title: '刷 MySQL 面试题', was: '11:00–11:50', now: '11:10–12:00 · 50 分钟', id: 3 }] },
  { no: 2, date: '11月16日', meta: '08:12 · Web', items: ITEMS.map(at(3, '11:00–11:50')), changes: [{ kind: 'Added', title: '算法练习：二叉树遍历', now: '19:00–20:30 · 1 小时 30 分', id: 7 }] },
  { no: 1, date: '11月15日', meta: '22:40 · Web 发布', items: ITEMS.filter(without(7)).map(at(3, '11:00–11:50')), publish: '草稿由 AI 经 MCP 生成，发布前有 Web 修改' },
]

// 被删除的计划项只出现在删除它之前的版本中；名称与时段为示例数据
const ERRATA = { id: 8, time: '20:40–21:20', title: '整理错题本' }

// 过去业务日（11-15，计划层已冻结）：第 1 版 11-14 22:30 发布 8 项，第 2 版删除「整理错题本」，第 2 版即该日最终有效版本（03 Q10.2）
const PAST_ITEMS = PAST_DAY.items
const PAST_VERSIONS = [
  { no: 2, date: '11月15日', meta: '09:40 · Web', items: PAST_ITEMS, changes: [{ kind: 'Removed', title: ERRATA.title, now: `${ERRATA.time} · 40 分钟` }] },
  { no: 1, date: '11月14日', meta: '22:30 · Web 发布', items: [...PAST_ITEMS, ERRATA], publish: '草稿由 AI 经 MCP 生成，发布前有 Web 修改' },
]

// 只有第 1 版：发布后还没有计划层修改
const ONLY_FIRST = [{ no: 1, date: '11月15日', meta: '22:40 · Web 发布', items: ITEMS, publish: '草稿由 AI 经 MCP 生成，发布前有 Web 修改' }]

// 版本很多：同一天多次调整（第 4、5 版两次移动同一计划项也各是一个版本，03 Q9.1）；最终为 day-plan 默认页面的 7 项
const MANY = [
  { no: 7, date: '11月16日', meta: '11:05 · Web', items: ITEMS, changes: [{ kind: 'Moved', title: '刷 MySQL 面试题', was: '11:20–12:10', now: '11:10–12:00 · 50 分钟', id: 3 }] },
  { no: 6, date: '11月16日', meta: '10:40 · Web', items: ITEMS.map(at(3, '11:20–12:10')), changes: [{ kind: 'Moved', title: '刷 MySQL 面试题', was: '11:00–11:50', now: '11:20–12:10 · 50 分钟', id: 3 }] },
  { no: 5, date: '11月16日', meta: '09:06 · Web', items: ITEMS.map(at(3, '11:00–11:50')), changes: [{ kind: 'Moved', title: 'Docker 入门：镜像与容器', was: '13:20–14:00', now: '13:30–14:10 · 40 分钟', id: 4 }] },
  { no: 4, date: '11月16日', meta: '09:05 · Web', items: ITEMS.map(at(3, '11:00–11:50')).map(at(4, '13:20–14:00')), changes: [{ kind: 'Moved', title: 'Docker 入门：镜像与容器', was: '13:00–13:40', now: '13:20–14:00 · 40 分钟', id: 4 }] },
  { no: 3, date: '11月16日', meta: '08:15 · Web', items: ITEMS.map(at(3, '11:00–11:50')).map(at(4, '13:00–13:40')), changes: [{ kind: 'Removed', title: ERRATA.title, now: `${ERRATA.time} · 40 分钟` }] },
  { no: 2, date: '11月16日', meta: '08:12 · Web', items: [...ITEMS.map(at(3, '11:00–11:50')).map(at(4, '13:00–13:40')), ERRATA], changes: [{ kind: 'Added', title: '算法练习：二叉树遍历', now: '19:00–20:30 · 1 小时 30 分', id: 7 }] },
  { no: 1, date: '11月15日', meta: '22:40 · Web 发布', items: [...ITEMS.filter(without(7)).map(at(3, '11:00–11:50')).map(at(4, '13:00–13:40')), ERRATA], publish: '草稿由 AI 经 MCP 生成，发布前有 Web 修改' },
]

const KIND = { Added: '新增', Removed: '删除', Moved: '移动', Changed: '字段变化' }

// ---------- 浮层内容 ----------
// 一条改动：Diff/Marker（只写类型，来源已在版本行）+ 计划项名称 + 原值（删除线）→ 新值；仍在当前版本中的计划项可定位，
// 已删除的计划项名称加删除线（同 day-draft 删除项），右侧注明不在当前（最终）版本中
function change(c, latest) {
  const gone = c.kind === 'Removed'
  return row(
    `Change/${c.title}`,
    { gap: 10, items: 'start' },
    Inst('Diff/Marker', { Kind: c.kind, Label: KIND[c.kind] }),
    Frame(
      { name: 'Text', flex: 'col', gap: 2, w: 'fill', h: 'hug' },
      T(c.title, { size: 'sm', weight: 500, color: gone ? 'muted-foreground' : 'foreground', textDecoration: gone ? 'strikethrough' : undefined, w: 'fill', name: 'Title' }),
      row(
        'Values',
        { gap: 6, w: 'fill' },
        c.was ? T(c.was, { size: 'xs', color: 'muted-foreground', textDecoration: 'strikethrough', name: 'Was' }) : null,
        c.was ? Icon('arrow-right', 12, 'muted-foreground') : null,
        T(c.now, { size: 'xs', color: 'foreground-soft', name: 'Now' }),
      ),
    ),
    c.id ? btn('Link', '定位到计划项') : T(`不在${latest}中`, { size: 'xs', color: 'muted-foreground', name: 'Gone' }),
  )
}

// 版本的完整计划项（快照）：本版改动涉及的计划项带同一个差异标记
function snapshot(v) {
  const marked = new Map((v.changes ?? []).filter((c) => c.id).map((c) => [c.id, c.kind]))
  return Frame(
    { name: 'Snapshot', flex: 'col', gap: 6, w: 'fill', h: 'hug', px: 12, py: 10, rounded: rad('md'), bg: col('secondary') },
    v.items.map((it) =>
      row(
        `Snapshot item/${it.id}`,
        { gap: 10 },
        T(it.time, { size: 'xs', color: 'foreground-soft', w: 76, name: 'Range' }),
        T(it.review ? `复习：${it.title}` : it.title, { size: 'xs', w: 'fill', name: 'Title' }),
        marked.has(it.id) ? Inst('Diff/Marker', { Kind: marked.get(it.id), Label: KIND[marked.get(it.id)] }) : null,
      ),
    ),
  )
}

// latest：最新版本的徽标文字（今天与未来为「当前版本」，计划层已冻结的过去业务日为「最终版本」）
function version(v, expanded, latest) {
  return Frame(
    { name: `Version/${v.no}`, flex: 'col', gap: 10, w: 'fill', h: 'hug' },
    row('Head', { gap: 8 }, T(`第 ${v.no} 版`, { size: 'sm', weight: 600, name: 'Title' }), v.latest ? badge('Neutral', latest) : null, spacer(), T(v.meta, { size: 'xs', color: 'muted-foreground', name: 'Meta' })),
    v.publish
      ? Frame(
          { name: 'Publish', flex: 'col', gap: 2, w: 'fill', h: 'hug' },
          T(`由草稿发布 · 共 ${v.items.length} 项`, { size: 'sm', weight: 500, w: 'fill', name: 'Summary' }),
          T(v.publish, { size: 'xs', color: 'foreground-soft', w: 'fill', name: 'Source' }),
        )
      : v.changes.map((c) => change(c, latest)),
    expanded ? snapshot(v) : null,
    Inst('Disclosure', { State: expanded ? 'Expanded' : 'Collapsed', Label: expanded ? '收起完整计划' : v.publish ? '查看完整计划' : `查看完整计划（${v.items.length} 项）`, w: 'fill', name: `Version snapshot toggle/${v.no}` }),
  )
}

// 版本按保存日期分组（03 Q9.5，只分组，不合并版本），新版本在上
function versionList(versions, expand, latest) {
  const dates = [...new Set(versions.map((v) => v.date))]
  return dates.map((d, i) =>
    Frame(
      { name: `Group/${d}`, flex: 'col', gap: 12, w: 'fill', h: 'hug' },
      i ? divider() : null,
      T(d, { size: 'xs', weight: 600, color: 'muted-foreground', name: 'Date' }),
      versions.filter((v) => v.date === d).flatMap((v, k) => [k ? divider() : null, version({ ...v, latest: v === versions[0] }, v.no === expand, latest)]),
    ),
  )
}

// Body 超过视口可用高度时只滚动 Body（Popover/Panel 规则）：固定高度并裁切，右侧画滚动条，内容让出滚动条的宽度
const BODY_W = 400
function scrollArea(h, kids) {
  return Frame(
    { name: 'Scroll area', w: BODY_W, h, overflow: 'hidden' },
    Frame({ name: 'Scroll content', flex: 'col', gap: 16, w: BODY_W - 12, h: 'hug', position: 'absolute', x: 0, y: 0 }, kids),
    Frame({ name: 'Scrollbar', position: 'absolute', x: BODY_W - 4, y: 0, w: 4, h: Math.round(h * 0.42), rounded: rad('full'), bg: col('border-strong') }),
  )
}

// o：versions、expand（展开完整内容的版本号）、frozen（过去业务日）、scroll（Body 可视高度）、state（Loading）、failed（读取失败的说明）
export function versionsPanel(o = {}) {
  const versions = o.versions ?? VERSIONS
  const latest = o.frozen ? '最终版本' : '当前版本'
  if (o.state === 'Loading') return sidePanel({ title: '版本历史', w: 440, state: 'Loading' })
  if (o.failed) return sidePanel({ title: '版本历史', w: 440, body: [row('Failed', { gap: 8, items: 'start' }, alert('Danger', o.failed), btn('Secondary', '重试'))] })
  const head = [
    `共 ${versions.length} 版。`,
    o.frozen ? '该日计划已冻结。' : '',
    versions.length > 1 ? '各版与上一版比较。' : '发布后尚无计划改动。',
  ].join('')
  const kids = [T(head, { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Intro' }), versionList(versions, o.expand, latest)]
  return sidePanel({ title: '版本历史', w: 440, body: o.scroll ? [scrollArea(o.scroll, kids)] : kids })
}

// ---------- 画板 ----------
// 宿主为 day-plan（默认今天、选中第 3 项）；浮层顶端与三栏顶端对齐，右缘对齐右栏，右栏详情让位。
// 标题提示条（Alert 36 + 间距 16）把工作区整体下移 52，浮层随之下移；build.mjs 实测浮层顶端等于中栏顶端
const BANNER_SHIFT = 52
export function dayVersions({ width, height = 900, name, host = {}, panel }) {
  const top = WORKSPACE_TOP + (host.banner ? BANNER_SHIFT : 0)
  return dayPlan({ width, height, name, st: { ...host, aside: [], overlay: { kind: 'popover', top, content: versionsPanel(panel?.scroll || panel?.expand ? { ...panel, scroll: height - top - 16 - 92 } : panel) } } })
}

const W = 1440
const OFFLINE = { connection: 'Unavailable', offline: true, banner: alert('Danger', '无法连接本地服务。以下数据可能已过期，提交已暂停；连接恢复后会重新读取。') }
// 变体：每行 4 张（与默认画板的列距 1600 相同）
const VARIANTS = [
  ['展开第 1 版完整内容', {}, { expand: 1 }],
  ['过去业务日 含删除', PAST_DAY, { versions: PAST_VERSIONS, frozen: true }],
  ['只有第 1 版', { version: '正式计划 · 第 1 版' }, { versions: ONLY_FIRST }],
  ['版本很多 Body 滚动', { version: '正式计划 · 第 7 版' }, { versions: MANY, scroll: true }],
  ['加载中', {}, { state: 'Loading' }],
  ['服务不可用', OFFLINE, { failed: '无法读取版本历史：无法连接本地服务。连接恢复后会自动重新读取，也可以手动重试。' }],
  ['展开第 2 版完整内容', {}, { expand: 2 }],
]

export const DAY_VERSIONS_ARTBOARDS = [
  { name: 'day-versions / 1440×900', width: 1440, x: 0, y: 0, jsx: () => dayVersions({ width: 1440, name: 'day-versions / 1440×900' }) },
  { name: 'day-versions / 1366×768', width: 1366, x: 1600, y: 0, jsx: () => dayVersions({ width: 1366, height: 768, name: 'day-versions / 1366×768' }) },
]

export const DAY_VERSIONS_VARIANTS = VARIANTS.map(([v, host, panel], i) => {
  const name = `day-versions / 变体 / ${v}`
  return { name, width: W, x: (i % 4) * 1600, y: 1100 + Math.floor(i / 4) * 1100, jsx: () => dayVersions({ width: W, name, host, panel }) }
})
