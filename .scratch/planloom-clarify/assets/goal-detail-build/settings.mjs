// 设置分类与既有五个读取区一一对应；数据与快照包含两个独立读取区。
import { Frame, T, Inst, Icon, col, rad, hex } from './lib.mjs'
import { card, row, spacer, divider, btn, badge, alert, overlay, dialog } from './page.mjs'
import { confirmDialog, fact } from './variants.mjs'

const CATEGORIES = [
  ['business', '业务日期'],
  ['runtime', '本地服务'],
  ['data', '数据与快照'],
  ['ai', 'AI 集成'],
]
export const SETTINGS_NAV_WIDTH = 208
export const SETTINGS_CONTENT_WIDTH = 1120
export const SETTINGS_GAP = 40
const PANEL_WIDTH = SETTINGS_CONTENT_WIDTH - SETTINGS_NAV_WIDTH - SETTINGS_GAP
const SPACE = {
  home: '~/Planloom',
  app: '~/Library/Application Support/Planloom/',
  logs: '~/Library/Logs/Planloom/',
  snapshot: '~/Planloom/snapshot/planloom-snapshot.html',
}
const CLOUD_HOME = '~/Library/Mobile Documents/com~apple~CloudDocs/Planloom'
const muted = (text) => T(text, { size: 'sm', color: 'muted-foreground', w: 'fill', name: 'Detail' })
const action = (st, variant, label, props) => btn(variant, label, st.offline ? 'Disabled' : 'Default', props)
const disclosure = (label, expanded) =>
  Inst('Disclosure', { Label: expanded ? `收起${label}` : `查看${label}`, State: expanded ? 'Expanded' : 'Collapsed', w: 'hug' })
const LOADING_ROWS = {
  business: [52, 52, 52, 52],
  runtime: [52, 52, 52],
  space: [52, 52],
  snapshot: [52, 52, 78, 52],
  ai: [52, 52, 78],
}

function setting(name, label, value, control, detail) {
  return Frame(
    { name, flex: 'col', gap: 6, py: 10, w: 'fill', h: 'hug' },
    row(
      'Setting row',
      { gap: 12, items: 'center', minH: 32 },
      T(label, { size: 'base', weight: 500, w: 124, name: 'Label' }),
      typeof value === 'string' ? T(value, { size: 'base', w: 'fill', name: 'Value' }) : value?.content ?? spacer(),
      control,
    ),
    detail,
  )
}

function pathRow(label, value) {
  return setting(`Path/${label}`, label, value, btn('Link', '复制', 'Default', { name: `复制${label}` }))
}

function section(name, title, rows) {
  return card(
    name, { gap: 0, px: 24, py: 12 },
    title ? row('Section header', { minH: 40 }, T(title, { size: 'lg', weight: 600 })) : null,
    rows.flatMap((item, index) => index > 0 ? [divider(), item] : [item]),
  )
}

function readState(name, title, st, key, message) {
  if (st.offline && st.noCache) return section(name, title, [notice('No cached data', 'info', null, '恢复连接后读取。')])
  if (st.loading || st.loadingRead === key) {
    return section(name, title, LOADING_ROWS[key].map((h, i) =>
      row(`Skeleton row ${i + 1}`, { gap: 28, h }, Inst('Skeleton', { Shape: 'Line', w: 96 }), Inst('Skeleton', { Shape: 'Line', w: 192 + i * 28 })),
    ))
  }
  const databaseUnavailable = st.degraded && (key === 'business' || key === 'snapshot')
  if (st.failedRead === key || databaseUnavailable) {
    return section(name, title, [
      notice('Read failed', 'danger', null, databaseUnavailable ? `数据库暂时不可用，${message}` : message, [action(st, 'Link', '重试')]),
    ])
  }
  return null
}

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

// 配置历史（G24）：BusinessDaySettingsVO.history 按生效日期升序，含当前与待生效配置；每项只有日界、时区与生效日期，
// 区间终点由下一项推出，标记只区分当前与待生效。历史非整点配置照常显示（ticket 52 Q17）。界面按时间倒序列出
const BOUNDARY_HISTORY = [
  ['02:00 · Asia/Shanghai', '11月18日 起', '待生效'],
  ['04:00 · Asia/Shanghai', '11月10日 – 11月17日', '当前'],
  ['03:30 · Asia/Shanghai', '10月1日 – 11月9日'],
  ['04:00 · Asia/Shanghai', '9月20日 – 9月30日'],
]

function boundaryHistory(scheduled) {
  return Frame(
    { name: 'Config history', flex: 'col', gap: 6, w: 'fill', h: 'hug' },
    ...BOUNDARY_HISTORY.filter(([, , tag]) => scheduled || tag !== '待生效').map(([config, range, tag]) =>
      row(
        `History/${range}`,
        { gap: 8, items: 'center', w: 'fill' },
        T(config, { size: 'sm', color: 'foreground-soft', w: 180, name: 'Config' }),
        T(!scheduled && tag === '当前' ? '11月10日 起' : range, { size: 'sm', color: 'muted-foreground', name: 'Range' }),
        tag ? badge(tag === '待生效' ? 'Info' : 'Neutral', tag) : null,
      ),
    ),
  )
}


function businessPanel(st) {
  const read = readState('Panel/Business day', null, st, 'business', '无法读取业务日期设置。')
  if (read) return read
  const scheduled = st.boundary === 'scheduled'
  return section('Panel/Business day', null, [
    setting('Day boundary', '日界', '04:00', btn('Secondary', '修改日界与时区', st.offline || scheduled ? 'Disabled' : 'Default')),
    setting('Business time zone', '业务时区', 'Asia/Shanghai（UTC+08:00）'),
    setting('Business day interval', '当前业务日', '11月16日 04:00 – 11月17日 04:00'),
    scheduled ? notice('Scheduled change', 'info', '11月18日起改为 02:00 · Asia/Shanghai', '生效后可再次修改。已安排的修改无法撤销。') : null,
    setting('Configuration history', '生效日期', '11月10日', disclosure('配置历史', st.history)),
    st.history ? boundaryHistory(scheduled) : null,
  ].filter(Boolean))
}

function restoreLaunchMode(target) {
  return confirmDialog({
    title: `恢复为${target}？`,
    body: [fact('启动方式', target), muted('确认后按所选方式重写系统启动配置。当前服务继续运行。')],
    actions: [btn('Secondary', '取消', 'Focus'), btn('Primary', '确认恢复')],
  })
}

function runtimePanel(st) {
  const read = readState('Panel/Runtime', null, st, 'runtime', '无法读取运行配置。')
  if (read) return read
  const unrecognized = st.runtime === 'unrecognized'
  const unmanaged = st.runtime === 'unmanaged'
  const unconfirmed = st.runtime === 'unconfirmed'
  const runStatus = st.offline ? badge('Neutral', '无法确认') : badge(unmanaged ? 'Warning' : 'Success', unmanaged ? '运行中（非受管进程）' : '运行中')
  return section('Panel/Runtime', null, [
    setting('Run status', '运行状态', { content: row('Status value', { gap: 8, w: 'fill' }, runStatus) }, action(st, 'Ghost', '刷新状态')),
    disclosure('服务详情', st.runtimeDetails),
    st.runtimeDetails ? Frame(
      { name: 'Runtime details', flex: 'col', w: 'fill', h: 'hug', bg: col('muted'), rounded: rad('md'), px: 16 },
      setting('Runtime check', '最近检查', '11月17日 09:15'),
      setting('Service URL', '服务地址', 'http://127.0.0.1:7810'),
      setting('Process origin', '进程来源', unmanaged ? '直接启动 · planloom stop 无法终止此进程' : 'launchd'),
      setting('Start time', '最近启动', '11月17日 09:12'),
      setting('Last graceful stop', '上次正常停止', '11月16日 22:41'),
      unmanaged ? setting('Last exit', '退出原因', '未知') : null,
      pathRow('日志目录', SPACE.logs),
    ) : null,
    unrecognized
      ? Frame(
          { name: 'Startup recovery', flex: 'col', gap: 8, py: 10, w: 'fill', h: 'hug' },
          setting('Launch mode', '启动方式', { content: badge('Warning', '启动配置无法识别') }),
          notice('Unrecognized startup', 'warning', null, '启动配置无法解析，或与 launchd 状态不符。恢复前会重新读取系统状态，恢复时当前服务继续运行。'),
          row('Recovery actions', { gap: 8 }, action(st, 'Secondary', '恢复为手动启动'), action(st, 'Secondary', '恢复为登录后自动启动')),
        )
      : Frame(
          { name: 'Launch settings', flex: 'col', gap: 8, w: 'fill', h: 'hug' },
          setting('Launch mode', '启动方式',
            unconfirmed ? { content: row('Launch mode value', {}, badge('Warning', '结果待核实')) } : st.offline ? '手动启动（上次读取）' : '手动启动',
            btn('Secondary', st.changeMode ? '收起选项' : '更改启动方式', st.offline || unconfirmed ? 'Disabled' : 'Default')),
          st.changeMode
            ? row(
                'Launch choices', { gap: 12, items: 'stretch', pb: 8 },
                Inst('Choice', { Checked: 'True', Label: '手动启动', Meta: '需要时用 planloom start 启动', w: (PANEL_WIDTH - 48 - 12) / 2 }),
                Inst('Choice', { Checked: 'False', Label: '登录后自动启动', Meta: '登录 macOS 后启动；异常退出后需手动重启', w: (PANEL_WIDTH - 48 - 12) / 2 }),
              )
            : null,
          st.changeMode ? muted('切换只影响以后的登录，当前服务继续运行。') : null,
          st.runtime === 'switchFailed'
            ? notice('Switch failed', 'danger', '启动方式切换失败', '写入 ~/Library/LaunchAgents/com.planloom.server.plist 时权限被拒绝。已重新读取实际启动方式。', [btn('Link', '复制日志目录'), action(st, 'Link', '重试')])
            : unconfirmed
              ? notice('Switch result unconfirmed', 'warning', null, '切换请求结束后无法确认启动方式，请先刷新状态。', [action(st, 'Link', '刷新状态')])
              : null,
        ),
  ].filter(Boolean))
}

function planningSpaceSection(st) {
  const read = readState('Panel/Planning space', '规划空间', st, 'space', '无法读取规划空间。')
  if (read) return read
  const home = st.home ?? (st.cloud ? CLOUD_HOME : SPACE.home)
  return section('Panel/Planning space', '规划空间', [
    pathRow('位置', home),
    st.cloud
      ? notice('Cloud sync warning', 'warning', '规划空间位于 iCloud Drive', '同步冲突可能损坏数据库。快照也会随目录同步，删除后仍可能有云端副本。')
      : null,
    disclosure('本地路径', st.spaceDetails),
    st.spaceDetails ? Frame(
      { name: 'Space path details', flex: 'col', w: 'fill', h: 'hug', bg: col('muted'), rounded: rad('md'), px: 16 },
      setting('Cloud detection', '云同步检测', st.cloud ? '位于 iCloud Drive' : '未检测到已知同步目录'),
      pathRow('数据库文件', `${home}/planloom.db`),
      pathRow('应用目录', SPACE.app),
      pathRow('日志目录', SPACE.logs),
    ) : null,
  ].filter(Boolean))
}

function snapshotSection(st) {
  const read = readState('Panel/Snapshot', 'HTML 只读快照', st, 'snapshot', '无法读取快照状态。')
  if (read) return read
  const kind = st.snapshot
  const empty = kind === 'empty'
  const busy = kind === 'busy'
  const generating = kind === 'generating'
  const removed = kind === 'removed'
  const notesResidual = kind === 'notesResidual'
  const stale = kind === 'stale'
  const unconfirmed = kind === 'unconfirmed' || stale
  const failed = kind === 'failed' || kind === 'residual' || notesResidual || removed
  const path = st.cloud || st.home ? `${st.home ?? CLOUD_HOME}/snapshot/planloom-snapshot.html` : SPACE.snapshot
  const status = empty ? badge('Neutral', '尚未生成')
    : unconfirmed ? badge('Warning', '清理结果待核实')
    : busy || generating ? badge('Info', '生成中')
      : failed ? badge('Warning', '生成失败') : badge('Success', '已生成')
  return section('Panel/Snapshot', 'HTML 只读快照', [
    setting('Snapshot state', '快照状态', { content: row('Snapshot status', { gap: 8, w: 'fill' }, status,
      empty || unconfirmed ? null : T(failed || busy || generating ? '最近成功于 11月16日 22:41' : '11月16日 22:41', { size: 'sm', color: 'muted-foreground' })) },
      busy || generating || unconfirmed ? btn('Secondary', '手动生成', 'Disabled') : action(st, 'Secondary', '手动生成')),
    notesResidual
      ? notice('Excluded notes residue', 'warning', '备注与反馈已关闭，旧文件仍可能含有私人内容', '旧快照未能移除，可能含备注及已删除的记录。复制下方路径后可手动删除；自行备份的文件需另行处理。', [action(st, 'Link', '重试清理')])
      : removed
        ? notice('Snapshot removed', 'info', '备注与反馈已关闭，旧文件已移除', '新快照生成失败。修复磁盘问题后可手动生成。')
      : stale
        ? notice('Excluded notes unverified', 'warning', '备注与反馈已关闭，旧文件状态待核实', '刷新快照状态后再决定是否清理。', [action(st, 'Link', '刷新状态')])
      : kind === 'residual'
      ? notice('Snapshot residual', 'warning', '旧快照可能仍包含已永久删除的内容', '磁盘空间不足，新快照生成失败。旧文件被占用，未能移除。可重试清理，或复制下方文件路径后在访达手动删除。自行备份的快照需另行清理。', [action(st, 'Link', '重试清理')])
      : unconfirmed
        ? notice('Snapshot cleanup unconfirmed', 'warning', null, '永久删除已完成。刷新快照状态后再决定是否需要清理旧文件。', [action(st, 'Link', '刷新状态')])
      : busy
        ? notice('Snapshot busy', 'info', '等待超时，本次生成未开始', '另一项生成仍在进行。', [action(st, 'Link', '刷新状态')])
        : generating
          ? muted('生成完成前，现有文件仍为上一次生成的版本。')
          : failed
            ? notice('Snapshot failure', 'danger', null, '目标文件系统不支持原子替换。业务修改已保存，修复文件系统后可重试。')
            : null,
    pathRow(empty || removed ? '生成位置' : '快照文件', path),
    setting('Snapshot privacy', '快照内容', null,
      Inst('Switch', { Checked: st.includeNotes === false ? 'False' : 'True', State: st.offline || unconfirmed ? 'Disabled' : 'Default', Label: '包含备注与反馈' }),
      muted(st.includeNotes === false ? '新快照排除备注与反馈。任务名称等文本仍可能含私人信息。' : '关闭后将尝试重新生成快照，移除备注与反馈。')),
    empty ? null : setting('Snapshot activity', '生成记录', null, disclosure('生成记录', st.snapshotDetails)),
    st.snapshotDetails ? Frame(
      { name: 'Snapshot activity details', flex: 'col', w: 'fill', h: 'hug', bg: col('muted'), rounded: rad('md'), px: 16 },
      setting('Snapshot window', '包含日期', '生成时业务日期、之前 6 天，以及之后已有正式计划的业务日期'),
      setting('Last success', '最近一次成功', '11月16日 22:41'),
      setting('Last failure', '最近一次失败', kind === 'residual' ? '刚刚 · 磁盘空间不足' : failed ? '刚刚 · 原子替换失败' : '11月16日 22:39 · 写入超时，重试后已生成'),
    ) : null,
  ].filter(Boolean))
}

function aiPanel(st) {
  const read = readState('Panel/AI integrations', null, st, 'ai', '无法读取客户端安装状态。')
  if (read) return read
  const example = {
    conflict: ['Warning', '有冲突', '处理冲突', '名称冲突', '「planloom」指向 /opt/homebrew/bin/other-mcp。请在客户端配置中移除或改名后重试。'],
    failed: ['Danger', '部分安装失败', '重试', '安装失败', '无法执行 ~/bin/codex。请运行安装包内的「安装 AI 集成.command」更新路径。'],
    unknown: ['Neutral', '状态无法确认', '重新检查', '无法确认', '读取 Codex 配置超时。'],
    unconfirmed: ['Warning', '结果待核实', '重新检查', '结果待核实', '安装已执行，重新读取配置时未能确认结果。'],
    installed: ['Success', '已安装', '重新安装', '已注册', null],
  }[st.ai ?? 'installed']
  const [tone, summary, verb, mcpStatus, detail] = example
  const codexOpen = st.aiDetails === 'codex'
  const claudeOpen = st.aiDetails === 'claude'
  return section('Panel/AI integrations', null, [
    st.bulkResult ? notice('Bulk install results', 'warning', '安装结果 · 3 项成功，1 项冲突',
      'Codex MCP：名称冲突。Codex Skill、Claude Code MCP 和 Claude Code Skill 已安装。展开 Codex 详情查看占用目标。') : null,
    setting('Codex client', 'Codex', { content: row('Client state', { gap: 8, w: 'fill' }, badge(tone, summary)) },
      row('Client actions', { gap: 12, w: 'hug' }, disclosure('详情', codexOpen), action(st, 'Secondary', verb, { name: `${verb} Codex 集成` }))),
    codexOpen ? Frame(
      { name: 'Codex details', flex: 'col', w: 'fill', h: 'hug', px: 16, bg: col('muted'), rounded: rad('md') },
      setting('Codex check', '最近检查', '11月17日 09:15'),
      setting('Codex MCP', 'MCP', `${mcpStatus} · 用户级配置`, null,
        detail ? notice('MCP result detail', tone === 'Danger' ? 'danger' : tone === 'Warning' ? 'warning' : 'info', null, detail) : null),
      setting('Codex Skill', 'Skill', st.ai === 'unknown' ? '无法确认' : '已安装 3 个'),
      pathRow('程序路径', st.ai === 'failed' ? '~/bin/codex' : '/opt/homebrew/bin/codex'),
      pathRow('Skill 目录', '~/.agents/skills/'),
    ) : null,
    setting('Claude Code client', 'Claude Code',
      { content: row('Client state', { gap: 8, w: 'fill' }, badge(st.bulkResult ? 'Success' : 'Neutral', st.bulkResult ? '已安装' : '未安装'), badge('Warning', '兼容性未验证')) },
      row('Client actions', { gap: 12, w: 'hug' }, disclosure('详情', claudeOpen),
        action(st, 'Secondary', st.bulkResult ? '重新安装' : '安装', { name: st.bulkResult ? '重新安装 Claude Code 集成' : '安装 Claude Code 集成' }))),
    claudeOpen ? Frame(
      { name: 'Claude Code details', flex: 'col', w: 'fill', h: 'hug', px: 16, bg: col('muted'), rounded: rad('md') },
      setting('Claude check', '最近检查', '11月17日 09:15'),
      setting('Claude Code MCP', 'MCP', st.bulkResult ? '已注册 · 用户级配置' : '未注册 · 用户级配置'),
      setting('Claude Code Skill', 'Skill', st.bulkResult ? '已安装 3 个' : '未安装'),
      pathRow('程序路径', '/opt/homebrew/bin/claude'),
      pathRow('Skill 目录', '~/.claude/skills/'),
    ) : null,
    setting('Install all clients', '安装范围', '两个客户端的 MCP 与 Skill', action(st, 'Secondary', '安装全部'),
      muted('安装到用户级配置，跳过指向其他程序的同名项。也可运行安装包内的「安装 AI 集成.command」。')),
  ].filter(Boolean))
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

function categoryNav(selected, focus) {
  return Frame(
    { name: 'Settings navigation', flex: 'col', w: SETTINGS_NAV_WIDTH, h: 'hug', gap: 4 },
    CATEGORIES.map(([key, label]) => {
      const active = selected === key
      return row(
        `Category/${key}`,
        {
          h: 40, gap: 8, px: 12, rounded: rad('md'), bg: active ? col('accent') : undefined,
          strokes: focus === key ? [{ color: hex('ring'), weight: 2, align: 'outside' }] : undefined,
        },
        T(label, { size: 'base', w: 'fill', weight: active ? 600 : 400, color: active ? 'accent-foreground' : 'foreground-soft' }),
        active ? Icon('chevron-right', 16, 'accent-foreground') : null,
      )
    }),
  )
}

export function settings({ width, height, name, st = {} }) {
  const category = st.category ?? 'business'
  const label = CATEGORIES.find(([key]) => key === category)[1]
  const banner = st.offline
    ? alert('Danger', st.noCache ? '无法连接本地服务，尚无已读取的设置。' : '无法连接本地服务。当前值来自上次读取，暂不能修改。')
    : st.degraded
      ? alert('Warning', '数据库暂时不可用，依赖数据库的设置无法读取或修改。')
      : null
  const panel = {
    business: businessPanel,
    runtime: runtimePanel,
    data: (state) => [planningSpaceSection(state), snapshotSection(state)],
    ai: aiPanel,
  }[category](st)
  return Frame(
    { name, flex: 'col', w: width, h: height ?? 'hug', bg: col('background'), overflow: height ? 'hidden' : undefined },
    Inst('Shell/TopBar', { Page: 'settings', Connection: st.offline ? 'Unavailable' : st.degraded ? 'Error' : 'Connected', GoalCount: 'Shown', w: 'fill' }),
    Frame(
      { name: 'Body', flex: 'col', items: 'center', w: 'fill', h: 'hug', pt: 32, pb: 32 },
      Frame(
        { name: 'Settings workspace', flex: 'col', gap: 20, w: SETTINGS_CONTENT_WIDTH, h: 'hug' },
        Frame({ name: 'Page header', flex: 'row', items: 'center', w: 'fill', h: 'hug' },
          T('设置', { size: '3xl', weight: 600, name: 'Page title' })),
        banner,
        row(
          'Category layout',
          { items: 'start', gap: SETTINGS_GAP },
          categoryNav(category, st.focus),
          Frame(
            { name: `Settings panel/${category}`, flex: 'col', gap: 12, w: PANEL_WIDTH, h: 'hug' },
            T(label, { size: 'xl', weight: 600, name: 'Category title' }),
            panel,
          ),
        ),
      ),
    ),
    st.overlay ? overlay(width, height, st.overlay) : null,
  )
}

const VIEWPORTS = [[1440, 900], [1366, 768]]
function boards(label, st, index) {
  return VIEWPORTS.map(([width, height], i) => {
    const name = label ? `settings / 变体 / ${label}${i ? ' / 1366×768' : ''}` : `settings / ${width}×${height}`
    return {
      name, width, category: st.category ?? 'business',
      x: (index % 2) * 3200 + 1600 * i,
      y: Math.floor(index / 2) * 1100,
      jsx: () => settings({ width, height, name, st }),
    }
  })
}

const FULL_HEIGHT_NAME = 'settings / 1366 / 全高'
export const SETTINGS_ARTBOARDS = [
  ...boards(null, {}, 0),
  { name: FULL_HEIGHT_NAME, width: 1366, category: 'business', x: 3200, y: 0, jsx: () => settings({ width: 1366, name: FULL_HEIGHT_NAME }) },
]

const VARIANTS = [
  ['本地服务', { category: 'runtime' }],
  ['数据与快照', { category: 'data' }],
  ['AI 集成', { category: 'ai' }],
  ['分类键盘焦点', { category: 'data', focus: 'ai' }],
  ['配置历史已展开', { history: true }],
  ['业务日界修改预览', { overlay: { kind: 'dialog', content: boundaryDialog() } }],
  ['业务日界修改无法衔接', { overlay: { kind: 'dialog', content: boundaryDialog(true) } }],
  ['业务日界修改 日界下拉', { overlay: { kind: 'dialog', content: boundaryDialog(false, true) } }],
  ['业务日界已安排修改', { boundary: 'scheduled', history: true }],
  ['服务详情与启动方式', { category: 'runtime', runtimeDetails: true, changeMode: true }],
  ['启动配置无法识别', { category: 'runtime', runtime: 'unrecognized' }],
  ['运行中（非受管进程）', { category: 'runtime', runtime: 'unmanaged', runtimeDetails: true }],
  ['启动方式切换失败', { category: 'runtime', runtime: 'switchFailed' }],
  ['启动方式切换结果待核实', { category: 'runtime', runtime: 'unconfirmed' }],
  ['生成记录已展开', { category: 'data', snapshotDetails: true }],
  ['尚未生成快照', { category: 'data', snapshot: 'empty' }],
  ['快照生成失败', { category: 'data', snapshot: 'failed' }],
  ['快照残留警告', { category: 'data', snapshot: 'residual' }],
  ['快照清理结果待核实', { category: 'data', snapshot: 'unconfirmed' }],
  ['快照生成中', { category: 'data', snapshot: 'generating' }],
  ['快照手动生成等待超时', { category: 'data', snapshot: 'busy' }],
  ['规划空间位于云同步目录', { category: 'data', cloud: true, spaceDetails: true }],
  ['AI 集成详情', { category: 'ai', aiDetails: 'claude' }],
  ['AI 集成冲突', { category: 'ai', ai: 'conflict', aiDetails: 'codex' }],
  ['AI 集成安装失败', { category: 'ai', ai: 'failed', aiDetails: 'codex' }],
  ['批量安装部分成功', { category: 'ai', ai: 'conflict', bulkResult: true }],
  ['AI 集成状态无法确认', { category: 'ai', ai: 'unknown', aiDetails: 'codex' }],
  ['AI 集成安装结果待核实', { category: 'ai', ai: 'unconfirmed', aiDetails: 'codex' }],
  ['加载中', { loading: true }],
  ['本地服务加载中', { category: 'runtime', loadingRead: 'runtime' }],
  ['规划空间加载中', { category: 'data', loadingRead: 'space' }],
  ['快照加载中', { category: 'data', loadingRead: 'snapshot' }],
  ['AI 集成加载中', { category: 'ai', loadingRead: 'ai' }],
  ['业务日期读取失败', { failedRead: 'business' }],
  ['本地服务读取失败', { category: 'runtime', failedRead: 'runtime' }],
  ['规划空间读取失败', { category: 'data', failedRead: 'space' }],
  ['快照读取失败', { category: 'data', failedRead: 'snapshot' }],
  ['AI 集成读取失败', { category: 'ai', failedRead: 'ai' }],
  ['服务不可用', { offline: true }],
  ['服务不可用 本地服务', { category: 'runtime', offline: true }],
  ['服务不可用 数据与快照', { category: 'data', offline: true }],
  ['服务不可用 AI 集成', { category: 'ai', offline: true }],
  ['服务异常', { degraded: true }],
  ['服务异常 本地服务', { category: 'runtime', degraded: true }],
  ['服务异常 数据与快照', { category: 'data', degraded: true }],
  ['服务异常 AI 集成', { category: 'ai', degraded: true }],
  ...['手动启动', '登录后自动启动'].map((target) => [
    `恢复启动方式确认 ${target}`, { category: 'runtime', runtime: 'unrecognized', overlay: { kind: 'dialog', content: restoreLaunchMode(target) } },
  ]),
  ['备注关闭 已更新', { category: 'data', includeNotes: false }],
  ['备注关闭 旧文件已移除', { category: 'data', includeNotes: false, snapshot: 'removed' }],
  ['备注关闭 文件状态待核实', { category: 'data', includeNotes: false, snapshot: 'stale' }],
  ['备注关闭与永久删除 旧文件残留', { category: 'data', includeNotes: false, snapshot: 'notesResidual' }],
  ['本地路径详情', { category: 'data', spaceDetails: true, home: '~/Documents/长期规划与项目记录/学习资料与任务存档/本地工作空间/年度目标和执行记录/秋冬学期的阶段复盘与详细执行记录/计划归档/Planloom Workspace' }],
  ['首次断连 尚无缓存', { category: 'data', offline: true, noCache: true }],
]
export const SETTINGS_VARIANTS = VARIANTS.flatMap(([label, st], i) => boards(label, st, i + 2))
