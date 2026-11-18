// setup 页面画板（setup 设计 ticket 40）。
// 用户决定（2026-11-18）：单栏居中 720、无主导航与连接状态；业务时区与日界展示且可改；位置为可编辑文本框（默认 ~/Planloom）。
// 设计依据：F01/F02（名称、位置、基本偏好、确认创建、真实反馈、初始化中断后接续）、02 Q8（三种目录状态与「确认创建」即确认依据）、
// 03 Q1/Q2（日界默认 04:00、业务时区取本机）、06 Q14（作息初始「未配置」）、13 Q4（默认 ~/Planloom）、25（初始化后无需重启）。
// 状态变体（检查点 2）：识别到已有规划空间、初始化未完成可接续、位置非空且不是规划空间、正在检查位置、位置无法访问、正在初始化、初始化失败。
// 示例数据为演示（不是需求事实）：规划空间「我的规划空间」、位置 ~/Planloom、业务时区 Asia/Shanghai、日界 04:00。
import { Frame, T, Inst, Icon, col, rad } from './lib.mjs'
import { card, row, spacer, divider, btn, badge, seg } from './page.mjs'
import { brandMark } from './components.mjs'

const CONTENT_W = 720
const CARD_PAD = 16
const INNER_W = CONTENT_W - CARD_PAD * 2

const SPACE = {
  name: '我的规划空间',
  path: '~/Planloom',
  db: '~/Planloom/planloom.db',
  zone: 'Asia/Shanghai（UTC+08:00）',
  boundary: '04:00',
  lastUsed: '11月17日 22:40',
}
const CONFLICT_PATH = '~/Documents/工作'
const CONFLICT_SUBDIR = '~/Documents/工作/Planloom'

const STEPS = ['检查位置', '创建规划空间', '初始化数据结构', '写入初始配置']

let S = {}
const pageState = () => S.state ?? 'empty'
// 位置检查结果：only the form states carry it
const isConflict = () => pageState() === 'conflict'
const isChecking = () => pageState() === 'checking'
const isUnreachable = () => pageState() === 'unreachable'

const note = (text, color = 'muted-foreground', size = 'xs') => T(text, { size, color, w: 'fill', name: 'Note' })

// 表单项：标签 + 控件；宽度由外层决定
function field(label, control, w = 'fill') {
  return Frame(
    { name: `Field/${label}`, flex: 'col', gap: 6, w, h: 'hug' },
    T(label, { size: 'sm', weight: 500, color: 'foreground-soft', name: 'Label' }),
    control,
  )
}

const input = (kind, value, stateName = 'Default') => Inst('Field/Input', { Kind: kind, State: stateName, Value: value, w: 'fill' })

const infoRow = (label, value) =>
  row(
    `Info/${label}`,
    { gap: 8, items: 'center', w: 'fill' },
    T(label, { size: 'xs', color: 'muted-foreground', w: 72, name: 'Label' }),
    T(value, { size: 'sm', color: 'foreground-soft', w: 'fill', name: 'Value' }),
  )

// 状态说明块：警告/危险/进行中
function inlineNotice({ name = 'Notice', tone = 'warning', icon, title, text, actions, meta }) {
  const look = { warning: ['warning-soft', 'warning'], danger: ['destructive-soft', 'destructive-hover'], muted: ['muted', 'foreground-soft'] }[tone]
  return Frame(
    { name, flex: 'col', gap: 6, w: 'fill', h: 'hug', p: 10, bg: col(look[0]), rounded: rad('md') },
    title
      ? row('Notice title row', { gap: 8, items: 'center', w: 'fill' }, Icon(icon, 14, look[1]), T(title, { size: 'sm', weight: 600, color: look[1], name: 'Notice title' }), spacer(), meta ? T(meta, { size: 'xs', color: look[1], name: 'Notice meta' }) : null)
      : row('Notice title row', { gap: 8, items: 'center', w: 'fill' }, Icon(icon, 14, look[1]), T(text, { size: 'sm', color: look[1], w: 'fill', name: 'Notice text' }), meta ? T(meta, { size: 'xs', color: look[1], name: 'Notice meta' }) : null),
    title ? T(text, { size: 'sm', color: look[1], w: 'fill', name: 'Notice text' }) : null,
    actions ? row('Notice actions', { gap: 12, items: 'center', w: 'hug' }, ...actions) : null,
  )
}

// ---------- 品牌与页头 ----------
function brandRow() {
  return row('Brand', { gap: 10, items: 'center', w: 'fill' }, brandMark(28), T('Planloom', { size: '2xl', weight: 600, name: 'Brand name' }))
}

const HEADER = {
  empty: ['初始化规划空间', '建立本地规划空间，保存目标、任务、日计划与执行历史。初始化只在本机进行，不会启动 AI 规划。'],
  existing: ['检测到已有规划空间', '该位置已经是一个 Planloom 规划空间。继续使用不会修改或覆盖已有数据；也可以换一个位置新建。'],
  resume: ['初始化尚未完成', '检测到未完成的初始化。已完成的步骤与文件会保留，可以从中断处继续。'],
  progress: ['正在初始化规划空间', '正在 ~/Planloom 创建规划空间；完成后会自动进入今日日计划。'],
  failed: ['初始化未完成', '在 ~/Planloom 初始化时遇到问题。已完成的步骤与文件会保留，可以重试。'],
}

function pageHeader() {
  const [title, text] = HEADER[pageState()] ?? HEADER.empty
  return Frame(
    { name: 'Page header', flex: 'col', gap: 8, w: 'fill', h: 'hug' },
    T(title, { size: '3xl', weight: 600, name: 'Page title' }),
    T(text, { size: 'sm', color: 'muted-foreground', w: 'fill', name: 'Page note' }),
  )
}

// ---------- 规划空间 ----------
function positionCheck() {
  if (isChecking())
    return Frame(
      { name: 'Position check', flex: 'row', items: 'center', gap: 8, w: 'fill', h: 'hug', p: 10, bg: col('muted'), rounded: rad('md') },
      Icon('loader-circle', 14, 'info-foreground'),
      T('正在检查该位置…', { size: 'sm', color: 'foreground-soft', w: 'fill', name: 'Check result' }),
      T('检查完成后才能创建', { size: 'xs', color: 'muted-foreground', name: 'Check meta' }),
    )
  if (isConflict())
    return inlineNotice({
      name: 'Position check',
      tone: 'danger',
      icon: 'circle-x',
      title: '该位置不能使用',
      text: '此目录已有其他文件，不是 Planloom 规划空间。请选择空目录，或在本目录下新建子目录。',
      actions: [btn('Link', '新建子目录 Planloom', 'Default', { name: 'Create subdir' }), T(`将改为 ${CONFLICT_SUBDIR}`, { size: 'xs', color: 'destructive-hover', name: 'Notice meta' })],
    })
  if (isUnreachable())
    return inlineNotice({
      name: 'Position check',
      tone: 'danger',
      icon: 'circle-x',
      title: '无法访问该位置',
      text: '没有读取权限，或路径不存在。请检查路径，或改选其他目录。',
    })
  return Frame(
    { name: 'Position check', flex: 'row', items: 'center', gap: 8, w: 'fill', h: 'hug', p: 10, bg: col('success-soft'), rounded: rad('md') },
    Icon('circle-check', 14, 'success-foreground'),
    T('该位置为空，将新建规划空间', { size: 'sm', color: 'success-foreground', w: 'fill', name: 'Check result' }),
    T('planloom.db 将创建在此目录', { size: 'xs', color: 'success-foreground', name: 'Check meta' }),
  )
}

function spaceCard() {
  const badPath = isConflict() || isUnreachable()
  return card(
    'Card/Planning space',
    { gap: 12 },
    row(
      'Card header',
      { gap: 8, items: 'center', w: 'fill' },
      T('规划空间', { size: 'lg', weight: 600, name: 'Card title' }),
      spacer(),
      T('数据保存在本机', { size: 'xs', color: 'muted-foreground', name: 'Card note' }),
    ),
    row(
      'Space fields',
      { gap: 12, items: 'start', w: 'fill' },
      field('名称', input('Input', SPACE.name), 180),
      field(
        '位置',
        row('Path input', { gap: 12, items: 'center', w: 'fill' }, input('Input', badPath ? CONFLICT_PATH : SPACE.path, badPath ? 'Error' : 'Default'), btn('Link', '使用默认位置', 'Default', { name: 'Use default' })),
        INNER_W - 180 - 12,
      ),
    ),
    positionCheck(),
    badPath ? null : note('不会覆盖已有资料；位置非空且不是 Planloom 规划空间时会拒绝创建。'),
  )
}

// ---------- 基本偏好 ----------
function scheduleRow() {
  return row(
    'Schedule state',
    { gap: 8, items: 'center', w: 'fill' },
    Icon('calendar-clock', 14, 'muted-foreground'),
    T('作息', { size: 'sm', weight: 500, color: 'foreground-soft', name: 'Label' }),
    T('未配置', { size: 'sm', name: 'Value' }),
    spacer(),
    T('创建后到「作息」配置周模板与例外', { size: 'xs', color: 'muted-foreground', name: 'Hint' }),
  )
}

function preferencesCard() {
  const colW = (INNER_W - 12) / 2
  return card(
    'Card/Preferences',
    { gap: 12 },
    row(
      'Card header',
      { gap: 8, items: 'center', w: 'fill' },
      T('基本偏好', { size: 'lg', weight: 600, name: 'Card title' }),
      spacer(),
      T('之后可在设置中修改', { size: 'xs', color: 'muted-foreground', name: 'Card note' }),
    ),
    row(
      'Preference fields',
      { gap: 12, items: 'start', w: 'fill' },
      field('业务时区', input('Select', SPACE.zone), colW),
      field('日界', input('Select', SPACE.boundary), colW),
    ),
    divider(),
    scheduleRow(),
    note('业务时区取本机时区；日界 04:00 表示 00:00–03:59 归前一个业务日。'),
  )
}

// ---------- 已有规划空间 / 可接续 ----------
function existingCard() {
  return card(
    'Card/Existing space',
    { gap: 12 },
    row(
      'Card header',
      { gap: 8, items: 'center', w: 'fill' },
      T('已有规划空间', { size: 'lg', weight: 600, name: 'Card title' }),
      badge('Success', '已初始化'),
      spacer(),
      T('初始化完成于 11月1日 09:12', { size: 'xs', color: 'muted-foreground', name: 'Card note' }),
    ),
    infoRow('名称', SPACE.name),
    infoRow('位置', SPACE.path),
    infoRow('数据库', SPACE.db),
    infoRow('最近使用', SPACE.lastUsed),
    divider(),
    note('继续使用会进入今日日计划；不会重新执行初始化，也不会启动 AI 规划。'),
  )
}

const STEP_LOOK = {
  done: ['circle-check', 'success-foreground', '完成'],
  active: ['loader-circle', 'info-foreground', '进行中'],
  interrupted: ['clock', 'warning', '已中断'],
  failed: ['circle-x', 'destructive', '失败'],
  pending: [null, 'muted-foreground', '待开始'],
}

function stepRow(label, status) {
  const [icon, color, text] = STEP_LOOK[status]
  return row(
    `Step/${label}`,
    { gap: 10, items: 'center', w: 'fill', h: 'hug', py: 6 },
    icon
      ? Icon(icon, 16, color)
      : Frame({ name: 'Pending mark', flex: 'row', items: 'center', justify: 'center', w: 16, h: 16 }, Frame({ name: 'Ring', w: 10, h: 10, rounded: rad('full'), stroke: col('border-strong'), strokeWidth: 1.5 })),
    T(label, { size: 'sm', color: status === 'pending' ? 'muted-foreground' : 'foreground', w: 'fill', name: 'Step label' }),
    T(text, { size: 'xs', color, name: 'Step status' }),
  )
}

function stepList(statuses) {
  return Frame(
    { name: 'Step list', flex: 'col', w: 'fill', h: 'hug' },
    statuses.flatMap((status, i) => [i ? divider() : null, stepRow(STEPS[i], status)]),
  )
}

function resumeCard() {
  return card(
    'Card/Initialization',
    { gap: 12 },
    row(
      'Card header',
      { gap: 8, items: 'center', w: 'fill' },
      T('未完成的初始化', { size: 'lg', weight: 600, name: 'Card title' }),
      badge('Warning', '已完成 2 / 4 步'),
      spacer(),
      T('最近尝试 11月17日 22:40', { size: 'xs', color: 'muted-foreground', name: 'Card note' }),
    ),
    infoRow('名称', SPACE.name),
    infoRow('位置', SPACE.path),
    divider(),
    stepList(['done', 'done', 'interrupted', 'pending']),
    divider(),
    note('继续初始化会从中断的步骤开始；已完成的数据不会重做或覆盖。'),
  )
}

// ---------- 正在初始化 / 初始化失败 ----------
function progressCard({ failed = false } = {}) {
  const statuses = failed ? ['done', 'failed', 'pending', 'pending'] : ['done', 'done', 'active', 'pending']
  const done = failed ? 1 : 2
  const segments = row(
    'Progress',
    { gap: 4, items: 'center', w: 'fill' },
    ...statuses.map((s, i) => seg(s === 'failed' ? 'Invalid' : i < done ? 'Success' : 'Track', 'fill')),
  )
  return card(
    'Card/Initialization',
    { gap: 12 },
    row(
      'Card header',
      { gap: 8, items: 'center', w: 'fill' },
      T('初始化进度', { size: 'lg', weight: 600, name: 'Card title' }),
      failed ? badge('Danger', '已停止') : badge('Info', '进行中'),
      spacer(),
      T(failed ? '已用时 18 秒' : '已用时 12 秒', { size: 'xs', color: 'muted-foreground', name: 'Card note' }),
    ),
    segments,
    row(
      'Target path',
      { gap: 8, items: 'center', w: 'fill' },
      Icon('folder', 14, 'muted-foreground'),
      T('位置', { size: 'xs', color: 'muted-foreground', name: 'Label' }),
      T(SPACE.path, { size: 'sm', color: 'foreground-soft', name: 'Path' }),
      spacer(),
      T('planloom.db', { size: 'xs', color: 'muted-foreground', name: 'Database' }),
    ),
    divider(),
    stepList(statuses),
    failed
      ? inlineNotice({
          name: 'Failure',
          tone: 'danger',
          icon: 'circle-x',
          title: '第 2 步「创建规划空间」失败',
          text: '无法创建 planloom.db：可用空间不足（需要约 120 MB）。清理空间后可以重试。',
        })
      : inlineNotice({
          name: 'Progress note',
          tone: 'muted',
          icon: 'info',
          text: '初始化在本地进行，可以关闭此页面；重新打开时会从已完成的步骤继续。',
        }),
  )
}

// ---------- 页脚 ----------
function actions() {
  const s = pageState()
  if (s === 'existing')
    return row(
      'Actions',
      { gap: 16, items: 'center', w: 'fill' },
      T('选择「更换位置」可改用其他目录。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Footer note' }),
      btn('Secondary', '更换位置', 'Default', { name: 'Change location' }),
      btn('Primary', '继续使用', 'Default', { name: 'Continue' }),
    )
  if (s === 'resume')
    return row(
      'Actions',
      { gap: 16, items: 'center', w: 'fill' },
      T('选择「更换位置」可改用其他目录。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Footer note' }),
      btn('Secondary', '更换位置', 'Default', { name: 'Change location' }),
      btn('Primary', '继续初始化', 'Default', { name: 'Resume' }),
    )
  if (s === 'failed')
    return row(
      'Actions',
      { gap: 16, items: 'center', w: 'fill' },
      T('重试不会重复已完成的步骤。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Footer note' }),
      btn('Secondary', '更换位置', 'Default', { name: 'Change location' }),
      btn('Primary', '重试', 'Default', { name: 'Retry' }),
    )
  if (s === 'progress') return null
  if (isChecking() || isConflict() || isUnreachable())
    return row(
      'Actions',
      { gap: 16, items: 'center', w: 'fill' },
      T(isConflict() ? '请先更换到可用的位置。' : isUnreachable() ? '请先更换到可访问的位置。' : '检查通过后才能创建。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Footer note' }),
      btn('Primary', '确认创建', 'Disabled', { name: 'Create' }),
    )
  return row(
    'Actions',
    { gap: 16, items: 'center', w: 'fill' },
    T('确认创建即开始初始化；不会预置目标或任务。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Footer note' }),
    btn('Primary', '确认创建', 'Default', { name: 'Create' }),
  )
}

// ---------- 页面 ----------
export function setup({ width, height, name, st = {} }) {
  S = st
  const s = pageState()
  let cards
  if (s === 'existing') cards = Frame({ name: 'Cards', flex: 'col', gap: 16, w: 'fill', h: 'hug' }, existingCard())
  else if (s === 'resume') cards = Frame({ name: 'Cards', flex: 'col', gap: 16, w: 'fill', h: 'hug' }, resumeCard())
  else if (s === 'progress') cards = Frame({ name: 'Cards', flex: 'col', gap: 16, w: 'fill', h: 'hug' }, progressCard())
  else if (s === 'failed') cards = Frame({ name: 'Cards', flex: 'col', gap: 16, w: 'fill', h: 'hug' }, progressCard({ failed: true }))
  else cards = Frame({ name: 'Cards', flex: 'col', gap: 16, w: 'fill', h: 'hug' }, spaceCard(), preferencesCard())
  const body = Frame(
    {
      name: 'Body',
      flex: 'col',
      items: 'center',
      justify: height ? 'center' : 'start',
      w: 'fill',
      h: height ? 'fill' : 'hug',
      px: 32,
      py: height ? 32 : 48,
    },
    Frame({ name: 'Content', flex: 'col', gap: 24, w: CONTENT_W, h: 'hug' }, brandRow(), pageHeader(), cards, actions()),
  )
  const page = Frame({ name, flex: 'col', w: width, h: height ?? 'hug', bg: col('background'), overflow: height ? 'hidden' : undefined }, body)
  S = {}
  return page
}

export const SETUP_ARTBOARDS = [
  { name: 'setup / 1440×900', width: 1440, x: 0, y: 0, jsx: () => setup({ width: 1440, height: 900, name: 'setup / 1440×900' }) },
  { name: 'setup / 1366×768', width: 1366, x: 1600, y: 0, jsx: () => setup({ width: 1366, height: 768, name: 'setup / 1366×768' }) },
]

const VARIANT_LIST = [
  ['识别到已有规划空间', { state: 'existing' }],
  ['初始化未完成（可接续）', { state: 'resume' }],
  ['位置非空且不是规划空间', { state: 'conflict' }],
  ['正在检查位置', { state: 'checking' }],
  ['位置无法访问', { state: 'unreachable' }],
  ['正在初始化', { state: 'progress' }],
  ['初始化失败', { state: 'failed' }],
]

const VY = 1400
export const SETUP_VARIANTS = VARIANT_LIST.map(([label, st], i) => {
  const full = `setup / 变体 / ${label}`
  return {
    name: full,
    width: 1440,
    x: (i % 4) * 1600,
    y: VY + Math.floor(i / 4) * 1100,
    jsx: () => setup({ width: 1440, height: 900, name: full, st }),
  }
})
