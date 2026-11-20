// rules 页面画板（rules 设计 ticket 37）。
// 用户决定（2026-11-17）：单栏「规则区 → 决策区」；规则用卡片列表；已停用规则默认隐藏，规则区顶部「显示已停用」开关；
// 决策按状态分组（待处理 → 已确认 → 跳过）；正文/范围编辑与停用恢复用弹窗，变更历史用右侧 440 浮层。
// 规则来源：rule（body、date_from/date_to、status、disabled_reason）、rule_goal 与 field_revision；已过期为派生状态（06 Q5.3）。
// 待确认提议为 pending_change（target_type=RULE），就地显示在对应规则下（02 Q14），审核沿用 goal-detail 的待确认变更区。
// 决策来自 decision、decision_link、decision_dependency，只读；已确认只表示规划结论已定，不是重大操作的真实确认（02 Q7、F08、F09）。
// 示例数据为演示（不是需求事实）：业务日期 2026-11-16，目标与任务沿用 goal-detail / goal-list / task-list 的示例。
import { Frame, T, Inst, Icon, col, rad } from './lib.mjs'
import { card, row, spacer, divider, btn, badge, alert, overlay, pendingChange } from './page.mjs'

const W = 1440
const H = 900

// ---------- 示例数据 ----------
// [正文, 目标集合, 起始日期, 结束日期, 状态, 更新时间, 来源, 附加]
// 状态：active 生效中、expired 已过期（仍生效，派生）、disabled 用户停用、scope 目标范围清空后自动停用。
// 全局规则 = 目标集合与日期区间都为空；长期规则 = 只有目标集合；临时规则 = 带日期区间（06 Q5）。
export const RULES = [
  ['Java 后端目标在 11月17日 只安排半天学习，优先保证项目实践。', ['Java 后端'], '2026-11-17', '2026-11-17', 'active', '11月15日 21:40', 'AI 提议，Web 确认', { proposal: true }],
  ['数据库专项在本周不安排新任务，只复习已完成内容。', ['数据库专项'], '2026-11-16', '2026-11-22', 'active', '11月14日 20:05', 'Web'],
  ['每天至少安排 2 小时学习，除非当日有已确认的休息安排。', [], null, null, 'active', '11月10日 09:12', 'AI 提议，Web 确认'],
  ['Java 学习优先项目实践，理论学习排在项目实践之后。', ['Java 后端'], null, null, 'active', '11月3日 21:30', 'AI 提议，Web 确认'],
  ['晚上 22:30 之后不安排任务类计划项。', [], null, null, 'active', '10月28日 08:40', 'Web'],
  ['周日不安排工作与项目实践。', [], null, null, 'active', '10月20日 19:10', 'AI 提议，Web 确认'],
  ['本周先用课程项目复习，暂停算法新题。', ['Java 后端'], '2026-11-09', '2026-11-15', 'expired', '11月9日 08:30', 'Web'],
  ['每天先完成数据库练习，再学习 Spring。', ['数据库专项'], null, null, 'disabled', '11月2日 10:20', 'Web'],
  ['DevOps 目标每周至少安排 2 次实践。', [], null, null, 'scope', '11月1日 16:45', 'Web'],
]

const STATUS = {
  active: ['Info', '生效中'],
  expired: ['Neutral', '已过期'],
  disabled: ['Neutral', '已停用'],
  scope: ['Neutral', '已停用'],
}

// 决策：[问题, 结论/说明, 更新时间, 关联对象, 依赖的决策（可选）]
const DECISIONS = {
  pending: [
    ['项目实践与理论学习的先后顺序是否固定？', '等待下次 Goal Planning 对话处理；本次未形成结论。', '11月15日', [['目标', 'Java 后端']], 'Java 后端采用项目实践先行路线'],
    ['数据库专项是否延长到 2027 年 1 月？', '等待下次 Goal Planning 对话处理；本次未形成结论。', '11月14日', [['目标', '数据库专项']], '数据库专项先补原理还是先刷题'],
  ],
  confirmed: [
    ['Java 后端采用项目实践先行路线。', '阶段路线：基础 → 项目实践 + 面试准备（并行）→ 求职冲刺。', '11月2日', [['目标', 'Java 后端']], null],
    ['数据库专项先补原理还是先刷题？', '先补 MySQL 与索引原理，再集中刷题。', '11月1日', [['目标', '数据库专项']], null],
    ['每天学习时长下限是否提高？', '保持至少 2 小时；周末不降低，并写入长期规则。', '10月28日', [['规则', '每天至少安排 2 小时学习']], null],
    ['是否为英语技术阅读单独建目标？', '保持归档，不单独建目标；需要时在已有目标下安排阅读任务。', '10月22日', [['目标', '英语阅读（已归档）']], null],
  ],
  skipped: [
    ['是否为 DevOps 目标单独设置周末作息例外？', '跳过：不单独设置，周末沿用周模板。', '10月18日', [['目标', 'DevOps']], null],
  ],
}

// 新规则提议（RULE_CREATE，ticket 54 G14）：MCP 新建长期或全局规则时生成待确认变更，确认前不创建规则；提议带完整正文与适用范围，
// 目标规则尚不存在（target.id 为 null）。Web 只审核，不提供新建规则入口（ticket 50 Q5、Q9）。
export const NEW_RULE = ['Java 后端每周至少安排 1 次模拟面试。', ['Java 后端'], null, null, 'active', '11月16日 10:05', 'AI 提议，Web 确认']

const fmtDate = (d) => {
  const [, m, day] = d.split('-').map(Number)
  return `${m}月${day}日`
}
const dateRange = (r) => (r[2] === r[3] ? fmtDate(r[2]) : `${fmtDate(r[2])} 至 ${fmtDate(r[3])}`)
const ruleType = (r) => (r[2] ? '临时规则' : r[1].length ? '长期规则' : '全局规则')
const isDisabled = (r) => r[4] === 'disabled' || r[4] === 'scope'

// st.newProposals：新规则提议的状态列表（'pending' 待审核、'invalid' 确认后返回 INVALIDATED）；st.noRuleProposal：只隐藏规则下的提议，
// 不改顶栏徽标；st.extraRules：确认新规则提议后列表顶部出现的新规则；st.noRules：还没有任何规则
let S = {}
const isOff = () => Boolean(S.offline)
const state = (s = 'Default') => (isOff() ? 'Disabled' : s)
const act = (Variant, Label, s = 'Default', p = {}) => btn(Variant, Label, state(s), p)
const sk = (w, shape = 'Line', h) => Inst('Skeleton', { Shape: shape, w, ...(h ? { h } : {}) })
const note = (text, color = 'muted-foreground', size = 'xs') => T(text, { size, color, w: 'fill', name: 'Note' })
const chip = (text) => Frame({ name: `Chip/${text}`, flex: 'row', items: 'center', h: 24, px: 8, rounded: rad('full'), bg: col('secondary') }, T(text, { size: 'xs', color: 'foreground-soft', name: 'Label' }))
const sep = () => Frame({ name: 'Separator', w: 1, h: 12, bg: col('divider') })
const meta = (text, name = 'Meta') => T(text, { size: 'xs', color: 'muted-foreground', name })
const hideRuleProposal = () => Boolean(S.noProposal || S.noRuleProposal)
const ruleList = () => (S.noRules ? [] : [...(S.extraRules ?? []), ...RULES])

// ---------- 页头 ----------
function pageHeader() {
  return row(
    'Page header',
    { gap: 16, pl: 4, items: 'end' },
    Frame(
      { name: 'Title', flex: 'col', gap: 4, w: 'fill', h: 'hug' },
      T('规则与决策', { size: '3xl', weight: 600, name: 'Page title' }),
      S.loading ? sk(620) : T('规则由 Goal Planning 与 Plan Tomorrow 在对话中提出；这里可以修改正文、调整适用范围、停用与恢复，不能新建或永久删除。决策由规划对话记录，只读。', { size: 'sm', color: 'muted-foreground', name: 'Page note' }),
    ),
  )
}

// ---------- 规则区 ----------
// 适用范围：目标集合与日期区间两个可选维度；显示派生的「已过期」。目标集合被清空的规则不能显示成全局规则。
function scopeRow(r) {
  const emptied = r[4] === 'scope'
  return row(
    'Scope',
    { gap: 12, items: 'center', w: 'hug' },
    row(
      'Goals',
      { gap: 6, items: 'center', w: 'hug' },
      Icon('flag-triangle-right', 14, 'muted-foreground'),
      T('目标', { size: 'xs', color: 'muted-foreground' }),
      emptied ? T('目标范围已清空', { size: 'sm', color: 'warning', name: 'Empty goals' }) : r[1].length ? r[1].map((g) => chip(g)) : T('所有目标', { size: 'sm', color: 'foreground-soft' }),
    ),
    sep(),
    row(
      'Dates',
      { gap: 6, items: 'center', w: 'hug' },
      Icon('calendar', 14, 'muted-foreground'),
      T('日期', { size: 'xs', color: 'muted-foreground' }),
      r[2] ? chip(dateRange(r)) : T('所有日期', { size: 'sm', color: 'foreground-soft' }),
    ),
    emptied ? null : T(ruleType(r), { size: 'xs', color: 'muted-foreground', name: 'Rule type' }),
  )
}

export function ruleCard(r, i) {
  const [tone, label] = STATUS[r[4]]
  const disabled = isDisabled(r)
  return card(
    `Rule/${i + 1}`,
    { gap: 10, pt: 14, pb: 12 },
    row(
      'Rule header',
      { gap: 8, items: 'center' },
      badge(tone, label),
      r[7]?.proposal && !hideRuleProposal() ? badge('Warning', '有待确认提议') : null,
      spacer(),
      meta(`更新于 ${r[5]} · ${r[6]}`, 'Updated'),
    ),
    T(r[0], { size: 'lg', weight: 500, name: 'Rule body', w: 'fill' }),
    r[4] === 'scope'
      ? row(
          'Empty scope warning',
          { gap: 6, items: 'start' },
          Icon('triangle-alert', 14, 'warning'),
          T('最后一个目标被永久删除后自动停用；恢复前须先指定至少一个目标，不会因此变成全局规则。', { size: 'sm', color: 'warning', w: 'fill', name: 'Scope warning' }),
        )
      : null,
    row(
      'Rule footer',
      { gap: 16, items: 'center' },
      scopeRow(r),
      spacer(),
      disabled
        ? row('Actions', { gap: 4, w: 'hug' }, btn('Ghost', '变更历史'), act('Secondary', '恢复'))
        : row('Actions', { gap: 4, w: 'hug' }, act('Ghost', '编辑正文'), act('Ghost', '调整适用范围'), btn('Ghost', '变更历史'), act('Ghost', '停用')),
    ),
  )
}

// 待确认提议就地显示在对应规则下；审核交互沿用 goal-detail 的待确认变更区（02 Q14）。
function proposal(r) {
  return pendingChange({
    tag: '适用范围变更',
    meta: 'AI 经 MCP 提议 · 11月15日 21:40',
    subject: `规则「${r[0]}」的适用范围`,
    before: ['当前', '临时规则 · 目标 Java 后端 · 11月17日'],
    after: ['提议', '长期规则 · 目标 Java 后端 · 不限日期'],
    impact: '影响：从 11月18日 起，Java 后端的所有后续业务日期都按此规则规划；其他目标、已有正式计划与执行记录不变。确认后立即生效并记入变更历史。',
    ai: '你上次说「以后都按这个来」；提议移除日期区间，使其成为长期规则。',
    actions: isOff()
      ? row('Decision actions', { gap: 8 }, btn('Secondary', '重新校验', 'Disabled'), spacer(), btn('Secondary', '拒绝', 'Disabled'), btn('Primary', '确认执行', 'Disabled'))
      : undefined,
  })
}

// 审核沿用待确认变更卡：显示提议的正文与适用范围；确认时后端重新校验，200 也可能是 INVALIDATED，须按结果显示，不提示创建成功（G13）
function newRuleProposal(status, i) {
  const invalid = status === 'invalid'
  const off = isOff()
  return card(
    `New rule proposal/${i + 1}`,
    { gap: 7 },
    row(
      'Pending header',
      { gap: 8 },
      Icon('clock', 18, 'warning'),
      T('待确认变更', { size: 'lg', weight: 600 }),
      badge('Warning', '新规则提议'),
      invalid ? badge('Danger', '已失效') : null,
      spacer(),
      T('AI 经 MCP 提议 · 11月16日 09:20', { size: 'sm', color: 'muted-foreground' }),
    ),
    T(NEW_RULE[0], { size: 'lg', weight: 600, w: 'fill', name: 'Change subject' }),
    scopeRow(NEW_RULE),
    T('确认后创建这条长期规则并立即生效，记入变更历史；拒绝或提议失效时不创建规则。', { size: 'base', color: 'foreground-soft', w: 'fill', name: 'Impact' }),
    row('AI explanation', { gap: 16, h: 36, px: 14, bg: col('muted'), rounded: rad('sm') }, T('AI 说明', { size: 'base', color: 'muted-foreground' }), T('你在 Goal Planning 中说「每周都要练一次面试」；提议记为 Java 后端的长期规则。', { size: 'base', color: 'foreground-soft', w: 'fill' })),
    invalid
      ? alert('Danger', '确认未执行：这条提议已失效，没有创建规则。原因：提议后目标「Java 后端」有修改，提议时的校验依据不再成立。需要时请让 AI 重新提议。')
      : row('Decision actions', { gap: 8 }, btn('Secondary', '重新校验', off ? 'Disabled' : 'Default'), spacer(), btn('Secondary', '拒绝', off ? 'Disabled' : 'Default'), btn('Primary', '确认执行', off ? 'Disabled' : 'Default')),
  )
}

function newProposalsBlock() {
  const list = S.newProposals ?? []
  if (!list.length) return null
  return Frame(
    { name: 'New rule proposals', flex: 'col', gap: 8, w: 'fill', h: 'hug' },
    row('New proposals header', { gap: 8, items: 'center' }, T('新规则提议', { size: 'base', weight: 600 }), T(`${list.length} 项 · 确认前不会生效`, { size: 'sm', color: 'muted-foreground', name: 'Proposal count' })),
    list.map((st, i) => newRuleProposal(st, i)),
  )
}

const rulesEmpty = () =>
  card(
    'Rules empty',
    { gap: 6, items: 'center', justify: 'center', h: 180 },
    Icon('git-fork', 24, 'muted-foreground'),
    T('还没有规则', { size: 'lg', weight: 600, name: 'Empty title' }),
    T('规则由 Goal Planning 与 Plan Tomorrow 在对话中提出；确认新规则提议后会出现在这里。Web 不提供新建入口。', { size: 'sm', color: 'muted-foreground', name: 'Empty text' }),
  )

function rulesSection() {
  const showDisabled = Boolean(S.showDisabled)
  const all = ruleList()
  const shown = all.filter((r) => showDisabled || !isDisabled(r))
  const count = (s) => all.filter((r) => r[4] === s).length
  const countText = `${count('active')} 条生效中 · ${count('expired')} 条已过期 · ${count('disabled') + count('scope')} 条已停用`
  if (S.loading)
    return Frame(
      { name: 'Rules', flex: 'col', gap: 12, w: 'fill', h: 'hug' },
      row(
        'Rules header',
        { gap: 8, items: 'center' },
        T('规则', { size: 'lg', weight: 600 }),
        sk(200),
        spacer(),
        sk(72),
      ),
      Frame(
        { name: 'Rule list', flex: 'col', gap: 16, w: 'fill', h: 'hug' },
        [1, 2, 3].map((i) =>
          card(`Rule skeleton/${i}`, { gap: 10, pt: 14, pb: 12 }, row('Skeleton head', { gap: 8, items: 'center' }, sk(72), spacer(), sk(150)), sk('fill'), row('Skeleton foot', { gap: 12, items: 'center' }, sk(320), spacer(), sk(280))),
        ),
      ),
    )
  return Frame(
    { name: 'Rules', flex: 'col', gap: 12, w: 'fill', h: 'hug' },
    row(
      'Rules header',
      { gap: 8, items: 'center' },
      T('规则', { size: 'lg', weight: 600 }),
      T(countText, { size: 'sm', color: 'muted-foreground', name: 'Rule count' }),
      spacer(),
      Inst('Switch', { Checked: showDisabled ? 'True' : 'False', State: state('Default'), Label: '显示已停用', name: 'Show disabled' }),
    ),
    newProposalsBlock(),
    Frame(
      { name: 'Rule list', flex: 'col', gap: 16, w: 'fill', h: 'hug' },
      shown.length
        ? shown.map((r, i) =>
            Frame({ name: `Rule item/${i + 1}`, flex: 'col', gap: 8, w: 'fill', h: 'hug' }, ruleCard(r, i), r[7]?.proposal && !hideRuleProposal() ? proposal(r) : null),
          )
        : rulesEmpty(),
    ),
  )
}

// ---------- 决策区（只读）----------
function decisionItem(d, i) {
  return Frame(
    { name: `Decision/${i + 1}`, flex: 'col', gap: 6, w: 'fill', h: 'hug', py: 12 },
    row(
      'Question',
      { gap: 12, items: 'start' },
      T(d[0], { size: 'base', weight: 600, w: 'fill', name: 'Question' }),
      meta(d[2], 'Updated'),
    ),
    d[1].startsWith('等待下次') || d[1].startsWith('跳过：')
      ? T(d[1], { size: 'sm', color: 'foreground-soft', w: 'fill', name: 'Decision note' })
      : row(
          'Conclusion',
          { gap: 8, items: 'start' },
          T('结论', { size: 'sm', color: 'muted-foreground', w: 32, name: 'Label' }),
          T(d[1], { size: 'sm', color: 'foreground-soft', w: 'fill', name: 'Conclusion' }),
        ),
    row(
      'Decision meta',
      { gap: 16, items: 'center' },
      d[3].map(([kind, name]) =>
        row(
          `Link/${kind}`,
          { gap: 4, items: 'center', w: 'hug', h: 24 },
          Icon(kind === '目标' ? 'flag-triangle-right' : 'file-text', 12, 'muted-foreground'),
          T(`${kind} ${name}`, { size: 'xs', color: 'muted-foreground', name: 'Link' }),
        ),
      ),
      d[4]
        ? row(
            'Dependency',
            { gap: 4, items: 'center', w: 'hug', h: 24 },
            Icon('git-fork', 12, 'muted-foreground'),
            T(`依赖 决策「${d[4]}」`, { size: 'xs', color: 'muted-foreground', name: 'Dependency' }),
          )
        : null,
    ),
  )
}

export function decisionGroup(key, title, tone, items) {
  return card(
    `Decision group/${key}`,
    { gap: 0, py: 12 },
    row(
      'Group header',
      { gap: 8, items: 'center', h: 32 },
      badge(tone, title),
      T(`${items.length} 项`, { size: 'sm', color: 'muted-foreground', name: 'Count' }),
      spacer(),
      key === 'pending' ? meta('下次规划对话继续', 'Group note') : null,
    ),
    divider(),
    items.flatMap((d, i) => [i ? divider() : null, decisionItem(d, i)]),
  )
}

function decisionsSection() {
  const groups = [
    ['pending', '待处理', 'Warning', DECISIONS.pending],
    ['confirmed', '已确认', 'Success', DECISIONS.confirmed],
    ['skipped', '跳过', 'Neutral', DECISIONS.skipped],
  ]
  const total = groups.reduce((n, [, , , items]) => n + items.length, 0)
  if (S.loading)
    return Frame(
      { name: 'Decisions', flex: 'col', gap: 12, w: 'fill', h: 'hug' },
      row('Decisions header', { gap: 8, items: 'center' }, T('决策', { size: 'lg', weight: 600 }), sk(64), spacer(), sk(48)),
      sk(560),
      [1, 2].map((i) =>
        card(`Decision skeleton/${i}`, { gap: 0, py: 12 }, row('Skeleton group head', { gap: 8, items: 'center', h: 32 }, sk(88), sk(40), spacer()), divider(), [1, 2].map((j) => Frame({ name: `Skeleton item/${j}`, flex: 'col', gap: 6, w: 'fill', h: 'hug', py: 12 }, sk(380), sk(520), sk(240)))),
      ),
    )
  return Frame(
    { name: 'Decisions', flex: 'col', gap: 12, w: 'fill', h: 'hug' },
    row(
      'Decisions header',
      { gap: 8, items: 'center' },
      T('决策', { size: 'lg', weight: 600 }),
      T(`共 ${total} 项`, { size: 'sm', color: 'muted-foreground', name: 'Decision count' }),
      spacer(),
      row('Read-only', { gap: 4, items: 'center', w: 'hug' }, Icon('lock', 14, 'muted-foreground'), T('只读', { size: 'xs', color: 'muted-foreground', name: 'Read only' })),
    ),
    T('由规划对话记录，页面不提供修改。已确认只表示规划结论已定，不是重大操作的真实确认；待处理决策不计入导航的待确认数量。', { size: 'sm', color: 'muted-foreground', w: 'fill', name: 'Decisions note' }),
    ...groups.map(([key, title, tone, items]) => decisionGroup(key, title, tone, items)),
  )
}

// ---------- 画板 ----------
// st：showDisabled、offline、connection、toast、overlay（后续状态变体用）；noProposal：没有待确认提议（ticket 19），
// 规则卡不再显示提议与「有待确认提议」徽标，顶栏用 RulesCount=Hidden 变体隐藏「规则与决策」数量徽标
export function rules({ width, height, name, st = {} }) {
  S = st
  const page = Frame(
    { name, flex: 'col', w: width, h: height ?? 'hug', bg: col('background'), overflow: height ? 'hidden' : undefined },
    Inst('Shell/TopBar', { Page: 'rules', Connection: st.connection ?? (isOff() ? 'Unavailable' : 'Connected'), GoalCount: 'Shown', ...(st.noProposal ? { RulesCount: 'Hidden' } : {}), w: 'fill' }),
    Frame(
      { name: 'Body', flex: 'col', gap: 20, w: 'fill', h: 'hug', px: 32, pt: 12, pb: 24 },
      pageHeader(),
      st.banner,
      Frame({ name: 'Content', flex: 'col', gap: 24, w: 'fill', h: 'hug' }, rulesSection(), decisionsSection()),
    ),
    st.panel ? Frame({ name: 'Popover layer|top=170', position: 'absolute', x: 0, y: 0, w: width, h: height }, st.panel) : null,
    st.toast ? Frame({ name: 'Toast layer', position: 'absolute', x: 0, y: 64, w: width, h: 40, flex: 'row', justify: 'center' }, st.toast) : null,
    st.overlay ? overlay(width, height, st.overlay) : null,
  )
  S = {}
  return page
}

export const RULES_ARTBOARDS = [
  { name: 'rules / 1440×900', width: 1440, x: 0, y: 0, jsx: () => rules({ width: 1440, height: 900, name: 'rules / 1440×900' }) },
  { name: 'rules / 1366×768', width: 1366, x: 1600, y: 0, jsx: () => rules({ width: 1366, height: 768, name: 'rules / 1366×768' }) },
  { name: 'rules / 1366 / 全高', width: 1366, x: 3126, y: 0, jsx: () => rules({ width: 1366, name: 'rules / 1366 / 全高' }) },
]
