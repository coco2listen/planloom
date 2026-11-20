// setup 页面画板（setup 设计 ticket 40）。
// 用户决定（2026-11-18）：单栏居中 720、无主导航与连接状态；业务时区与日界展示且可改；位置为可编辑文本框（默认 ~/Planloom）。
// 设计依据：F01/F02（名称、位置、基本偏好、确认创建、真实反馈、初始化中断后接续）、02 Q8（三种目录状态与「确认创建」即确认依据）、
// 03 Q1/Q2（日界默认 04:00、业务时区取本机）、06 Q14（作息初始「未配置」）、13 Q4（默认 ~/Planloom）、25（初始化后无需重启）。
// 状态变体（检查点 2）：识别到已有规划空间、初始化未完成可接续、位置非空且不是规划空间、正在检查位置、位置无法访问、正在初始化、初始化失败。
// 设计缺口补画（ticket 54 批次 1）：位置在云同步目录的风险提示（G28）、已有规划空间的数据库版本四态与升级进行中/失败（G29）、
// 升级成功但临时备份尚未清理（G33）。升级步骤按契约 SetupStep（UPGRADE_EXISTING 五步），失败按 SetupFailureVO（step、code、detail、recoveryFile）。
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
const UPGRADE_STEPS = ['检查位置', '备份数据库', '迁移数据结构', '校验数据库', '移除临时备份']
// 云同步示例用 Dropbox（SYNCED，CloudStorage 下的服务商目录）；settings 的同类变体用 iCloud Drive
const CLOUD_PATH = '~/Library/CloudStorage/Dropbox/Planloom'
const RECOVERY_FILE = '~/Planloom/planloom.db.upgrade-20261117-2240.bak'
const VERSION = { current: '12', app: '14', newer: '16' }
// 已有规划空间的数据库兼容性（SchemaCompatibility）：upgrade 需要升级、newer 版本过新、unreadable 无法读取
const COMPAT = new Set(['upgrade', 'newer', 'unreadable'])
const UPGRADE_RUN = new Set(['upgrading', 'upgradeFailed', 'backupLeft'])

let S = {}
const pageState = () => S.state ?? 'empty'
// 位置检查结果：only the form states carry it
const isConflict = () => pageState() === 'conflict'
const isChecking = () => pageState() === 'checking'
const isUnreachable = () => pageState() === 'unreachable'
const isCloud = () => pageState() === 'cloud'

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
  upgrade: ['已有规划空间需要升级', '该位置的规划空间由旧版本 Planloom 创建，升级数据库后才能使用。升级前会先生成临时备份。'],
  newer: ['规划空间版本过新', '该位置的规划空间由更新版本的 Planloom 创建，当前程序无法使用。'],
  unreadable: ['无法读取已有规划空间', '该位置有 Planloom 数据库，但无法确认它的版本。'],
  upgrading: ['正在升级规划空间', '正在升级 ~/Planloom 的数据库；完成后会自动进入今日日计划。'],
  upgradeFailed: ['升级未完成', '升级 ~/Planloom 的数据库时遇到问题。原数据库没有被覆盖，可以重试。'],
  backupLeft: ['临时备份尚未清理', '数据库已升级成功，但临时备份还没有移除。清理完成前规划空间暂不可用。'],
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
  const empty = Frame(
    { name: 'Position check', flex: 'row', items: 'center', gap: 8, w: 'fill', h: 'hug', p: 10, bg: col('success-soft'), rounded: rad('md') },
    Icon('circle-check', 14, 'success-foreground'),
    T('该位置为空，将新建规划空间', { size: 'sm', color: 'success-foreground', w: 'fill', name: 'Check result' }),
    T('planloom.db 将创建在此目录', { size: 'xs', color: 'success-foreground', name: 'Check meta' }),
  )
  if (!isCloud()) return empty
  // G28：云同步只作风险提示，不阻止合法目录（ticket 52 Q19、ticket 13 第一轮第 4 条）
  return Frame(
    { name: 'Position checks', flex: 'col', gap: 8, w: 'fill', h: 'hug' },
    empty,
    inlineNotice({
      name: 'Cloud sync',
      tone: 'warning',
      icon: 'cloud',
      title: '该位置位于 Dropbox 同步目录',
      text: '数据库文件可能因同步冲突损坏，快照文件也会随之同步。建议改用本地目录；仍可以在此创建。',
    }),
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
        row('Path input', { gap: 12, items: 'center', w: 'fill' }, input('Input', badPath ? CONFLICT_PATH : isCloud() ? CLOUD_PATH : SPACE.path, badPath ? 'Error' : 'Default'), btn('Link', '使用默认位置', 'Default', { name: 'Use default' })),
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

// G29：已有规划空间的数据库版本（ExistingPlanningSpaceVO.schemaCompatibility）。需要升级须确认位置、当前与目标版本、风险；版本过新与无法读取拒绝，不修改数据库
function compatCard() {
  const s = pageState()
  const [tone, label] = { upgrade: ['Warning', '需要升级'], newer: ['Danger', '版本过新'], unreadable: ['Danger', '无法读取'] }[s]
  const version = { upgrade: `${VERSION.current}（本程序 ${VERSION.app}）`, newer: `${VERSION.newer}（本程序最高支持 ${VERSION.app}）`, unreadable: '无法确认' }[s]
  return card(
    'Card/Existing space',
    { gap: 12 },
    row(
      'Card header',
      { gap: 8, items: 'center', w: 'fill' },
      T('已有规划空间', { size: 'lg', weight: 600, name: 'Card title' }),
      badge(tone, label),
      spacer(),
      s === 'unreadable' ? null : T('初始化完成于 11月1日 09:12', { size: 'xs', color: 'muted-foreground', name: 'Card note' }),
    ),
    s === 'unreadable' ? null : infoRow('名称', SPACE.name),
    infoRow('位置', SPACE.path),
    infoRow('数据库', SPACE.db),
    infoRow('数据库版本', version),
    divider(),
    s === 'upgrade'
      ? inlineNotice({
          name: 'Upgrade risk',
          tone: 'warning',
          icon: 'triangle-alert',
          title: `将把数据库从版本 ${VERSION.current} 升级到 ${VERSION.app}`,
          text: '升级会修改数据库结构，完成后不能撤销。升级前先生成临时备份并校验，升级后检查完整性，成功后移除临时备份；升级失败时不覆盖原数据库，并保留恢复文件。升级期间不能进行其他操作。',
        })
      : s === 'newer'
        ? inlineNotice({
            name: 'Incompatible',
            tone: 'danger',
            icon: 'circle-x',
            title: '请先升级 Planloom',
            text: '当前程序无法打开更新版本的数据库，不会读取或修改它。升级 Planloom 后重新选择该位置，或改用其他位置。',
          })
        : inlineNotice({
            name: 'Incompatible',
            tone: 'danger',
            icon: 'circle-x',
            title: '数据库无法识别',
            text: '迁移历史与本程序不一致，或文件已损坏。Planloom 不会自动修复，也不会修改该文件；可以改用其他位置，或从你自己的备份恢复后重新选择。',
          }),
  )
}

// G29 升级进行中与失败、G33 临时备份移除失败：复用初始化进度卡片的结构，步骤为 UPGRADE_EXISTING 五步
function upgradeCard() {
  const s = pageState()
  const statuses = {
    upgrading: ['done', 'done', 'active', 'pending', 'pending'],
    upgradeFailed: ['done', 'done', 'failed', 'pending', 'pending'],
    backupLeft: ['done', 'done', 'done', 'done', 'failed'],
  }[s]
  const segments = row('Progress', { gap: 4, items: 'center', w: 'fill' }, ...statuses.map((st) => seg(st === 'failed' ? 'Invalid' : st === 'done' ? 'Success' : 'Track', 'fill')))
  const recovery = row(
    'Recovery file',
    { gap: 8, items: 'center', w: 'fill' },
    T(s === 'backupLeft' ? '临时备份' : '恢复文件', { size: 'xs', color: 'muted-foreground', w: 72, name: 'Label' }),
    T(RECOVERY_FILE, { size: 'sm', color: 'foreground-soft', w: 'fill', name: 'Path' }),
    btn('Link', '复制路径', 'Default', { h: 24, name: 'Copy' }),
  )
  return card(
    'Card/Upgrade',
    { gap: 12 },
    row(
      'Card header',
      { gap: 8, items: 'center', w: 'fill' },
      T('升级进度', { size: 'lg', weight: 600, name: 'Card title' }),
      s === 'upgrading' ? badge('Info', '进行中') : s === 'upgradeFailed' ? badge('Danger', '已停止') : badge('Warning', '待清理'),
      spacer(),
      // 进度只来自 SetupStateVO（无版本字段）：进行中显示由 startedAt 计算的用时，停止后显示 lastAttemptAt
      T(s === 'upgrading' ? '已用时 26 秒' : '最近尝试 11月17日 22:40', { size: 'xs', color: 'muted-foreground', name: 'Card note' }),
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
    stepList(statuses, UPGRADE_STEPS),
    s === 'upgrading'
      ? inlineNotice({ name: 'Progress note', tone: 'muted', icon: 'info', text: '升级期间不能进行其他操作；可以关闭此页面，重新打开时会显示实际进度。' })
      : s === 'upgradeFailed'
        ? inlineNotice({
            name: 'Failure',
            tone: 'danger',
            icon: 'circle-x',
            title: '第 3 步「迁移数据结构」失败',
            text: '迁移校验未通过，已停止升级。原数据库没有被覆盖；升级前的数据保留在恢复文件中。',
          })
        : inlineNotice({
            name: 'Failure',
            tone: 'warning',
            icon: 'triangle-alert',
            title: '数据库已升级成功，临时备份尚未清理',
            text: '无法移除临时备份：文件被其他程序占用。临时备份包含升级前的全部数据，清理完成前规划空间暂不可用。可以关闭占用它的程序后重试；也可以在访达中手动删除该文件，再点「重试」核实。',
          }),
    s === 'upgrading' ? null : recovery,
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

function stepList(statuses, labels = STEPS) {
  return Frame(
    { name: 'Step list', flex: 'col', w: 'fill', h: 'hug' },
    statuses.flatMap((status, i) => [i ? divider() : null, stepRow(labels[i], status)]),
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
  if (s === 'progress' || s === 'upgrading') return null
  if (s === 'upgrade')
    return row(
      'Actions',
      { gap: 16, items: 'center', w: 'fill' },
      T('确认后立即开始升级。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Footer note' }),
      btn('Secondary', '更换位置', 'Default', { name: 'Change location' }),
      btn('Primary', '确认升级并使用', 'Default', { name: 'Confirm upgrade' }),
    )
  if (s === 'newer' || s === 'unreadable')
    return row(
      'Actions',
      { gap: 16, items: 'center', w: 'fill' },
      T('该位置不能使用，请更换位置。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Footer note' }),
      btn('Secondary', '更换位置', 'Default', { name: 'Change location' }),
      btn('Primary', '继续使用', 'Disabled', { name: 'Continue' }),
    )
  if (s === 'upgradeFailed')
    return row(
      'Actions',
      { gap: 16, items: 'center', w: 'fill' },
      T('重试前会重新检查位置与数据库版本。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Footer note' }),
      btn('Secondary', '更换位置', 'Default', { name: 'Change location' }),
      btn('Primary', '重试', 'Default', { name: 'Retry' }),
    )
  if (s === 'backupLeft')
    return row(
      'Actions',
      { gap: 16, items: 'center', w: 'fill' },
      T('重试只继续清理临时备份，不重复升级。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Footer note' }),
      btn('Primary', '重试', 'Default', { name: 'Retry' }),
    )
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
  else if (COMPAT.has(s)) cards = Frame({ name: 'Cards', flex: 'col', gap: 16, w: 'fill', h: 'hug' }, compatCard())
  else if (UPGRADE_RUN.has(s)) cards = Frame({ name: 'Cards', flex: 'col', gap: 16, w: 'fill', h: 'hug' }, upgradeCard())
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

// 尚未初始化（ticket 54 G26，2026-11-19 用户决定）：已打开的业务页面收到 409 NOT_INITIALIZED 时整页提示并引导到 /setup。
// 与 setup 同为无主导航的居中单栏（未初始化时没有可用的业务导航），不显示连接状态异常——这不是服务异常（ticket 52 Q2.1、Q2.4）。
export function notInitialized({ width, height, name }) {
  return Frame(
    { name, flex: 'col', w: width, h: height, bg: col('background'), overflow: 'hidden' },
    Frame(
      { name: 'Body', flex: 'col', items: 'center', justify: 'center', w: 'fill', h: 'fill', px: 32, py: 32 },
      Frame(
        { name: 'Content', flex: 'col', gap: 24, w: CONTENT_W, h: 'hug' },
        brandRow(),
        Frame(
          { name: 'Page header', flex: 'col', gap: 8, w: 'fill', h: 'hug' },
          T('规划空间尚未初始化', { size: '3xl', weight: 600, name: 'Page title' }),
          T('本地服务正在运行，但还没有可用的规划空间，日计划、目标与任务暂时无法读取。这不是服务异常，完成初始化后会进入今日日计划。', { size: 'sm', color: 'muted-foreground', w: 'fill', name: 'Page note' }),
        ),
        card(
          'Card/Not initialized',
          { gap: 8, p: CARD_PAD },
          infoRow('服务地址', 'http://127.0.0.1:7810'),
          infoRow('状态', '运行中 · 尚未初始化'),
          note('之前已经初始化过时，可以在初始化页面选择原来的位置，继续使用已有数据。'),
        ),
        row('Actions', { gap: 8, justify: 'end', w: 'fill' }, btn('Primary', '前往初始化')),
      ),
    ),
  )
}

export const NOT_INITIALIZED_DAY_PLAN_BOARD = {
  name: 'day-plan / 变体 / 尚未初始化',
  width: 1440,
  x: 4800,
  y: 11600,
  jsx: () => notInitialized({ width: 1440, height: 900, name: 'day-plan / 变体 / 尚未初始化' }),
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
  // 设计缺口补画（ticket 54 批次 1）
  ['位置在云同步目录', { state: 'cloud' }],
  ['已有规划空间需要升级', { state: 'upgrade' }],
  ['数据库升级中', { state: 'upgrading' }],
  ['数据库升级失败', { state: 'upgradeFailed' }],
  ['已有规划空间版本过新', { state: 'newer' }],
  ['已有规划空间无法读取', { state: 'unreadable' }],
  ['升级成功 临时备份未清理', { state: 'backupLeft' }],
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
