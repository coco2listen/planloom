// schedule 状态变体与局部状态汇总板（schedule 设计 ticket 36）。
// 默认页与规则见 schedule.mjs；变体覆盖显式保存（未保存/生效预览/失败）、未配置、加载、断连、例外编辑、
// 新建/删除例外、新建/停用/恢复启用标签、复制星期、配置历史、同字段冲突、周模板缺口与部分保存结果。
import { Frame, T, Inst, Icon, col, rad, hex } from './lib.mjs'
import { card, row, spacer, divider, btn, badge, alert, overlay, dialog } from './page.mjs'
import { schedule, SLOTS, TAGS } from './schedule.mjs'

const W = 1440
const H = 900
const VY = 2200

// 示例修改：把星期一 17:00–19:30 的学习改为实践（时段不变，用于未保存/预览/失败）
const CHANGED = SLOTS.map((s) => (s[0] === 17 ? [17, 19.5, '实践', '算法练习'] : s))
// 11月18日 作息例外：19:30–20:30 用餐改为自由（其余同星期一周模板）
const EXCEPTION_SLOTS = SLOTS.map((s) => (s[0] === 19.5 ? [19.5, 20.5, '自由', '休息'] : s))
// 周模板缺口：去掉 12:00–13:00 的用餐时段；保存前必须补齐
const GAP = SLOTS.filter((s) => s[0] !== 12)
const COLORS = TAGS.filter((t) => !t[4]).map(([name, key]) => [name, key])

const small = (text, color = 'muted-foreground') => T(text, { size: 'xs', color, w: 'fill', name: 'Note' })
const input = (Kind, Value, State = 'Default', p = {}) => Inst('Field/Input', { Kind, State, Value, w: 'fill', ...p })
const formField = (label, ...kids) =>
  Frame({ name: `Field/${label}`, flex: 'col', gap: 6, w: 'fill', h: 'hug' }, T(label, { size: 'sm', weight: 500, color: 'foreground-soft', name: 'Label' }), ...kids)
const choice = (Checked, Label, Meta) => Inst('Choice', { Checked, Label, Meta, w: 'fill' })
const fact = (Label, Text) => Inst('Dialog/Fact', { Label, Text, ShowLabel: Boolean(Label), w: 'fill' })

// Dialog/Confirm 的内容先渲染在 SlotFill 中，构建末尾移入实例插槽（与 variants.mjs 相同）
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

// ---------- 保存生效预览 ----------
const savePreview = () =>
  dialog(
    '保存作息修改',
    [
      row(
        'Effective field',
        { gap: 12, items: 'center' },
        T('生效日期', { size: 'sm', weight: 500, color: 'foreground-soft', name: 'Label' }),
        input('Date', '2026-11-17', 'Default', { w: 180 }),
        spacer(),
        T('下一个业务日', { size: 'xs', color: 'muted-foreground', name: 'Hint' }),
      ),
      small('可选择更晚的日期。今天的临时变化请用作息例外。'),
      divider(),
      T('本次修改', { size: 'sm', weight: 600 }),
      fact('周模板 · 星期一', '17:00–19:30 学习 → 实践'),
      fact('星期一时段首次生效', '2026-11-23'),
      fact('可分配预算变化', '学习 −2 小时 30 分 · 实践 +2 小时 30 分；总可分配时长不变'),
      alert('Info', '已有草稿、正式计划与执行记录不会改写；生效后重新判定排程冲突。'),
    ],
    [T('保存后从 2026-11-17 起生效', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Footer note' }), btn('Secondary', '取消'), btn('Primary', '保存修改')],
    560,
  )

// ---------- 新建 / 删除例外 ----------
const newExceptionDialog = () =>
  dialog(
    '新建作息例外',
    [
      T('选择一个业务日期；新建时会复制该日有效作息，再在此基础上修改。只能选择今天及未来日期。', { size: 'sm', color: 'muted-foreground', w: 'fill', name: 'Dialog note' }),
      formField('业务日期', input('Date', '2026-11-18')),
      alert('Info', '新建的例外只影响该业务日期，不修改周模板；保存后立即生效。'),
      small('该日期已有例外时，会打开原例外的编辑。'),
    ],
    [T('新建后进入整日时段编辑', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Footer note' }), btn('Secondary', '取消'), btn('Primary', '继续')],
    520,
  )

const deleteExceptionDialog = () =>
  confirmDialog({
    title: '删除 11月18日 作息例外？',
    desc: '该业务日恢复使用周模板。',
    note: '删除后不能撤销；已有草稿、正式计划与执行记录不受影响。',
    size: 'Compact',
    body: [fact('业务日期', '11月18日 星期三'), T('删除后会重新判定受影响计划的排程冲突。', { size: 'sm', color: 'foreground-soft', w: 'fill' })],
    actions: [btn('Secondary', '取消', 'Focus'), btn('DangerSolid', '删除例外')],
  })

// ---------- 新建 / 停用标签 ----------
const colorSwatches = (selected) =>
  row(
    'Colors',
    { gap: 8, wrap: true, w: 'fill' },
    COLORS.map(([name, key]) =>
      Frame(
        { name: `Color/${key}`, flex: 'row', items: 'center', justify: 'center', w: 24, h: 24, rounded: rad('full'), bg: col(`label-${key}-accent`), stroke: selected === key ? col('primary') : col('border'), strokes: selected === key ? [{ color: hex('ring'), weight: 2, align: 'outside' }] : undefined },
        selected === key ? Icon('check', 12, 'primary-foreground') : null,
      ),
    ),
  )

const newLabelDialog = () =>
  dialog(
    '新建活动标签',
    [
      T('活动标签用于作息时段与计划项；创建后类别不可更改。', { size: 'sm', color: 'muted-foreground', w: 'fill', name: 'Dialog note' }),
      formField('名称', input('Input', '通勤')),
      formField('类别', Frame({ name: 'Choices', flex: 'col', gap: 8, w: 'fill', h: 'hug' }, choice('False', '任务类', '可分配给具体任务；始终纳入计划与记录'), choice('True', '生活类', '始终不可分配；可选择是否纳入计划与记录'))),
      formField('颜色', colorSwatches('planning'), small('自定义标签复用默认十类配色；创建时默认选当前使用最少的颜色，之后可随时更换；同色可复用，色带同时显示标签名。')),
      row('Include row', { gap: 12, items: 'center' }, T('纳入计划与记录', { size: 'sm', weight: 500 }), spacer(), Inst('Switch', { Checked: 'False', Label: '开启' })),
      small('开启后 Plan Tomorrow 可依有效作息生成不关联任务的生活计划项；不强制记录，未开始不视为未完成。'),
    ],
    [T('有未保存的修改', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Footer note' }), btn('Secondary', '取消'), btn('Primary', '新建')],
    560,
  )

const stopLabelDialog = () =>
  dialog(
    '调整后才能停用「学习」',
    [
      T('学习被当前有效的周模板引用；停用前需要先调整配置。', { size: 'sm', color: 'foreground-soft', w: 'fill' }),
      alert('Warning', '停用前请先调整当前有效的周模板与未来的作息例外；仍有引用时不能停用。已产生的历史记录不受影响。'),
      fact('标签', '学习 · 任务类'),
      fact('当前引用', '周模板 21 个时段（七天 × 3）'),
      small('调整为不再引用后，可以从活动标签的更多菜单中停用；停用不会清除历史引用。'),
    ],
    [T('调整后可以再停用', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Footer note' }), btn('Secondary', '取消'), btn('Primary', '去调整周模板')],
    520,
  )

// 恢复启用已停用的活动标签（ticket 54 G15，enableActivityTag）：恢复原 ID、名称、类别与颜色；有启用中的同名标签时返回冲突，
// 不自动合并、改名或停用其他标签（ticket 50 Q7）
const enableLabelDialog = (conflict = false) =>
  confirmDialog({
    title: '恢复启用「自由」？',
    desc: '恢复后重新出现在作息时段与计划项的活动标签选择中。',
    size: 'Compact',
    body: [
      fact('标签', '自由 · 生活类 · 内置'),
      fact('停用于', '11月3日 21:10'),
      T('名称与类别保持不变；历史计划、执行记录与统计归属不受影响。', { size: 'sm', color: 'foreground-soft', w: 'fill' }),
      conflict ? alert('Danger', '不能恢复启用：已有启用中的同名标签「自由」。恢复启用不会合并、改名或停用其他标签；请先修改同名标签的名称后再试。') : null,
    ],
    actions: conflict ? [btn('Primary', '知道了')] : [btn('Secondary', '取消'), btn('Primary', '恢复启用')],
  })

// ---------- 复制到其他星期 ----------
const copyWeekdaysPopover = () => {
  const option = (label, checked, state = 'Default') => Inst('Menu/Option', { Kind: 'Multi', Checked: checked ? 'True' : 'False', State: state, Label: label, w: 'fill' })
  return Frame(
    { name: 'Popover/复制到其他星期', position: 'absolute', x: 624, y: 252, w: 320, h: 'hug', p: 4, bg: col('card'), stroke: col('border'), rounded: rad('md') },
    Frame({ name: 'Head', flex: 'col', gap: 2, w: 'fill', p: 8, pb: 6 }, T('复制星期一模板到', { size: 'sm', weight: 600 }), small('覆盖所选星期当前的周模板；已保存的作息例外不受影响。')),
    divider(),
    ['星期二', '星期三', '星期四', '星期五', '星期六', '星期日'].map((d, i) => option(d, i < 4, i === 2 ? 'Hover' : 'Default')),
    Frame({ name: 'Footer', flex: 'row', gap: 8, justify: 'end', w: 'fill', pt: 6, px: 4, pb: 4 }, btn('Secondary', '取消'), btn('Primary', '复制')),
  )
}

// ---------- 配置历史 ----------
const versionRow = (date, summary, extra, current = false) =>
  Frame(
    { name: `Version/${date}`, flex: 'col', gap: 4, w: 'fill', p: 10, rounded: rad('md'), ...(current ? { bg: col('accent'), stroke: col('primary') } : {}) },
    row('Head', { gap: 8, items: 'center' }, T(`自 ${date} 起`, { size: 'sm', weight: 600 }), current ? badge('Success', '当前') : null, spacer(), T('查看', { size: 'xs', color: 'primary' })),
    T(summary, { size: 'xs', color: 'foreground-soft', w: 'fill', name: 'Version summary' }),
    T(extra, { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Version detail' }),
  )

const configHistoryPanel = () =>
  sidePanel({
    title: '配置历史',
    body: [
      small('作息配置的生效版本；历史业务日按当时的有效作息解释。'),
      versionRow('2026-11-02', '周模板：七天相同，11 个时段', '生效中的作息例外 1 条', true),
      versionRow('2026-10-19', '周模板：七天相同，10 个时段', '无生效中的例外'),
      versionRow('2026-10-05', '周模板：工作日 9 个时段，周末 7 个时段', '无生效中的例外'),
      divider(),
      small('作息例外按业务日期独立保存；已过期的例外保留在配置历史中。'),
    ],
  })

// ---------- 局部状态汇总板 ----------
const tile = (title, w, ...kids) => Frame({ name: `State/${title}`, flex: 'col', gap: 10, w, h: 'hug' }, T(title, { size: 'sm', weight: 600, color: 'muted-foreground' }), ...kids)
const caption = (text) => T(text, { size: 'xs', color: 'muted-foreground', name: 'Caption' })
const timeFieldState = (text, state = 'Default', p = {}) => {
  const dis = state === 'Disabled'
  const focus = state === 'Focus'
  const error = state === 'Error'
  return Frame(
    { name: `Time state/${state}`, flex: 'row', items: 'center', gap: 8, w: 200, h: 32, px: 10, rounded: rad('md'), bg: dis ? col('disabled') : col('card'), stroke: dis ? undefined : error ? col('destructive') : focus ? col('primary') : col('border-strong'), strokes: focus ? [{ color: hex('ring'), weight: 2, align: 'outside' }] : undefined, ...p },
    Icon('clock', 16, dis ? 'subtle-foreground' : error ? 'destructive' : 'muted-foreground'),
    T(text, { size: 'sm', color: dis ? 'muted-foreground' : 'foreground', w: 'fill', name: 'Value' }),
  )
}
const tagFieldState = (state = 'Default') => {
  const dis = state === 'Disabled'
  const focus = state === 'Focus'
  return Frame(
    { name: `Tag state/${state}`, flex: 'row', items: 'center', gap: 8, w: 220, h: 32, px: 10, rounded: rad('md'), bg: dis ? col('disabled') : state === 'Hover' ? col('secondary') : col('card'), stroke: dis ? undefined : focus ? col('primary') : col('border-strong'), strokes: focus ? [{ color: hex('ring'), weight: 2, align: 'outside' }] : undefined },
    Frame({ name: 'Dot', w: 8, h: 8, rounded: rad('full'), bg: col('label-study-accent') }),
    T('学习', { size: 'sm', color: dis ? 'muted-foreground' : 'foreground', w: 'fill', name: 'Value' }),
    Icon('chevron-down', 14, dis ? 'subtle-foreground' : 'muted-foreground'),
  )
}
const tabState = (label, state) => {
  const sel = state === 'Selected'
  const focus = state === 'Focus'
  return Frame(
    { name: `Tab state/${state}`, flex: 'row', items: 'center', justify: 'center', w: 108, h: 32, rounded: rad('md'), bg: sel ? col('accent') : state === 'Hover' ? col('secondary') : col('card'), stroke: sel ? col('primary') : col('border-strong'), strokes: focus ? [{ color: hex('ring'), weight: 2, align: 'outside' }] : undefined },
    T(label, { size: 'sm', weight: sel ? 500 : 400, color: sel ? 'accent-foreground' : 'foreground-soft', name: 'Label' }),
  )
}
const exceptionRowState = (state) =>
  Frame(
    { name: `Exception row/${state}`, flex: 'row', items: 'center', gap: 16, w: 'fill', h: 48, px: 4, ...(state === 'Hover' ? { bg: col('secondary'), rounded: rad('sm') } : {}) },
    Frame({ name: 'Date', flex: 'col', gap: 0, w: 150, h: 'hug' }, T('11月18日', { size: 'base', weight: 500, color: state === 'Expired' ? 'muted-foreground' : 'foreground' }), T('星期三 · 明天', { size: 'xs', color: 'muted-foreground' })),
    Frame({ name: 'Summary', flex: 'col', gap: 0, w: 'fill', h: 'hug' }, T('19:30–20:30 用餐改为自由', { size: 'sm', color: state === 'Expired' ? 'muted-foreground' : 'foreground-soft' }), T('覆盖 1 个时段，其余同周模板', { size: 'xs', color: 'muted-foreground' })),
    state === 'Expired' ? T('只读', { size: 'xs', color: 'muted-foreground' }) : Inst('IconButton', { Icon: 'More', Variant: 'Plain', State: 'Default' }),
  )

const labelRowState = (name, key, kind, include, custom, disabled) =>
  Frame(
    { name: `Label row/${name}`, flex: 'row', items: 'center', gap: 16, w: 'fill', h: 36, px: 4 },
    Frame(
      { name: 'Tag name', flex: 'row', items: 'center', gap: 8, w: 'fill', h: 30 },
      Frame({ name: 'Dot', w: 8, h: 8, rounded: rad('full'), bg: col(`label-${key}-accent`) }),
      T(name, { size: 'sm', weight: 500, color: disabled ? 'muted-foreground' : 'foreground' }),
      custom ? badge('Neutral', '自定义') : null,
      disabled ? badge('Neutral', '已停用') : null,
      disabled ? btn('Link', '恢复启用') : null,
    ),
    Frame({ name: 'Category', flex: 'row', items: 'center', w: 72, h: 'hug' }, T(kind, { size: 'sm', color: disabled ? 'muted-foreground' : 'foreground-soft' })),
    Frame({ name: 'Include', flex: 'row', items: 'center', w: 140, h: 'hug' }, kind === '任务类' ? T('始终纳入', { size: 'xs', color: 'muted-foreground' }) : Inst('Switch', { Checked: include ? 'True' : 'False', State: disabled ? 'Disabled' : 'Default', Label: '纳入计划' })),
    Frame({ name: 'Color', flex: 'row', items: 'center', w: 56, h: 'hug' }, Frame({ name: 'Swatch', w: 20, h: 20, rounded: rad('full'), bg: col(`label-${key}-accent`), stroke: col('border-strong') })),
    Frame({ name: 'Actions', flex: 'row', items: 'center', justify: 'end', w: 28, h: 'hug' }, Inst('IconButton', { Icon: 'More', Variant: 'Plain', State: disabled ? 'Disabled' : 'Default' })),
  )

const saveBar = (kind) => {
  const failed = kind === 'Failed'
  const invalid = kind === 'Invalid'
  const bg = failed ? col('destructive-soft') : invalid ? col('warning-soft') : col('accent')
  const stroke = failed ? col('destructive') : invalid ? col('warning-dot') : col('primary')
  const color = failed ? 'destructive-hover' : invalid ? 'warning' : 'accent-foreground'
  const text = failed ? '保存失败：修改尚未生效，可以重试。' : invalid ? '12:00–13:00 未覆盖，补齐后才能保存。' : '有未保存的修改'
  return Frame(
    { name: `Save bar/${kind}`, flex: 'row', items: 'center', gap: 10, w: 'fill', h: 48, px: 12, bg, stroke, rounded: rad('md') },
    Icon(failed ? 'circle-x' : invalid ? 'triangle-alert' : 'circle-alert', 16, color),
    T(text, { size: 'sm', weight: 500, color, w: 'fill' }),
    failed ? btn('Secondary', '重试') : invalid ? btn('Primary', '保存修改', 'Disabled') : btn('Primary', '保存修改'),
  )
}

function localSheet() {
  return Frame(
    { name: 'schedule / 局部状态', flex: 'row', wrap: true, items: 'start', gap: 40, rowGap: 40, w: W * 2 + 160, h: 'hug', p: 40, bg: col('background') },
    tile('时段字段：默认、键盘焦点、禁用、缺口错误', 460, timeFieldState('17:00 – 19:30'), timeFieldState('17:00 – 19:30', 'Focus'), timeFieldState('17:00 – 19:30', 'Disabled'), timeFieldState('12:00 – 14:00', 'Error'), caption('焦点为 ring 外轮廓；错误态用于未覆盖或重叠的时段；禁用用于断连。')),
    tile('活动标签字段：默认、悬停、键盘焦点、禁用', 460, tagFieldState('Default'), tagFieldState('Hover'), tagFieldState('Focus'), tagFieldState('Disabled'), caption('标签色点表类别；下拉打开标签选择。')),
    tile('固定占用：任务关、任务开、生活类不可分配、禁用', 460, row('Switch off', { gap: 12, items: 'center' }, Inst('Switch', { Checked: 'False', Label: '固定' })), row('Switch on', { gap: 12, items: 'center' }, Inst('Switch', { Checked: 'True', Label: '固定' })), row('Life', { gap: 12, items: 'center' }, T('不可分配', { size: 'xs', color: 'muted-foreground' })), row('Disabled', { gap: 12, items: 'center' }, Inst('Switch', { Checked: 'False', State: 'Disabled', Label: '固定' })), caption('生活类时段始终不可分配；固定占用的任务时段也不计入可分配预算。')),
    tile('星期标签：默认、悬停、选中、键盘焦点', 700, row('Tabs', { gap: 8, w: 'hug' }, tabState('星期二', 'Default'), tabState('星期二', 'Hover'), tabState('星期一', 'Selected'), tabState('星期二', 'Focus')), caption('七日标签等宽；选中为 accent 底、主色描边；键盘焦点用 ring 外轮廓。')),
    tile('覆盖状态：完整、缺口', 700, row('Complete', { gap: 6, items: 'center' }, Icon('circle-check', 14, 'success-foreground'), T('已完整覆盖 04:00–次日 04:00 · 无缺口或重叠', { size: 'xs', color: 'muted-foreground' })), row('Gap', { gap: 6, items: 'center' }, Icon('triangle-alert', 14, 'warning'), T('12:00–13:00 未覆盖 · 补齐后才能保存', { size: 'xs', color: 'warning' })), caption('覆盖完整才允许保存；缺口在色带与时段表中都可见。')),
    tile('保存操作条：未保存、保存失败、缺口校验失败', 700, saveBar('Dirty'), saveBar('Failed'), saveBar('Invalid'), caption('显式保存：未保存时出现操作条；保存后弹出生效预览；失败与缺口分别用危险色与警示色。')),
    tile('例外行：默认、悬停、已过期', 700, exceptionRowState('Default'), exceptionRowState('Hover'), exceptionRowState('Expired'), caption('行悬停为 secondary 底；已过期只读、降级显示，不可编辑。')),
    tile('标签行：任务类、生活类（纳入开/关）、自定义、已停用', 700, labelRowState('学习', 'study', '任务类', false, false, false), labelRowState('用餐', 'meal', '生活类', true, false, false), labelRowState('通勤', 'planning', '生活类', false, true, false), labelRowState('自由', 'free', '生活类', false, false, true), caption('生活类可切换纳入计划；自定义标签带「自定义」标记；已停用只读并降级，可「恢复启用」。')),
  )
}

// ---------- 画板 ----------
const VARIANTS = [
  ['未保存修改', { dirty: true, slots: CHANGED }],
  ['保存生效预览', { dirty: true, slots: CHANGED, overlay: { kind: 'dialog', content: savePreview() } }],
  ['保存失败', { dirty: true, saveFailed: true, slots: CHANGED, connection: 'Error' }],
  ['未配置', { unconfigured: true }],
  ['加载中', { loading: true }],
  ['服务不可用', { offline: true, connection: 'Unavailable' }],
  ['新建作息例外', { overlay: { kind: 'dialog', content: newExceptionDialog() } }],
  ['编辑作息例外', { exception: { date: '11月18日', weekday: '星期三', iso: '2026-11-18' }, slots: EXCEPTION_SLOTS }],
  ['删除作息例外', { overlay: { kind: 'dialog', content: deleteExceptionDialog() } }],
  ['新建活动标签', { labels: true, overlay: { kind: 'dialog', content: newLabelDialog() } }],
  ['停用活动标签', { labels: true, overlay: { kind: 'dialog', content: stopLabelDialog() } }],
  ['复制到其他星期', { editWeek: true, popover: copyWeekdaysPopover() }],
  ['配置历史', { overlay: { kind: 'popover', top: 96, content: configHistoryPanel() } }],
  ['同字段冲突', { conflict: true }],
  ['周模板缺口', { dirty: true, gap: true, slots: GAP }],
  // ticket 54：G15 恢复启用活动标签（含同名冲突），G16 三个独立写入的部分保存结果
  ['恢复启用活动标签', { labels: true, overlay: { kind: 'dialog', content: enableLabelDialog() } }],
  ['恢复启用活动标签 同名冲突', { labels: true, overlay: { kind: 'dialog', content: enableLabelDialog(true) } }],
  ['编辑周模板', { editWeek: true }],
  ['管理活动标签', { labels: true }],
  ['编辑规划偏好', { preferences: true }],
  ['已配置零预算', { slots: SLOTS.map(([start, end, cat, label, fixed]) => [start, end, cat, label, fixed || ['学习', '复习', '实践'].includes(cat)]) }],
  ['保存部分成功', { dirty: true, saveFailed: true, partial: true, slots: CHANGED }],
]

export const SCHEDULE_VARIANTS = [
  ...VARIANTS.map(([name, st], i) => {
    const full = `schedule / 变体 / ${name}`
    return { name: full, width: W, x: (i % 4) * (W + 160), y: VY + Math.floor(i / 4) * (H + 200), jsx: () => schedule({ width: W, height: H, name: full, st }) }
  }),
  { name: 'schedule / 局部状态', width: W * 2 + 160, x: 0, y: VY + Math.ceil(VARIANTS.length / 4) * (H + 200), jsx: localSheet },
]
