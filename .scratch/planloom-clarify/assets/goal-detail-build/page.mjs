// goal-detail 页面画板。默认状态的示例数据与文案来自 goal-detail 提示词与复现提示词（以效果图为准）；
// 状态参数 st 用于补充 A、B 与各变体，文案依据见 variants.mjs。
import { el, Frame, T, Icon, Svg, col, rad, hex, Inst } from './lib.mjs'

export const card = (name, p, ...kids) => Frame({ name, flex: 'col', w: 'fill', h: 'hug', bg: col('card'), stroke: col('border'), rounded: rad('lg'), p: 16, ...p }, ...kids)
export const row = (name, p, ...kids) => Frame({ name, flex: 'row', items: 'center', w: 'fill', h: 'hug', ...p }, ...kids)
export const spacer = () => Frame({ name: 'Spacer', w: 'fill', h: 1 })
export const divider = (name = 'Divider') => Frame({ name, w: 'fill', h: 1, bg: col('divider') })

export const btn = (Variant, Label, State = 'Default', p = {}) => Inst('Button', { Variant, State, Label, ...p })
export const badge = (Tone, Label, Style = 'Soft', Size = 'Sm') => Inst('Badge', { Tone, Style, Size, Label })
export const seg = (Tone, w) => Inst('Progress/Segment', { Tone, w })
export const alert = (Tone, Text, p = {}) => Inst('Alert', { Tone, Text, w: 'fill', ...p })
export const more = (Variant = 'Plain', State = 'Default') => Inst('IconButton', { Icon: 'More', Variant, State })

// 当前画板的状态；断连时所有提交按钮禁用（07 Q8.2）
let S = {}
const act = (Variant, Label, State = 'Default', p = {}) => btn(Variant, Label, S.offline && Variant !== 'Link' ? 'Disabled' : State, p)

// ---------- 左栏 ----------
const HEADER = {
  active: () => ({ badge: badge('Info', '进行中', 'Solid', 'Md'), actions: [act('Ghost', '暂停目标'), act('Danger', '取消目标'), act('Secondary', '确认目标完成'), more('Outline')] }),
  paused: () => ({ badge: badge('Warning', '已暂停', 'Solid', 'Md'), actions: [act('Secondary', '恢复目标'), act('Danger', '取消目标'), act('Secondary', '确认目标完成'), more('Outline')] }),
  completed: () => ({ badge: badge('Success', '已完成', 'Solid', 'Md'), actions: [act('Secondary', '撤销完成'), more('Outline')] }),
  cancelled: () => ({ badge: badge('Neutral', '已取消', 'Soft', 'Md'), actions: [more('Outline')] }),
  // ticket 54 G35：归档是独立标记（05 Q3.5），仿照 task-detail「已取消 已归档」：页头只保留取消归档与更多（永久删除）
  archived: () => ({ badge: badge('Neutral', '已取消', 'Soft', 'Md'), extra: badge('Neutral', '已归档', 'Soft', 'Md'), actions: [act('Secondary', '取消归档'), more('Outline')] }),
}

function pageHeader() {
  const h = HEADER[S.status ?? 'active']()
  const goal = S.goal ?? 'Java 后端'
  return Frame(
    { name: 'Goal header', flex: 'col', gap: 8, w: 'fill', h: 'hug', pl: 4 },
    row('Breadcrumb', { gap: 6 }, T('目标', { size: 'sm', color: 'muted-foreground' }), T('/', { size: 'sm', color: 'subtle-foreground' }), T(goal, { size: 'sm', color: 'foreground-soft' })),
    row('Title row', { gap: 12 }, T(goal, { size: '3xl', weight: 600, name: 'Goal name' }), h.badge, h.extra, spacer(), row('Management actions', { gap: 8, w: 'hug' }, h.actions)),
    row(
      'Meta row',
      { gap: 16 },
      badge('Warning', S.priority ?? '优先级 高', 'Soft', 'Md'),
      row('Deadline', { gap: 6, w: 'hug' }, Icon('calendar', 16, 'foreground-soft'), T(S.deadline ?? '截止 2027-03-31', { size: 'base', color: 'foreground-soft' })),
      S.metaExtra ? T(S.metaExtra, { size: 'base', color: 'muted-foreground', name: 'Status time' }) : null,
    ),
  )
}

export function pendingChange(o = {}) {
  const {
    tag = '里程碑延期', meta = 'AI 经 MCP 提议 · 11月15日 21:40', subject = '里程碑「完成订单服务」预计时间',
    before = ['变更前', '11月30日'], after = ['变更后', '12月15日'],
    impact = '关联影响：关联任务 3 个，不改变任务状态和已有计划', ai = '单元测试进度落后约一周，按当前每周投入估算需要多两周。',
    notice, actions, statusBadge, w, body,
  } = o
  return card(
    'Pending change',
    { gap: 7, ...(w ? { w } : {}) },
    row(
      'Pending header',
      { gap: 8 },
      Icon('clock', 18, 'warning'),
      T('待确认变更', { size: 'lg', weight: 600 }),
      badge('Warning', tag),
      statusBadge,
      spacer(),
      T(meta, { size: 'sm', color: 'muted-foreground' }),
    ),
    tag === '里程碑延期' && !body ? null : T(subject, { size: 'lg', weight: 600, name: 'Change subject' }),
    // body：没有「变更前 → 变更后」字段的提议（如历史归属更正）用自定义内容替代对照与影响说明
    body ?? [
      row(
        'Value diff',
        { gap: 12 },
        tag === '里程碑延期' ? T(subject, { size: 'lg', weight: 600, name: 'Change subject', w: 'fill' }) : null,
        Inst('Change/Value', { Tone: 'Before', Label: before[0], Value: before[1], w: tag === '里程碑延期' ? 136 : 'fill' }),
        Icon('arrow-right', 18, 'muted-foreground'),
        Inst('Change/Value', { Tone: 'After', Label: after[0], Value: after[1], w: tag === '里程碑延期' ? 136 : 'fill' }),
      ),
      T(impact, { size: 'base', color: 'foreground-soft', name: 'Impact', w: 'fill' }),
    ],
    ai ? row('AI explanation', { gap: 16, h: 36, px: 14, bg: col('muted'), rounded: rad('sm') }, T('AI 说明', { size: 'base', color: 'muted-foreground' }), T(ai, { size: 'base', color: 'foreground-soft', w: 'fill' })) : null,
    notice,
    actions === undefined ? row('Decision actions', { gap: 8 }, act('Secondary', '重新校验'), spacer(), act('Secondary', '拒绝'), act('Primary', '确认执行')) : actions,
  )
}

const H = 112 // 并行列高度：两个节点（各 52）+ 间距 8
const yTop = 26
const yBot = 86
const yMid = 56
// 分叉与汇合：平滑 S 形细线 + 实心三角箭头，箭头尖端距节点 2px
const arrow = (x, y) => ({ d: `M${x - 6} ${y - 3.5}L${x} ${y}L${x - 6} ${y + 3.5}Z`, fill: hex('connector') })
const line = (d) => ({ d, stroke: hex('connector'), width: 1.25 })
function connectorFork() {
  return Svg('Connector/Fork', 70, H, [line(`M0 ${yMid}H18C32 ${yMid} 30 ${yTop} 44 ${yTop}H63`), line(`M18 ${yMid}C32 ${yMid} 30 ${yBot} 44 ${yBot}H63`), arrow(68, yTop), arrow(68, yBot)])
}
function connectorMerge() {
  return Svg('Connector/Merge', 84, H, [line(`M0 ${yTop}H26C40 ${yTop} 38 ${yMid} 52 ${yMid}H77`), line(`M0 ${yBot}H26C40 ${yBot} 38 ${yMid} 52 ${yMid}`), arrow(82, yMid)])
}

function phaseRoute() {
  const node = (Tone, Status, Name, Detail, p = {}) => Inst('Phase/Node', { Tone, Status, Interaction: p.Interaction ?? 'Default', Name, ...(Detail ? { Detail } : { ShowDetail: false }), w: 'fill', ...p })
  return card(
    'Phase route',
    { gap: 4, pt: 12, pb: 12 },
    T('阶段路线', { size: 'lg', weight: 600 }),
    row(
      'Route',
      { px: 18 },
      node('Green', 'Completed', '基础', '退出条件 2/2 条已有证明'),
      connectorFork(),
      Frame({ name: 'Parallel', flex: 'col', gap: 8, w: 252, h: 'hug' }, node('Blue', 'InProgress', '项目实践', '退出条件 1/2 条已有证明', { Interaction: S.phaseHover ? 'Hover' : 'Default' }), node('Purple', 'InProgress', '面试准备', '退出条件 0/1 条已有证明')),
      connectorMerge(),
      node('Gray', 'NotStarted', '求职冲刺', null),
    ),
  )
}

export function milestoneRow(cols, { expanded, name, meta, status, warn, proof, segs }) {
  return row(
    `Milestone/${name}`,
    { h: expanded ? 32 : 30, gap: cols.gap },
    Frame({ name: 'Chevron', flex: 'row', items: 'center', w: cols.chev, h: 'hug' }, Icon(expanded ? 'chevron-down' : 'chevron-right', 16, 'foreground-soft')),
    T(name, { size: 'base', weight: 600, w: cols.name, name: 'Name' }),
    T(meta, { size: 'sm', color: 'foreground-soft', w: cols.meta, name: 'Meta' }),
    Frame({ name: 'Status', flex: 'row', items: 'center', w: cols.status, h: 'hug' }, status),
    Frame({ name: 'Warning', flex: 'row', items: 'center', w: cols.warn, h: 'hug' }, warn),
    T(proof, { size: 'sm', color: 'foreground-soft', w: 'fill', name: 'Proof' }),
    Frame({ name: 'Proof segments', flex: 'row', items: 'center', justify: 'end', gap: 6, w: cols.segs, h: 'hug' }, segs.map((t) => seg(t, 30))),
  )
}

function milestones(cols) {
  const indent = { pl: cols.chev }
  const ro = S.status === 'cancelled' || S.status === 'archived' // 归档示例为已取消后归档
  const date = S.milestoneDate ?? '11月30日'
  return card(
    'Milestones',
    { gap: 4, pt: 10, pb: 6 },
    row('Milestones header', {}, T('里程碑', { size: 'lg', weight: 600 })),
    Frame(
      { name: 'Milestone list', flex: 'col', w: 'fill', h: 'hug' },
      Frame(
        { name: 'Expanded/完成订单服务', flex: 'col', w: 'fill', h: 'hug', px: 10, stroke: col('border'), rounded: rad('md') },
        milestoneRow(cols, { expanded: true, name: '完成订单服务', meta: `项目实践 · 预计 ${date}`, status: S.milestonePaused ? badge('Warning', '已暂停') : badge('Neutral', '未达成'), warn: S.pending === null || S.pendingResolved || ro ? null : badge('Warning', '有待确认变更'), proof: '成果条件 1/2 条已有证明', segs: ['Success', 'Track'] }),
        Frame(
          { name: 'Conditions', flex: 'col', w: 'fill', h: 'hug', ...indent },
          divider(),
          Inst('Milestone/Condition', { State: ro ? 'ReadOnly' : 'Proven', Text: '订单创建、查询、取消接口全部实现并通过接口测试', Sub: '已完成任务：实现订单接口', w: 'fill' }),
          divider(),
          Inst('Milestone/Condition', { State: ro ? 'MissingReadOnly' : 'Missing', Text: '核心路径单元测试覆盖率不低于 80%', Sub: '缺少成果证明', w: 'fill' }),
        ),
        ro
          ? Frame({ name: 'Footer spacer', w: 'fill', h: 6 })
          : row(
              'Milestone footer',
              { h: 28, gap: 12, ...indent },
              btn('Secondary', '确认达成', 'Disabled', { h: 28 }),
              row('Missing hint', { gap: 6, w: 'hug' }, Icon('circle-alert', 14, 'warning'), T('1 条成果条件缺少证明', { size: 'sm', color: 'warning' })),
              spacer(),
              more(),
            ),
      ),
      Frame(
        { name: 'Collapsed', flex: 'col', w: 'fill', h: 'hug', px: 10 },
        milestoneRow(cols, { name: '掌握 JVM 内存模型', meta: '基础 · 11月2日 已达成', status: badge('Success', '已达成'), warn: badge('Warning', '证明在达成后有修改'), proof: '成果条件 2/2 条已有证明', segs: ['Success', 'Success'] }),
        divider(),
        milestoneRow(cols, { name: '完成 50 道 MySQL 面试题', meta: '未归入阶段 · 预计 12月10日', status: badge('Neutral', '未达成'), warn: null, proof: '成果条件 0/1 条已有证明', segs: ['Track'] }),
      ),
    ),
  )
}

// ---------- 右栏 ----------
// 次级表面统一灰底无边框（2026-11-17 审查优化批次 3 用户决定）：与执行概况、AI 说明、容量等同层级信息块一致，不再盒中盒描边
function progressBox(name, label, value, bar) {
  return Frame(
    { name, flex: 'col', gap: 4, w: 'fill', h: 'hug', py: 4 },
    row('Progress summary', { gap: 12 }, T(label, { size: 'sm', weight: 600 }), spacer(), T(value, { size: 'sm', color: 'foreground-soft', name: 'Value' })),
    bar,
  )
}

function progress() {
  return card(
    'Progress',
    { gap: 8, pt: 14, pb: 14 },
    T('进度', { size: 'lg', weight: 600 }),
    progressBox('Phases', '阶段', '已完成 1 · 进行中 2 · 未开始 1', row('Phase segments', { gap: 2 }, ['Green', 'Blue', 'Purple', 'Gray'].map((t) => seg(t, 'fill')))),
    progressBox('Milestone count', '里程碑', '1 / 共 3 · 已达成', row('Milestone segments', { gap: 6 }, ['Success', 'Track', 'Track'].map((t) => seg(t, 56)))),
    progressBox('Tasks', '关联任务', '8 / 15 项已完成', row('Task units', { gap: 6 }, Array.from({ length: 15 }, (_, i) => seg(i < 8 ? 'Success' : 'Track', 18)))),
    row(
      'Time',
      { gap: 16, pt: 4, px: 12, items: 'stretch' },
      Inst('Stat', { Label: '累计投入', Value: '46 小时 30 分', w: 'fill' }),
      Frame({ name: 'Divider', w: 1, h: 'fill', bg: col('divider') }),
      Inst('Stat', { Label: '本月', Value: '12 小时 10 分', w: 'fill' }),
    ),
  )
}

export const ATTRS = [
  ['说明', '转向 Java 后端开发岗位'],
  ['期望成果', '能独立完成中等规模的 Spring Boot 服务'],
  ['完成标准', '拿到至少一个 Java 后端岗位录用通知'],
  ['当前水平', '熟悉 Java 基础，做过课程项目'],
  ['截止日期', '2027-03-31'],
  ['资源限制', '工作日每天学习不超过 6 小时'],
  ['优先级', '高'],
]
export const field = (Label, Value, State = 'Default') => Inst('Field/Row', { State, Label, Value, w: 'fill' })

function attributes() {
  if (S.attributes) return S.attributes
  return card(
    'Goal attributes',
    { gap: 6, pb: 8 },
    T('目标属性', { size: 'lg', weight: 600 }),
    Frame({ name: 'Fields', flex: 'col', w: 'fill', h: 'hug' }, ATTRS.slice(0, 3).map(([l, v]) => field(l, v))),
    divider(),
    Inst('Disclosure', { State: 'Collapsed', Label: '查看全部属性', w: 'fill' }),
  )
}

export const HISTORY = [
  ['Warning', '11月15日 21:40 · AI 经 MCP', '提议里程碑延期「完成订单服务」· 待确认'],
  ['Neutral', '11月14日 20:05 · Web', '截止日期 2027-02-28 → 2027-03-31'],
  ['Success', '11月3日 09:12 · AI 提议，Web 确认', '阶段切换：「基础」已完成，「项目实践」「面试准备」进入进行中'],
  ['Success', '11月2日 21:30 · Web', '确认里程碑达成「掌握 JVM 内存模型」'],
]
export const historyItems = (items) => items.flatMap(([Tone, Meta, Body], i) => [i ? divider() : null, Inst('History/Item', { Tone, Size: 'Default', Meta, Body, w: 'fill' })])

function history() {
  const items = S.history ?? HISTORY.slice(0, 2)
  return card(
    'Change history',
    { gap: 0, pb: 8 },
    T('变更历史', { size: 'lg', weight: 600 }),
    Frame({ name: 'Spacer', w: 'fill', h: 8 }),
    divider(),
    historyItems(items),
    divider(),
    row('History footer', { justify: 'center', h: 32 }, btn('Link', '查看全部')),
  )
}

// ---------- 画板 ----------
const COLS = {
  // 1366 下证明文字列约 150，刚好容纳「成果条件 1/2 条已有证明」
  1440: { gap: 6, chev: 20, name: 180, meta: 194, status: 72, warn: 134, segs: 66 },
  1366: { gap: 6, chev: 16, name: 168, meta: 164, status: 58, warn: 128, segs: 66 },
}
export const cols1440 = COLS[1440]

// st：status（active/paused/completed/cancelled/archived）、pending（null 表示无待确认变更）、pendingResolved（卡片仍在但提议已结束，里程碑不再标「有待确认变更」）、
// milestonePaused（展开的里程碑为已暂停）、banner、offline、
// connection、goalCount（0 时隐藏「目标」待确认数量）、history、attributes、header/main/aside（页头与整栏替换）、overlay（遮罩层内容）、toast
export function goalDetail({ width, height, name, st = {} }) {
  S = st
  const head = st.header ?? pageHeader()
  const main = st.main ?? [st.banner, st.pending === null ? null : st.pending ?? pendingChange(), milestones(COLS[width]), phaseRoute()]
  const aside = st.aside ?? [progress(), attributes(), history()]
  const page = Frame(
    { name, flex: 'col', w: width, h: height ?? 'hug', bg: col('background'), overflow: height ? 'hidden' : undefined },
    Inst('Shell/TopBar', { Page: 'goals', Connection: st.connection ?? 'Connected', GoalCount: st.goalCount === 0 ? 'Hidden' : 'Shown', w: 'fill' }),
    // 页头横跨主栏与右栏，两栏在页头下方顶端对齐（2026-11-17 用户决定，与 task-detail 一致）
    Frame(
      { name: 'Body', flex: 'col', gap: 16, w: 'fill', h: 'hug', px: 32, pt: 12, pb: 24 },
      head,
      Frame(
        { name: 'Workspace', flex: 'row', items: 'start', gap: 24, w: 'fill', h: 'hug' },
        Frame({ name: 'Main column', flex: 'col', gap: 16, w: 'fill', h: 'hug' }, main),
        Frame({ name: 'Aside', flex: 'col', gap: 16, w: 440, h: 'hug' }, aside),
      ),
    ),
    st.toast ? Frame({ name: 'Toast layer', position: 'absolute', x: 0, y: 64, w: width, h: 40, flex: 'row', justify: 'center' }, st.toast) : null,
    st.overlay ? overlay(width, height, st.overlay) : null,
  )
  S = {}
  return page
}

// 遮罩：10% 暗色；dialog 居中，drawer 贴右
export function overlay(width, height, { kind, content, top, bottom }) {
  // 侧边浮层无遮罩；靠右（右缘对齐信息栏）。最终坐标在构建末尾按实测高度计算：top 为触发元素上缘，bottom 为浮层底边应停的位置，并夹在视口内（边距 16）
  if (kind === 'popover')
    return Frame({ name: `Popover layer|${top !== undefined ? `top=${top}` : `bottom=${bottom}`}`, position: 'absolute', x: 0, y: 0, w: width, h: height }, content)
  return Frame(
    { name: kind === 'drawer' ? 'Drawer layer' : 'Dialog layer', position: 'absolute', x: 0, y: 0, w: width, h: height, bg: col('overlay'), flex: 'row', justify: kind === 'drawer' ? 'end' : 'center', items: kind === 'drawer' ? 'stretch' : 'center' },
    content,
  )
}

// 弹窗外壳：白底、radius/lg、细边框；标题 + 关闭 + 内容 + 底部按钮
export function dialog(title, body, footer, w = 520) {
  return Frame(
    { name: `Dialog/${title}`, flex: 'col', gap: 16, w, h: 'hug', p: 20, bg: col('card'), stroke: col('border'), rounded: rad('lg') },
    row('Dialog header', { gap: 12, items: 'start' }, T(title, { size: 'xl', weight: 600, w: 'fill', name: 'Title' }), Inst('IconButton', { Icon: 'Close', Variant: 'Plain', State: 'Default' })),
    Frame({ name: 'Dialog body', flex: 'col', gap: 12, w: 'fill', h: 'hug' }, body),
    footer ? row('Dialog footer', { gap: 8, justify: 'end' }, footer) : null,
  )
}

export const ARTBOARDS = [
  { name: 'goal-detail / 1440×900', width: 1440, x: 0, y: 0, jsx: () => goalDetail({ width: 1440, height: 900, name: 'goal-detail / 1440×900' }) },
  { name: 'goal-detail / 1366×768', width: 1366, x: 1600, y: 0, jsx: () => goalDetail({ width: 1366, height: 768, name: 'goal-detail / 1366×768' }) },
  { name: 'goal-detail / 1366 / 全高', width: 1366, x: 3126, y: 0, jsx: () => goalDetail({ width: 1366, name: 'goal-detail / 1366 / 全高' }) },
]
