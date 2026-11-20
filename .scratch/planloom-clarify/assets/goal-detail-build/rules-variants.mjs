// rules 状态变体与局部状态汇总板（rules 设计 ticket 37）。
// 默认页与规则见 rules.mjs；变体覆盖正文编辑、范围调整（含影响预览与校验错误）、停用、恢复（目标范围已清空）、
// 变更历史浮层、加载中与服务不可用；局部状态板覆盖规则卡状态、显示已停用开关与规则/决策空状态。
import { Frame, T, Inst, Icon, col, rad, hex } from './lib.mjs'
import { card, row, spacer, divider, btn, badge, alert, overlay, dialog } from './page.mjs'
import { rules, RULES, NEW_RULE, ruleCard, decisionGroup } from './rules.mjs'

const W = 1440
const H = 900
// 默认全高画板高 2438，变体行必须排在其下方，避免画板互相覆盖
const VY = 2600

const RULE = RULES[1] // 数据库专项在本周不安排新任务，只复习已完成内容。
const NEW_BODY = '数据库专项在本周只安排复习与原理补强，不安排新任务。'

const sm = (text, color = 'muted-foreground') => T(text, { size: 'xs', color, w: 'fill', name: 'Note' })
const err = (text) => T(text, { size: 'xs', color: 'destructive', w: 'fill', name: 'Error' })
const input = (Kind, Value, State = 'Default', p = {}) => Inst('Field/Input', { Kind, State, Value, w: 'fill', ...p })
const formField = (label, ...kids) =>
  Frame({ name: `Field/${label}`, flex: 'col', gap: 6, w: 'fill', h: 'hug' }, T(label, { size: 'sm', weight: 500, color: 'foreground-soft', name: 'Label' }), ...kids)
const fact = (Label, Text) => Inst('Dialog/Fact', { Label, Text, ShowLabel: Boolean(Label), w: 'fill' })
const pair = (a, b) => row('Pair', { gap: 12, items: 'start' }, a, b)
const toast = (Text) => Inst('Toast', { Tone: 'Success', Text })

// Dialog/Confirm 的内容先渲染在 SlotFill 中，构建末尾移入实例插槽（与 variants.mjs、schedule-variants.mjs 相同）
const confirmDialog = ({ title, desc, note, size = 'Default', body, actions }) =>
  Frame(
    { name: `Dialog/${title}`, flex: 'col', w: 'hug', h: 'hug' },
    Inst('Dialog/Confirm', { Size: size, Title: title, Description: desc ?? '', ShowDescription: Boolean(desc), FooterNote: note ?? '', ShowFooterNote: Boolean(note) }),
    Frame(
      { name: 'SlotFill', flex: 'col', w: 'hug', h: 'hug', visible: false },
      Frame({ name: 'Fill/Body', flex: 'col', gap: 16, w: size === 'Compact' ? 392 : 472, h: 'hug' }, body),
      Frame({ name: 'Fill/Actions', flex: 'row', items: 'center', gap: 8, w: 'hug', h: 'hug' }, actions),
    ),
  )

// Popover/Panel 的内容同样先渲染在 SlotFill 中
const sidePanel = ({ title, body }) =>
  Frame(
    { name: `Popover/${title}`, flex: 'col', w: 'hug', h: 'hug' },
    Inst('Popover/Panel', { Kind: 'View', State: 'Default', Title: title, FooterNote: '', w: 440 }),
    Frame(
      { name: 'SlotFill', flex: 'col', w: 'hug', h: 'hug', visible: false },
      Frame({ name: 'Fill/Body', flex: 'col', gap: 16, w: 400, h: 'hug' }, body),
    ),
  )

// ---------- 编辑正文 ----------
const currentBody = () =>
  Frame(
    { name: 'Current body', flex: 'col', gap: 4, w: 'fill', h: 'hug', p: 10, bg: col('muted'), rounded: rad('md') },
    T('当前正文', { size: 'xs', color: 'muted-foreground', name: 'Label' }),
    T(RULE[0], { size: 'base', color: 'foreground', w: 'fill', name: 'Current text' }),
  )

const editBody = (state = 'Default') => {
  const error = state === 'Error'
  const failed = state === 'Failed'
  return dialog(
    '编辑规则正文',
    [
      T('规则正文会作为规划要求被读取；修改可能改变业务含义，保存后产生新版本，下一次规划读取新版本。', { size: 'sm', color: 'muted-foreground', w: 'fill', name: 'Dialog note' }),
      currentBody(),
      formField(
        '新正文',
        input('Textarea', error ? '' : NEW_BODY, error ? 'Error' : 'Focus'),
        error ? err('规则正文不能为空') : sm('保存后立即生效；取消会放弃未保存的修改。'),
      ),
      failed ? alert('Danger', '保存失败：无法连接本地服务。输入的内容已保留，可以重试；重试不会重复保存。') : null,
    ],
    [T('有未保存的修改', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Footer note' }), btn('Secondary', '取消'), btn('Primary', failed ? '重试' : '保存新版本')],
    640,
  )
}

// ---------- 调整适用范围 ----------
const GOALS = [
  ['Java 后端', '进行中'],
  ['数据库专项', '已暂停'],
  ['DevOps', '进行中'],
]
const checkbox = (on) =>
  Frame(
    { name: 'Checkbox', flex: 'row', items: 'center', justify: 'center', w: 24, h: 24 },
    Frame({ name: 'Box', flex: 'row', items: 'center', justify: 'center', w: 16, h: 16, rounded: rad('xs'), bg: on ? col('primary') : col('card'), stroke: on ? undefined : col('border-strong') }, on ? Icon('check', 12, 'primary-foreground') : null),
  )
const goalPicker = (selected, invalid = false) =>
  Frame(
    { name: 'Goal picker', flex: 'col', gap: 0, w: 'fill', h: 'hug', p: 4, bg: col('card'), stroke: invalid ? col('destructive') : col('border-strong'), rounded: rad('md') },
    GOALS.map(([name, status]) =>
      row(
        `Option/${name}`,
        { gap: 8, items: 'center', h: 32, px: 8, rounded: rad('sm'), bg: selected.includes(name) ? col('accent') : undefined },
        checkbox(selected.includes(name)),
        T(name, { size: 'base', w: 'fill', name: 'Goal' }),
        T(status, { size: 'xs', color: 'muted-foreground', name: 'Status' }),
      ),
    ),
  )

const impactPreview = () =>
  Frame(
    { name: 'Impact preview', flex: 'col', gap: 6, w: 'fill', h: 'hug', p: 12, bg: col('muted'), rounded: rad('md') },
    T('影响预览', { size: 'sm', weight: 600 }),
    row('Before', { gap: 8, items: 'start' }, T('变更前', { size: 'xs', color: 'muted-foreground', w: 48, name: 'Label' }), T('目标 数据库专项 · 11月16日 至 11月22日', { size: 'sm', color: 'foreground-soft', w: 'fill', name: 'Before' })),
    row('After', { gap: 8, items: 'start' }, T('变更后', { size: 'xs', color: 'muted-foreground', w: 48, name: 'Label' }), T('目标 数据库专项、Java 后端 · 11月16日 至 11月22日', { size: 'sm', color: 'foreground-soft', w: 'fill', name: 'After' })),
    T('新增受影响：Java 后端；没有移除的目标或日期。已有正式计划、执行记录与决策不变。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Impact' }),
  )

const scopeDialog = (state = 'Default') => {
  const invalid = state === 'Error'
  return dialog(
    '调整适用范围',
    [
      T('适用范围由目标集合与业务日期区间组成；两者都为空时为全局规则。调整范围属于重大操作，确认后立即生效。', { size: 'sm', color: 'muted-foreground', w: 'fill', name: 'Dialog note' }),
      formField('目标集合', goalPicker(['数据库专项', 'Java 后端']), sm('不选择任何目标且不填写日期区间时，规则为全局规则。')),
      pair(
        formField('开始日期', input('Date', invalid ? '2026-11-22' : '2026-11-16', invalid ? 'Error' : 'Default')),
        formField('结束日期', input('Date', invalid ? '2026-11-16' : '2026-11-22', invalid ? 'Error' : 'Default'), invalid ? err('结束日期不能早于开始日期') : null),
      ),
      sm('留空表示不限日期；两个都填写时包含首尾两天。'),
      invalid ? alert('Danger', '日期区间无效：结束日期早于开始日期，无法预览影响。') : impactPreview(),
    ],
    [T(invalid ? '有未保存的修改' : '确认后立即生效，并记入变更历史', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Footer note' }), btn('Secondary', '取消'), btn('Primary', '确认调整')],
    640,
  )
}

// ---------- 停用 / 恢复 ----------
const disableDialog = () =>
  confirmDialog({
    title: '停用规则',
    desc: '停用后，规划对话不再读取这条规则；规则与变更历史保留，可随时恢复。',
    note: '停用后立即生效，可随时恢复',
    body: [
      fact('规则', RULE[0]),
      fact('适用范围', '目标 数据库专项 · 11月16日 至 11月22日'),
      alert('Info', '停用不删除规则，也不改写已有正式计划与执行记录；历史规划仍按当时的规则解释。'),
    ],
    actions: [btn('Secondary', '取消'), btn('DangerSolid', '停用规则')],
  })

const restoreNormalDialog = () =>
  confirmDialog({
    title: '恢复规则',
    desc: '恢复后，规划对话重新读取这条规则；规则内容与适用范围不变。',
    note: '恢复后立即生效',
    body: [
      fact('规则', RULES[7][0]),
      fact('适用范围', '目标 数据库专项 · 所有日期'),
      alert('Info', '恢复不删除或改写变更历史；历史规划仍按当时的版本解释。'),
    ],
    actions: [btn('Secondary', '取消'), btn('Primary', '恢复规则')],
  })

// 目标范围被永久删除清空后自动停用的规则：恢复前必须指定至少一个目标，不能变成全局规则（06 Q26.2、Q26.4）
const restoreDialog = () =>
  confirmDialog({
    title: '恢复规则',
    desc: '该规则因最后一个目标被永久删除而自动停用，目标范围已清空；恢复前必须指定至少一个目标。',
    note: '恢复后立即生效',
    body: [
      fact('规则', RULES[8][0]),
      fact('停用原因', '最后一个目标被永久删除（2026年11月1日）'),
      formField('恢复后生效的目标', goalPicker([]), err('请至少选择一个目标')),
      alert('Info', '恢复不会使规则变成全局规则；未选择目标时不能恢复。'),
    ],
    actions: [btn('Secondary', '取消'), btn('Primary', '恢复规则', 'Disabled')],
  })

// ---------- 变更历史 ----------
// ticket 54 G20：「当前」按条目的 contentVersion（CURRENT）标记，不按排序位置；AI 提议按原提议时间列出并显示当前状态
// （HistoryProposalVO.status），拒绝不另生成条目，确认后另有执行条目（ticket 51 Q12.4、Q18）。
// G21：已永久删除的引用对象只显示「已删除的目标」，不显示原名称（PreviewRefVO name 为 null、deleted 为 true）。
const PROPOSAL_STATUS = { PENDING: ['Warning', '待确认'], APPLIED: ['Neutral', '已执行'], REJECTED: ['Neutral', '已拒绝'], INVALIDATED: ['Danger', '已失效'] }
const versionRow = (date, channel, change, details, { current = false, proposal } = {}) =>
  Frame(
    { name: `Version/${date}`, flex: 'col', gap: 4, w: 'fill', p: 10, rounded: rad('md'), ...(current ? { bg: col('accent'), stroke: col('primary') } : {}) },
    row(
      'Head',
      { gap: 8, items: 'center' },
      T(date, { size: 'sm', weight: 600 }),
      current ? badge('Success', '当前') : null,
      proposal ? badge(...PROPOSAL_STATUS[proposal]) : null,
      spacer(),
      T(channel, { size: 'xs', color: 'muted-foreground' }),
    ),
    T(change, { size: 'sm', color: 'foreground-soft', w: 'fill', name: 'Change' }),
    [details].flat().map((d) => T(d, { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Before after' })),
  )

const HISTORY_NOTE = '「当前」标记现在生效的正文与适用范围；AI 提议按提议时间列出，并显示处理结果。历史规划按当时的版本解释。'
const historyPanel = () =>
  sidePanel({
    title: '变更历史',
    body: [
      sm(HISTORY_NOTE),
      versionRow('11月15日 22:10', 'AI 经 MCP · Codex', '提议调整适用范围', ['目标 数据库专项 · 11月16日 至 11月22日 → 目标 数据库专项 · 所有日期', '11月16日 08:05 已拒绝'], { proposal: 'REJECTED' }),
      versionRow('11月14日 20:05', 'Web', '调整适用范围', '目标 数据库专项 · 11月9日 至 11月15日 → 11月16日 至 11月22日', { current: true }),
      versionRow('11月10日 09:12', 'Web', '修改正文', '本月先集中复习 → 本周不安排新任务，只复习已完成内容'),
      versionRow('11月9日 08:30', 'AI 经 MCP · Codex', '创建规则', '目标 数据库专项 · 11月9日 至 11月15日'),
      divider(),
      sm('历史版本只读，不支持回滚；需要旧内容时请重新编辑正文或调整适用范围。'),
    ],
  })

// 目标永久删除使规则范围清空：条目沿用 DELETE_GOAL 与实际发起渠道，规则本身未被删除（deletion 为 null），范围变化使其成为当前版本
const deletedGoalHistoryPanel = () =>
  sidePanel({
    title: '变更历史',
    body: [
      sm(HISTORY_NOTE),
      versionRow('11月1日 16:45', 'Web', '永久删除目标', ['适用范围：目标 已删除的目标 → 目标范围已清空', '状态：生效中 → 已停用'], { current: true }),
      versionRow('10月5日 19:40', 'Web', '创建规则（来自 AI 提议）', '长期规则 · 目标 已删除的目标'),
      versionRow('10月5日 19:12', 'AI 经 MCP · Codex', '提议新建规则', '长期规则 · 目标 已删除的目标', { proposal: 'APPLIED' }),
      divider(),
      sm('已永久删除的目标只显示为「已删除的目标」，不显示原名称，也不能经变更历史恢复。'),
    ],
  })

// ---------- 变体 ----------
const VARIANT_LIST = [
  ['规则更多操作', { moreActions: true }],
  ['编辑正文', { overlay: { kind: 'dialog', content: editBody() } }],
  ['编辑正文 校验错误', { overlay: { kind: 'dialog', content: editBody('Error') } }],
  ['编辑正文 保存失败', { overlay: { kind: 'dialog', content: editBody('Failed') } }],
  ['调整适用范围', { overlay: { kind: 'dialog', content: scopeDialog() } }],
  ['调整适用范围 校验错误', { overlay: { kind: 'dialog', content: scopeDialog('Error') } }],
  ['停用规则', { overlay: { kind: 'dialog', content: disableDialog() } }],
  ['恢复规则', { showDisabled: true, overlay: { kind: 'dialog', content: restoreNormalDialog() } }],
  ['恢复规则 目标范围已清空', { showDisabled: true, overlay: { kind: 'dialog', content: restoreDialog() } }],
  ['变更历史', { panel: historyPanel() }],
  ['加载中', { loading: true }],
  ['服务不可用', { offline: true, banner: alert('Danger', '无法连接本地服务。以下规则与决策可能已过期，编辑、调整范围、停用与恢复已暂停；连接恢复后会重新读取。') }],
  // ticket 19 收口：没有待确认提议时规则卡不显示提议区与「有待确认提议」徽标，顶栏「规则与决策」数量徽标隐藏（RulesCount=Hidden）
  ['无待确认提议', { noProposal: true }],
  // ticket 54：G14 新规则提议审核区（另隐藏规则下的提议，使顶栏数量 1 与页面一致）；G13 确认结果按 status 显示；
  // G36 还没有任何规则时新规则提议仍计入顶栏徽标；G21 目标永久删除后的规则变更历史
  ['新规则提议', { noRuleProposal: true, newProposals: ['pending'] }],
  ['新规则提议 确认成功', { noProposal: true, extraRules: [NEW_RULE], toast: toast('已创建规则：Java 后端每周至少安排 1 次模拟面试。') }],
  ['新规则提议 确认后已失效', { noProposal: true, newProposals: ['invalid'] }],
  ['新规则提议 尚无规则', { noRules: true, newProposals: ['pending'] }],
  ['变更历史 目标已永久删除', { showDisabled: true, panel: deletedGoalHistoryPanel() }],
]

// ---------- 局部状态汇总板 ----------
const tile = (title, ...kids) => Frame({ name: `State/${title}`, flex: 'col', gap: 10, w: 'fill', h: 'hug' }, T(title, { size: 'sm', weight: 600, color: 'muted-foreground' }), ...kids)
const rulesHeader = (on) =>
  row(
    'Rules header',
    { gap: 8, items: 'center' },
    T('规则', { size: 'lg', weight: 600 }),
    T('6 条生效中 · 1 条已过期 · 2 条已停用', { size: 'sm', color: 'muted-foreground', name: 'Rule count' }),
    spacer(),
    Inst('Switch', { Checked: on ? 'True' : 'False', State: 'Default', Label: '显示已停用' }),
  )
const emptyCard = (name, icon, title, text) =>
  card(name, { gap: 6, items: 'center', justify: 'center', h: 180 }, Icon(icon, 24, 'muted-foreground'), T(title, { size: 'lg', weight: 600, name: 'Empty title' }), T(text, { size: 'sm', color: 'muted-foreground', name: 'Empty text' }))

function localSheet() {
  const tiles = [
    tile(
      '规则卡：生效中 / 已过期 / 已停用（用户停用）/ 已停用（目标范围清空）',
      ruleCard(RULES[1], 1),
      ruleCard(RULES[6], 2),
      ruleCard(RULES[7], 3),
      ruleCard(RULES[8], 4),
    ),
    tile(
      '规则正文 · 同字段冲突二选一（02 Q3）',
      Frame(
        { name: 'Conflict', flex: 'col', gap: 10, w: 'fill', h: 'hug' },
        row('Conflict head', { gap: 8, items: 'center' }, T('其他渠道已修改正文', { size: 'sm', weight: 600 }), badge('Warning', '待解决'), spacer(), T('更新于 11月14日 20:05 · AI 经 MCP', { size: 'xs', color: 'muted-foreground' })),
        T('两处修改基于不同版本，保存前请选择保留哪一个；选择后记为新的规则版本。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Conflict note' }),
        Inst('Choice', { Checked: 'False', Label: '保留其他修改', Meta: '数据库专项本周只安排复习，不安排新任务。', w: 'fill' }),
        Inst('Choice', { Checked: 'True', Label: '使用本页修改', Meta: '数据库专项在本周只安排复习与原理补强，不安排新任务。', w: 'fill' }),
      ),
    ),
    tile('规则区标题：显示已停用 关 / 开', rulesHeader(false), rulesHeader(true)),
    tile(
      '空状态：规则区 / 决策区',
      row('Empty cards', { gap: 16, items: 'start' }, emptyCard('Rule empty', 'git-fork', '还没有规则', '规则由 Goal Planning 与 Plan Tomorrow 在对话中提出；创建后会出现在这里。Web 不提供新建入口。'), emptyCard('Decision empty', 'list', '还没有决策', '决策由规划对话记录；处理规划问题后会出现。')),
    ),
  ]
  return Frame({ name: 'rules / 局部状态', flex: 'col', gap: 40, w: 1440, h: 'hug', p: 40, bg: col('background') }, tiles)
}

export const RULES_VARIANTS = [
  ...VARIANT_LIST.map(([name, st], i) => {
    const full = `rules / 变体 / ${name}`
    return { name: full, width: W, x: (i % 4) * (W + 160), y: VY + Math.floor(i / 4) * (H + 200), jsx: () => rules({ width: W, height: H, name: full, st }) }
  }),
  { name: 'rules / 局部状态', width: 1440, x: 0, y: VY + Math.ceil(VARIANT_LIST.length / 4) * (H + 200), jsx: localSheet },
]
