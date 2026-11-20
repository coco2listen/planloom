// settings 页面画板（settings 设计 ticket 39）。
// 用户决定（2026-11-18）：两栏 912/440——主栏业务日界与时区、运行配置、HTML 快照；右栏规划空间信息、AI 集成；
// 规划空间信息只读展示并可复制（13 Q4）；业务日界与时区修改走 Dialog 640 预览后确认（03 Q11、ADR 0001）。
// 状态变体在本 ticket 内完成：业务日界修改预览/无法衔接、启动配置无法识别、非受管进程、启动方式切换失败、
// 快照生成失败/残留警告、AI 集成冲突/安装失败、规划空间在云同步目录、加载中、服务不可用。
// 设计缺口补画（ticket 54 批次 1）：快照文件名统一为 planloom-snapshot.html（G22）、残留说明不含名称且只在生成失败且旧文件无法移除时出现（G23）、
// 待生效日界变更与配置历史（G24）、「复制日志目录」（G25）、服务异常（G26）、日界下拉只列整点（G30）、AI 集成状态无法确认与结果待核实（G31）、快照生成中与等待超时（G32）。
// 示例数据为演示（不是需求事实）：业务日期 2026-11-16，规划空间 ~/Planloom，服务 127.0.0.1:7810。
import { Frame, T, Inst, Icon, col, rad } from './lib.mjs'
import { card, row, spacer, divider, btn, badge, alert, overlay, dialog } from './page.mjs'

const W = 1440
const H = 900

const SPACE = {
  home: '~/Planloom',
  db: '~/Planloom/planloom.db',
  app: '~/Library/Application Support/Planloom/',
  logs: '~/Library/Logs/Planloom/',
  snapshot: '~/Planloom/snapshot/planloom-snapshot.html',
}
const CLOUD_HOME = '~/Library/Mobile Documents/com~apple~CloudDocs/Planloom'
const SNAPSHOT = 'snapshot/planloom-snapshot.html'

let S = {}
const isOff = () => Boolean(S.offline)
const state = (s = 'Default') => (isOff() ? 'Disabled' : s)
const act = (Variant, Label, s = 'Default', p = {}) => btn(Variant, Label, state(s), p)
const sk = (w, shape = 'Line', h) => Inst('Skeleton', { Shape: shape, w, ...(h ? { h } : {}) })
const note = (text, color = 'muted-foreground', size = 'xs') => T(text, { size, color, w: 'fill', name: 'Note' })
const dot = (tone) => Frame({ name: 'Dot', w: 8, h: 8, rounded: rad('full'), bg: col(tone) })
const paths = () =>
  S.cloud
    ? { home: CLOUD_HOME, db: `${CLOUD_HOME}/planloom.db`, app: SPACE.app, logs: SPACE.logs, snapshot: `${CLOUD_HOME}/${SNAPSHOT}` }
    : SPACE

function cardHeader(title, action, extra) {
  return row(
    'Card header',
    { gap: 8, items: 'center', w: 'fill', h: 'hug' },
    T(title, { size: 'lg', weight: 600, name: 'Card title' }),
    extra ?? null,
    spacer(),
    action ?? null,
  )
}

function pathRow(name, label, value) {
  return Frame(
    { name, flex: 'col', gap: 2, w: 'fill', h: 'hug' },
    T(label, { size: 'xs', color: 'muted-foreground', name: 'Label' }),
    row(
      'Path value',
      { gap: 8, items: 'center', w: 'fill', h: 'hug' },
      T(value, { size: 'sm', color: 'foreground-soft', name: 'Path', w: 'fill' }),
      btn('Link', '复制', 'Default', { h: 24, name: 'Copy' }),
    ),
  )
}

function statusBox(name, label, value, sub, tone = 'success') {
  const look = {
    success: ['circle-check', 'success-foreground', 'muted-foreground'],
    warning: ['triangle-alert', 'warning', 'warning'],
    danger: ['circle-x', 'destructive', 'destructive'],
    info: ['loader-circle', 'info-foreground', 'info-foreground'],
  }[tone]
  return Frame(
    { name, flex: 'col', gap: 2, w: 'fill', h: 'hug', p: 12, bg: col('muted'), rounded: rad('md') },
    row(
      'Status label',
      { gap: 4, items: 'center', w: 'fill' },
      Icon(look[0], 12, look[1]),
      T(label, { size: 'xs', color: look[2], name: 'Label' }),
    ),
    T(value, { size: 'base', weight: 500, name: 'Value' }),
    T(sub, { size: 'xs', color: 'muted-foreground', name: 'Sub', w: 'fill' }),
  )
}

// 卡片内提示块：状态变体共用（警告/危险/信息），带可选操作行。
function notice(name, tone, title, text, actions) {
  const look = {
    warning: ['warning-soft', 'warning', 'triangle-alert'],
    danger: ['destructive-soft', 'destructive-hover', 'circle-x'],
    info: ['info-soft', 'info-foreground', 'info'],
  }[tone]
  return Frame(
    { name, flex: 'row', items: 'start', gap: 8, w: 'fill', h: 'hug', p: 12, bg: col(look[0]), rounded: rad('md') },
    Icon(look[2], 16, look[1]),
    Frame(
      { name: 'Notice body', flex: 'col', gap: 4, w: 'fill', h: 'hug' },
      title ? T(title, { size: 'sm', weight: 600, color: look[1], w: 'fill', name: 'Notice title' }) : null,
      T(text, { size: 'sm', color: look[1], w: 'fill', name: 'Notice text' }),
      actions ? row('Notice actions', { gap: 12, items: 'center', w: 'hug' }, ...actions) : null,
    ),
  )
}

// 服务异常（DEGRADED）：依赖数据库的卡片只显示读取失败与重试，不显示上次读取的数据（G26）
function unavailableCard(name, title, text) {
  return card(name, { gap: 12 }, cardHeader(title), notice(`${title} unavailable`, 'danger', null, text, [btn('Link', '重试')]))
}

// 配置历史（G24）：BusinessDaySettingsVO.history 按生效日期升序，含当前与待生效配置；每项只有日界、时区与生效日期，
// 区间终点由下一项推出，标记只区分当前与待生效。历史非整点配置照常显示（ticket 52 Q17）。界面按时间倒序列出
const BOUNDARY_HISTORY = [
  ['02:00 · Asia/Shanghai', '11月18日 起', '待生效'],
  ['04:00 · Asia/Shanghai', '11月10日 – 11月17日', '当前'],
  ['03:30 · Asia/Shanghai', '10月1日 – 11月9日'],
  ['04:00 · Asia/Shanghai', '9月20日 – 9月30日'],
]

function boundaryHistory() {
  return Frame(
    { name: 'Config history', flex: 'col', gap: 6, w: 'fill', h: 'hug' },
    T('配置历史', { size: 'sm', weight: 500, name: 'History label' }),
    ...BOUNDARY_HISTORY.map(([config, range, tag]) =>
      row(
        `History/${range}`,
        { gap: 8, items: 'center', w: 'fill' },
        T(config, { size: 'sm', color: 'foreground-soft', w: 180, name: 'Config' }),
        T(range, { size: 'sm', color: 'muted-foreground', name: 'Range' }),
        tag ? badge(tag === '待生效' ? 'Info' : 'Neutral', tag) : null,
      ),
    ),
  )
}

// ---------- 业务日界与时区 ----------
function businessDayCard() {
  if (S.loading)
    return card(
      'Card/Business day',
      { gap: 12 },
      cardHeader('业务日界与业务时区'),
      row('Skeleton values', { gap: 12, items: 'stretch', w: 'fill' }, sk('fill', 'Block', 76), sk('fill', 'Block', 76)),
      sk(340),
      sk(620),
    )
  if (S.degraded) return unavailableCard('Card/Business day', '业务日界与业务时区', '无法读取业务日界与业务时区：数据库暂时不可用。已保存的配置不受影响，恢复后会重新读取。')
  const scheduled = S.boundary === 'scheduled'
  return card(
    'Card/Business day',
    { gap: 12 },
    cardHeader('业务日界与业务时区', act('Ghost', '修改', scheduled ? 'Disabled' : 'Default')),
    row(
      'Config values',
      { gap: 12, items: 'stretch', w: 'fill' },
      Frame(
        { name: 'Value/Day boundary', flex: 'col', gap: 2, w: 'fill', h: 'hug', p: 12, bg: col('muted'), rounded: rad('md') },
        T('日界', { size: 'xs', color: 'muted-foreground', name: 'Label' }),
        T('04:00', { size: 'xl', weight: 600, name: 'Value' }),
        T('00:00–03:59 归前一个业务日', { size: 'xs', color: 'muted-foreground', name: 'Sub' }),
      ),
      Frame(
        { name: 'Value/Timezone', flex: 'col', gap: 2, w: 'fill', h: 'hug', p: 12, bg: col('muted'), rounded: rad('md') },
        T('业务时区', { size: 'xs', color: 'muted-foreground', name: 'Label' }),
        T('Asia/Shanghai', { size: 'xl', weight: 600, name: 'Value' }),
        T('UTC+08:00 · 中国标准时间', { size: 'xs', color: 'muted-foreground', name: 'Sub' }),
      ),
    ),
    divider(),
    row(
      'Current business day',
      { gap: 8, items: 'center', w: 'fill' },
      Icon('calendar-clock', 14, 'muted-foreground'),
      T('当前业务日 11月16日 04:00 – 11月17日 04:00', { size: 'sm', color: 'foreground-soft', name: 'Current business day' }),
      spacer(),
      T('自 11月10日 起生效', { size: 'xs', color: 'muted-foreground', name: 'Effective since' }),
    ),
    scheduled
      ? notice('Scheduled change', 'info', '已安排修改：11月18日起改为 02:00 · Asia/Shanghai', '同一时间只能有一项待生效的修改，生效后才能再次修改；已安排的修改不能撤销。')
      : null,
    scheduled ? divider() : null,
    scheduled ? boundaryHistory() : null,
    note('修改只对未来生效；保存前会预览生效日期、过渡日的实际起止与时长，以及受影响的计划与作息。'),
  )
}

// ---------- 运行配置 ----------
function runStatus() {
  if (isOff())
    return Frame(
      { name: 'Run status', flex: 'col', gap: 4, w: 'fill', h: 'hug', p: 12, bg: col('muted'), rounded: rad('md') },
      row('Status line', { gap: 8, items: 'center', w: 'fill' }, dot('destructive'), T('运行状态无法确认', { size: 'base', weight: 500, name: 'Run state' }), spacer(), T('上次读取', { size: 'xs', color: 'muted-foreground', name: 'Last read' })),
      T('无法连接本地服务；启动方式与运行状态来自上次读取，可能已过期。', { size: 'xs', color: 'muted-foreground', name: 'Run detail', w: 'fill' }),
    )
  if (S.runtime === 'unrecognized')
    return Frame(
      { name: 'Run status', flex: 'col', gap: 6, w: 'fill', h: 'hug', p: 12, bg: col('warning-soft'), rounded: rad('md') },
      row(
        'Status line',
        { gap: 8, items: 'center', w: 'fill' },
        Icon('triangle-alert', 16, 'warning'),
        T('启动配置无法识别', { size: 'base', weight: 500, color: 'warning', name: 'Run state' }),
        badge('Warning', '需处理'),
        spacer(),
        T('http://127.0.0.1:7810', { size: 'sm', color: 'warning', name: 'Service address' }),
      ),
      T('启动配置存在但内容无法解析，或与系统的已加载状态不一致；启动方式暂不可切换。', { size: 'xs', color: 'warning', name: 'Run detail', w: 'fill' }),
    )
  if (S.runtime === 'unmanaged')
    return Frame(
      { name: 'Run status', flex: 'col', gap: 4, w: 'fill', h: 'hug', p: 12, bg: col('muted'), rounded: rad('md') },
      row(
        'Status line',
        { gap: 8, items: 'center', w: 'fill' },
        dot('warning-dot'),
        T('运行中（非受管进程）', { size: 'base', weight: 500, name: 'Run state' }),
        badge('Warning', '非受管'),
        spacer(),
        Icon('server', 14, 'muted-foreground'),
        T('http://127.0.0.1:7810', { size: 'sm', color: 'foreground-soft', name: 'Service address' }),
      ),
      T('当前进程由 java -jar 等方式直接启动，不受 Planloom CLI 或 launchd 管理；planloom stop 不会终止它，退出原因也未知。', { size: 'xs', color: 'muted-foreground', name: 'Run detail', w: 'fill' }),
    )
  return Frame(
    { name: 'Run status', flex: 'col', gap: 4, w: 'fill', h: 'hug', p: 12, bg: col('muted'), rounded: rad('md') },
    row(
      'Status line',
      { gap: 8, items: 'center', w: 'fill' },
      dot('online'),
      T('运行中', { size: 'base', weight: 500, name: 'Run state' }),
      badge('Info', '受管进程'),
      spacer(),
      Icon('server', 14, 'muted-foreground'),
      T('http://127.0.0.1:7810', { size: 'sm', color: 'foreground-soft', name: 'Service address' }),
    ),
    T('由 launchd 按「手动启动」配置运行 · 启动于 11月17日 09:12 · 上次正常停止 11月16日 22:41', { size: 'xs', color: 'muted-foreground', name: 'Run detail', w: 'fill' }),
  )
}

function runtimeChoices(width) {
  const choiceW = (width - 528 - 32 - 12) / 2
  const choices = row(
    'Startup choices',
    { gap: 12, items: 'stretch', w: 'fill' },
    Inst('Choice', { Checked: 'True', Label: '手动启动', Meta: '需要时用 planloom start 启动；登录时不加载', w: choiceW }),
    Inst('Choice', { Checked: 'False', Label: '登录后自动启动', Meta: '登录 macOS 后由 launchd 启动；不自动重启', w: choiceW }),
  )
  return isOff() ? Frame({ name: 'Startup choices (disabled)', flex: 'col', gap: 4, w: 'fill', h: 'hug', opacity: 0.55 }, choices, note('服务不可用，启动方式暂不可修改。')) : choices
}

function runtimeCard(width) {
  if (S.loading)
    return card(
      'Card/Runtime',
      { gap: 12 },
      cardHeader('运行配置'),
      sk('fill', 'Block', 70),
      divider(),
      sk(260),
      sk('fill', 'Block', 60),
      sk(360),
    )
  const unrecognized = S.runtime === 'unrecognized'
  return card(
    'Card/Runtime',
    { gap: 12 },
    cardHeader('运行配置', act('Ghost', '刷新状态')),
    runStatus(),
    unrecognized
      ? Frame(
          { name: 'Recovery', flex: 'col', gap: 8, w: 'fill', h: 'hug' },
          row(
            'Recovery actions',
            { gap: 8, items: 'center', w: 'fill' },
            act('Secondary', '恢复为手动启动'),
            act('Secondary', '恢复为登录后自动启动'),
            spacer(),
            T('恢复前会读取系统真实状态', { size: 'xs', color: 'muted-foreground', name: 'Recovery note' }),
          ),
          note('确认后重写启动配置；不会终止当前服务，也不改变已经发生的登录行为。'),
        )
      : null,
    unrecognized ? null : divider(),
    unrecognized ? null : row(
      'Startup label',
      { gap: 8, items: 'center', w: 'fill' },
      T('启动方式', { size: 'sm', weight: 500, name: 'Startup label' }),
      T('与运行状态分开；切换只影响之后的登录行为', { size: 'xs', color: 'muted-foreground', name: 'Startup note' }),
    ),
    unrecognized ? null : runtimeChoices(width),
    S.runtime === 'switchFailed'
      ? notice('Switch failed', 'danger', '切换失败', '无法写入 ~/Library/LaunchAgents/com.planloom.server.plist（权限被拒绝）。启动方式仍为「手动启动」，未保存任何修改。', [btn('Link', '复制日志目录'), btn('Link', '重试')])
      : null,
    note('「登录后自动启动」不是开机自启，也不在服务异常退出后自动重启。'),
  )
}

// ---------- HTML 只读快照 ----------
function snapshotCard() {
  if (S.loading)
    return card(
      'Card/Snapshot',
      { gap: 12 },
      cardHeader('HTML 只读快照'),
      sk(240),
      row('Skeleton status', { gap: 12, items: 'stretch', w: 'fill' }, sk('fill', 'Block', 84), sk('fill', 'Block', 84)),
      divider(),
      sk(260),
    )
  const failed = S.snapshot === 'failed'
  const residual = S.snapshot === 'residual'
  const generating = S.snapshot === 'generating' || S.snapshot === 'busy'
  if (S.degraded) return unavailableCard('Card/Snapshot', 'HTML 只读快照', '无法读取快照状态：数据库暂时不可用。快照文件不受影响，恢复后会重新读取。')
  return card(
    'Card/Snapshot',
    { gap: 12 },
    cardHeader('HTML 只读快照', generating ? btn('Secondary', '生成中…', 'Loading') : act('Secondary', '手动生成')),
    residual
      ? notice('Snapshot residual', 'warning', '旧快照可能仍包含已永久删除的内容', `永久删除后新快照生成失败（磁盘空间不足），旧快照也无法移除。可以重试；仍然失败时，可以在访达中手动删除 ${paths().snapshot}。你自行复制或备份的快照不会被清理。`, [btn('Link', '重试清理'), btn('Link', '复制路径')])
      : S.snapshot === 'busy'
        ? notice('Snapshot busy', 'info', '另一项快照生成仍在进行', '本次手动生成等待超时，没有开始；这不是生成失败，进行中的生成不受影响。可以稍后刷新状态，或再手动生成。', [btn('Link', '刷新状态')])
        : null,
    pathRow('Snapshot path', '文件', paths().snapshot),
    row(
      'Snapshot status',
      { gap: 12, items: 'stretch', w: 'fill' },
      statusBox('Snapshot success', '最近一次成功', '11月16日 22:41', '覆盖 7 个业务日与之后已有正式计划的日期'),
      failed
        ? statusBox('Snapshot failure', '最近一次失败', '刚刚', '原子替换失败：目标文件系统不支持；业务操作未回滚，修复后可重试', 'danger')
        : residual
          ? statusBox('Snapshot failure', '最近一次失败', '刚刚', '新快照生成失败：磁盘空间不足；旧快照无法移除：文件被占用', 'danger')
          : generating
            ? statusBox('Snapshot generating', '正在生成', '进行中', '完成前快照文件仍是上一次成功生成的版本', 'info')
            : statusBox('Snapshot failure', '最近一次失败', '11月16日 22:39', '写入超时；重试后生成成功，业务操作未回滚', 'warning'),
    ),
    divider(),
    row(
      'Snapshot switch',
      { gap: 12, items: 'center', w: 'fill' },
      Inst('Switch', { Checked: 'True', State: state('Default'), Label: '包含备注与反馈' }),
      T('关闭后重新生成时移除备注与反馈；旧快照按隐私规则处理。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Switch note' }),
    ),
    isOff() ? note('以下为上次读取的数据，可能已过期。', 'warning') : null,
    row(
      'Cloud hint',
      { gap: 6, items: 'start', w: 'fill' },
      Icon(S.cloud ? 'cloud' : 'cloud-off', 14, S.cloud ? 'warning' : 'muted-foreground'),
      T(
        S.cloud
          ? '快照位于 iCloud Drive 中，会随规划空间同步；删除后可能残留云端副本。'
          : '快照位于规划空间内；若规划空间在云同步目录中，快照文件也会被同步，删除后可能残留副本。',
        { size: 'xs', color: S.cloud ? 'warning' : 'muted-foreground', w: 'fill', name: 'Cloud note' },
      ),
    ),
  )
}

// ---------- 规划空间 ----------
function planningSpaceCard() {
  if (S.loading)
    return card(
      'Card/Planning space',
      { gap: 10 },
      cardHeader('规划空间', null, badge('Info', '仅本机')),
      ...[1, 2, 3, 4].map((i) => Frame({ name: `Skeleton path/${i}`, flex: 'col', gap: 4, w: 'fill', h: 'hug' }, sk(80), sk('fill'))),
      divider(),
      sk(320),
    )
  const p = paths()
  return card(
    'Card/Planning space',
    { gap: 10 },
    cardHeader('规划空间', null, badge(S.cloud ? 'Warning' : 'Info', S.cloud ? '云同步目录' : '仅本机')),
    S.cloud
      ? notice('Cloud sync warning', 'warning', '规划空间位于 iCloud Drive', '数据库文件可能因同步冲突损坏，快照文件也会随规划空间同步；建议把规划空间移到本地目录。')
      : null,
    pathRow('Planning space path', '规划空间', p.home),
    pathRow('Database path', '数据库文件', p.db),
    pathRow('Application dir', '应用目录', p.app),
    pathRow('Logs dir', '日志', p.logs),
    divider(),
    S.cloud
      ? null
      : row(
          'Cloud sync',
          { gap: 6, items: 'start', w: 'fill' },
          Icon('cloud-off', 14, 'muted-foreground'),
          T('未检测到云同步目录。若把规划空间放入 iCloud Drive 等目录，数据库文件可能因同步损坏。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Cloud state' }),
        ),
  )
}

// ---------- AI 集成 ----------
function clientStatus(name, label, value, installed, right, tone = 'success') {
  const look = {
    success: ['circle-check', 'success-foreground', 'foreground-soft'],
    warning: ['triangle-alert', 'warning', 'warning'],
    danger: ['circle-x', 'destructive', 'destructive'],
    none: [null, null, 'muted-foreground'],
  }[tone]
  return row(
    name,
    { gap: 6, items: 'center', w: 'fill' },
    look[0]
      ? Icon(look[0], 14, look[1])
      : Frame({ name: 'Empty circle', w: 8, h: 8, rounded: rad('full'), stroke: col('subtle-foreground'), strokeWidth: 1.5 }),
    T(label, { size: 'sm', color: 'muted-foreground', w: 40, name: 'Label' }),
    T(value, { size: 'sm', color: look[2], name: 'Value' }),
    spacer(),
    right ? T(right, { size: 'xs', color: look[1] ?? 'muted-foreground', name: 'Meta' }) : null,
  )
}

function codexCard() {
  const conflict = S.ai === 'conflict'
  const failed = S.ai === 'failed'
  // G31：UNKNOWN（检查失败）与 UNCONFIRMED（安装结果无法确认）不显示为未安装或失败（ticket 52 Q11.7、Q13.3）
  const unknown = S.ai === 'unknown'
  const unconfirmed = S.ai === 'unconfirmed'
  const badgeNode = conflict
    ? badge('Warning', '有冲突')
    : failed
      ? badge('Warning', '安装失败')
      : unknown
        ? badge('Neutral', '状态无法确认')
        : unconfirmed
          ? badge('Warning', '结果待核实')
          : badge('Success', '已安装')
  return Frame(
    { name: 'Client/Codex', flex: 'col', gap: 6, w: 'fill', h: 'hug', p: 10, bg: col('muted'), rounded: rad('md') },
    row(
      'Client header',
      { gap: 8, items: 'center', w: 'fill' },
      T('Codex', { size: 'base', weight: 600, name: 'Client name' }),
      badgeNode,
      spacer(),
      act('Link', conflict ? '处理冲突' : failed ? '重试' : unknown || unconfirmed ? '重新检查' : '重新安装', 'Default', { name: 'Install client' }),
    ),
    conflict
      ? clientStatus('Codex MCP', 'MCP', '冲突：名称已被占用', false, '其他程序', 'warning')
      : failed
        ? clientStatus('Codex MCP', 'MCP', '失败：codex 路径已失效', false, '路径失效', 'danger')
        : unknown
          ? clientStatus('Codex MCP', 'MCP', '无法确认', false, '检查失败', 'none')
          : unconfirmed
            ? clientStatus('Codex MCP', 'MCP', '安装结果无法确认', false, '待核实', 'warning')
            : clientStatus('Codex MCP', 'MCP', '已注册', true, '用户级'),
    unknown ? clientStatus('Codex Skill', 'Skill', '无法确认', false, '检查失败', 'none') : clientStatus('Codex Skill', 'Skill', '3 个已安装', true, '~/.agents/skills/'),
    conflict
      ? T('现有 MCP「planloom」指向 /opt/homebrew/bin/other-mcp；请先移除或改名后重试，安装不会覆盖。', { size: 'xs', color: 'warning', name: 'Client meta', w: 'fill' })
      : failed
        ? T('无法执行 ~/bin/codex（路径已失效）；请重新运行「安装 AI 集成.command」更新路径。', { size: 'xs', color: 'destructive', name: 'Client meta', w: 'fill' })
        : unknown
          ? T('读取 Codex 配置超时，无法确认 MCP 与 Skill 的安装状态；不代表未安装，可以重新检查。', { size: 'xs', color: 'muted-foreground', name: 'Client meta', w: 'fill' })
          : unconfirmed
            ? T('MCP 安装已执行，但重新读取配置未能确认结果；请重新检查。Skill 已安装。', { size: 'xs', color: 'warning', name: 'Client meta', w: 'fill' })
            : T('最近检查 11月17日 09:20 · 验收基线', { size: 'xs', color: 'muted-foreground', name: 'Client meta' }),
  )
}

function claudeCard() {
  return Frame(
    { name: 'Client/Claude Code', flex: 'col', gap: 6, w: 'fill', h: 'hug', p: 10, bg: col('muted'), rounded: rad('md') },
    row(
      'Client header',
      { gap: 8, items: 'center', w: 'fill' },
      T('Claude Code', { size: 'base', weight: 600, name: 'Client name' }),
      badge('Warning', '兼容性未验证'),
      spacer(),
      act('Link', '安装', 'Default', { name: 'Install client' }),
    ),
    clientStatus('Claude MCP', 'MCP', '未安装', false, '用户级', 'none'),
    clientStatus('Claude Skill', 'Skill', '未安装', false, '~/.claude/skills/', 'none'),
    T('保留安装支持，但未参与验收，不显示为已验收。', { size: 'xs', color: 'muted-foreground', name: 'Client meta', w: 'fill' }),
  )
}

function aiCard() {
  if (S.loading)
    return card(
      'Card/AI integrations',
      { gap: 10 },
      cardHeader('AI 集成'),
      sk(320),
      sk('fill', 'Block', 100),
      sk('fill', 'Block', 100),
      sk(300),
    )
  return card(
    'Card/AI integrations',
    { gap: 10 },
    cardHeader('AI 集成', act('Secondary', '一键安装全部')),
    note(isOff() ? '安装到用户级配置；安装前检查已有配置，同名 MCP 或 Skill 指向其他程序时拒绝覆盖。服务不可用，安装已暂停。' : '安装到用户级配置；安装前检查已有配置，同名 MCP 或 Skill 指向其他程序时拒绝覆盖。'),
    S.ai === 'conflict'
      ? notice('AI conflict', 'warning', '检测到 1 个冲突', 'MCP 名称「planloom」已被其他程序占用。安装不会覆盖现有配置，其他可安装项不受影响。')
      : S.ai === 'failed'
        ? notice('AI failed', 'danger', '安装未完成', '无法执行 codex mcp add（codex 路径已失效）。未覆盖任何现有配置，Skill 安装不受影响。')
        : S.ai === 'unconfirmed'
          ? notice('AI unconfirmed', 'warning', '安装结果无法确认', 'Codex MCP 的安装已执行，但无法确认是否生效，不按成功或失败处理；其他项按实际结果显示。重新检查后以真实配置为准。')
          : null,
    codexCard(),
    claudeCard(),
    row(
      'Command hint',
      { gap: 6, items: 'start', w: 'fill' },
      Icon('terminal', 14, 'muted-foreground'),
      T('安装包内另有可双击的「安装 AI 集成.command」，与页面共用同一套安装逻辑。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Command note' }),
    ),
  )
}

// ---------- 业务日界修改弹窗 ----------
function formField(label, ...kids) {
  return Frame({ name: `Field/${label}`, flex: 'col', gap: 6, w: 'fill', h: 'hug' }, T(label, { size: 'sm', weight: 500, color: 'foreground-soft', name: 'Label' }), ...kids)
}

function previewRow(name, label, value, valueColor = 'foreground') {
  return row(
    name,
    { gap: 8, items: 'center', w: 'fill' },
    T(label, { size: 'xs', color: 'muted-foreground', w: 72, name: 'Label' }),
    T(value, { size: 'sm', color: valueColor, name: 'Value', w: 'fill' }),
  )
}

// G30：日界下拉只列整点 00:00–23:00（ticket 52 Q9、Q17）；展开时显示 8 项、其余滚动，标出当前值。
// 列表画在弹窗最上层（弹窗的最后一个子节点，绝对定位），左缘对齐日界字段，上缘在字段下方 4px：内边距 20 + 标题行 28 + 间距 16 + 标签 20 + 6 + 输入框 32 = 122
const OPTION_H = 32
const OPTIONS_TOP = 122 + 4
const BOUNDARY_FIELD_W = (640 - 40 - 16) / 2
function boundaryOptions() {
  const items = Array.from({ length: 8 }, (_, h) => `0${h}:00`)
  return Frame(
    { name: 'Popover/日界选项', position: 'absolute', x: 20, y: OPTIONS_TOP, flex: 'row', gap: 0, w: BOUNDARY_FIELD_W, h: 8 + 8 * OPTION_H, p: 4, bg: col('card'), stroke: col('border'), rounded: rad('md'), overflow: 'hidden' },
    Frame(
      { name: 'Options', flex: 'col', gap: 0, w: 'fill', h: 'hug' },
      items.map((t) => Inst('Menu/Option', { Kind: 'Single', Checked: t === '02:00' ? 'True' : 'False', State: t === '03:00' ? 'Hover' : 'Default', Label: t === '04:00' ? '04:00（当前）' : t, w: 'fill' })),
    ),
    Frame({ name: 'Scrollbar', flex: 'col', w: 4, h: 'fill', pl: 0 }, Frame({ name: 'Thumb', w: 4, h: 80, rounded: rad('full'), bg: col('border') })),
  )
}

function boundaryDialog(blocked = false, open = false) {
  const fieldError = blocked ? 'Error' : open ? 'Focus' : 'Default'
  const boundaryField = formField('日界', Inst('Field/Input', { Kind: 'Select', State: fieldError, Value: '02:00', w: 'fill' }))
  const body = [
    row(
      'Config fields',
      { gap: 16, items: 'start', w: 'fill' },
      boundaryField,
      formField('业务时区', Inst('Field/Input', { Kind: 'Select', State: 'Default', Value: 'Asia/Shanghai（UTC+08:00）', w: 'fill' })),
    ),
    divider(),
    T('生效预览', { size: 'sm', weight: 600, name: 'Preview label' }),
    Frame(
      { name: 'Effective preview', flex: 'col', gap: 6, w: 'fill', h: 'hug', p: 12, bg: col('muted'), rounded: rad('md') },
      row(
        'Config change',
        { gap: 8, items: 'center', w: 'fill' },
        T('当前', { size: 'xs', color: 'muted-foreground', name: 'Current label' }),
        T('04:00 · Asia/Shanghai', { size: 'sm', color: 'muted-foreground', name: 'Current config' }),
        Icon('arrow-right', 14, 'muted-foreground'),
        T('修改后', { size: 'xs', color: 'muted-foreground', name: 'New label' }),
        T('02:00 · Asia/Shanghai', { size: 'sm', weight: 500, name: 'New config' }),
      ),
      previewRow('Effective date', '生效日期', blocked ? '无法确定（需先修正衔接问题）' : '11月18日（周三）'),
      previewRow('Transition day', '过渡日', blocked ? '—' : '11月18日 04:00 – 11月19日 02:00 · 22 小时'),
    ),
    blocked
      ? notice('Boundary blocked', 'danger', '无法安全衔接，不能保存', '11月17日 22:00–23:00 的作息例外在新日界下不能完整覆盖，产生 1 小时缺口。请先修正该例外，或改用其他日界。')
      : notice('Boundary impact', 'warning', '生效日期延后', '11月17日已有正式计划，因此从 11月18日 生效；已有计划与执行记录不变，11月18日 02:00–04:00 的作息例外将按新日界重新解析。'),
    T('确认后会写入配置并保留生效历史；修改只影响生效日期及之后的业务日，不能撤销。', { size: 'xs', color: 'muted-foreground', name: 'Dialog note', w: 'fill' }),
  ]
  const d = dialog('修改业务日界与业务时区', body, [btn('Secondary', '取消'), btn('Primary', '确认修改', blocked ? 'Disabled' : 'Default')], 640)
  return open ? `${d.slice(0, -'</Frame>'.length)}${boundaryOptions()}</Frame>` : d
}

// ---------- 页面 ----------
function pageHeader() {
  return row(
    'Page header',
    { gap: 16, pl: 4, items: 'end' },
    Frame(
      { name: 'Title', flex: 'col', gap: 4, w: 'fill', h: 'hug' },
      T('设置', { size: '3xl', weight: 600, name: 'Page title' }),
      S.loading
        ? sk(720)
        : T('规划空间与本地服务的配置。业务日界、业务时区与启动方式的修改会展示影响与生效范围；AI 集成安装会修改用户级配置。', { size: 'sm', color: 'muted-foreground', name: 'Page note' }),
    ),
  )
}

// st：loading、offline、connection、runtime、snapshot、ai、cloud、banner、overlay、toast
export function settings({ width, height, name, st = {} }) {
  S = st
  const mainW = width - 528
  const banner =
    st.banner ??
    (isOff()
      ? alert('Danger', '无法连接本地服务。以下配置可能已过期；修改、生成与安装已暂停，连接恢复后会重新读取。')
      : st.degraded
        ? alert('Warning', '服务异常：本地服务在运行，但数据库暂时不可用。依赖数据库的配置无法读取与修改；运行配置与 AI 集成仍可使用。')
        : null)
  const page = Frame(
    { name, flex: 'col', w: width, h: height ?? 'hug', bg: col('background'), overflow: height ? 'hidden' : undefined },
    Inst('Shell/TopBar', { Page: 'settings', Connection: st.connection ?? (isOff() ? 'Unavailable' : st.degraded ? 'Error' : 'Connected'), GoalCount: 'Shown', w: 'fill' }),
    Frame(
      { name: 'Body', flex: 'col', gap: 16, w: 'fill', h: 'hug', px: 32, pt: 12, pb: 24 },
      pageHeader(),
      banner,
      Frame(
        { name: 'Workspace', flex: 'row', items: 'start', gap: 24, w: 'fill', h: 'hug' },
        Frame({ name: 'Main column', flex: 'col', gap: 16, w: mainW, h: 'hug' }, businessDayCard(), runtimeCard(width), snapshotCard()),
        Frame({ name: 'Aside', flex: 'col', gap: 16, w: 440, h: 'hug' }, planningSpaceCard(), aiCard()),
      ),
    ),
    st.toast ? Frame({ name: 'Toast layer', position: 'absolute', x: 0, y: 64, w: width, h: 40, flex: 'row', justify: 'center' }, st.toast) : null,
    st.overlay ? overlay(width, height, st.overlay) : null,
  )
  S = {}
  return page
}

export const SETTINGS_ARTBOARDS = [
  { name: 'settings / 1440×900', width: 1440, x: 0, y: 0, jsx: () => settings({ width: 1440, height: 900, name: 'settings / 1440×900' }) },
  { name: 'settings / 1366×768', width: 1366, x: 1600, y: 0, jsx: () => settings({ width: 1366, height: 768, name: 'settings / 1366×768' }) },
  { name: 'settings / 1366 / 全高', width: 1366, x: 3126, y: 0, jsx: () => settings({ width: 1366, name: 'settings / 1366 / 全高' }) },
]

// 变体排布在默认画板下方；默认全高 1033，变体从 1400 开始，避免画板互相覆盖。
const VARIANT_LIST = [
  ['业务日界修改预览', { overlay: { kind: 'dialog', content: boundaryDialog() } }],
  ['业务日界修改无法衔接', { overlay: { kind: 'dialog', content: boundaryDialog(true) } }],
  ['启动配置无法识别', { runtime: 'unrecognized' }],
  ['运行中（非受管进程）', { runtime: 'unmanaged' }],
  ['启动方式切换失败', { runtime: 'switchFailed' }],
  ['快照生成失败', { snapshot: 'failed' }],
  ['快照残留警告', { snapshot: 'residual' }],
  ['AI 集成冲突', { ai: 'conflict' }],
  ['AI 集成安装失败', { ai: 'failed' }],
  ['规划空间位于云同步目录', { cloud: true }],
  ['加载中', { loading: true }],
  ['服务不可用', { offline: true }],
  // 设计缺口补画（ticket 54 批次 1）
  ['业务日界修改 日界下拉', { overlay: { kind: 'dialog', content: boundaryDialog(false, true) } }],
  ['业务日界已安排修改', { boundary: 'scheduled' }],
  ['服务异常', { degraded: true }],
  ['AI 集成状态无法确认', { ai: 'unknown' }],
  ['AI 集成安装结果待核实', { ai: 'unconfirmed' }],
  ['快照生成中', { snapshot: 'generating' }],
  ['快照手动生成等待超时', { snapshot: 'busy' }],
]

const VY = 1400
export const SETTINGS_VARIANTS = VARIANT_LIST.map(([name, st], i) => {
  const full = `settings / 变体 / ${name}`
  return {
    name: full,
    width: W,
    x: (i % 4) * (W + 160),
    y: VY + Math.floor(i / 4) * (H + 200),
    jsx: () => settings({ width: W, height: H, name: full, st }),
  }
})
