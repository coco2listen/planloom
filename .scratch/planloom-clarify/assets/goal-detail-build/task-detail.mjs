// task-detail 页面画板（task-detail 设计 ticket 33）。版面沿用 goal-detail：32 + 912 + 24 + 440 + 32，左栏为主栏，右栏吸附（页面布局与滚动规范）。
// 用户决定：页头横跨两栏（2026-11-17 定稿后修改）；左栏为完成标准与执行详情 → 子任务与依赖（只读）→ 执行历史，右栏为投入 → 目标归属与可排程 → 复习 → 任务属性 → 变更历史，两栏顶端对齐。
// 结构关系（目标归属、父子结构、依赖）在 Web 只读，由 Goal Planning 对话维护（05 Q12.2、02 Q6）；「是否已开始」由执行事实派生（05 Q8）。
// 示例任务为待办的「刷 MySQL 面试题」，11-16 的执行数据与 day-plan 默认页面一致；状态变体另用「MySQL 索引原理」（已完成，复习序列与 day-plan 的
// 「复习 · 第 2 轮」一致）、子任务「索引与 B+ 树（第 1–15 题）」与独立任务「整理电脑文件」（05 Q7.5）。其余数据为示例（不是需求事实），见 ticket 33 Comments。
import { Frame, T, Icon, Inst, col, rad } from './lib.mjs'
import { card, row, spacer, divider, btn, badge, alert, more, field, historyItems, overlay, dialog, pendingChange } from './page.mjs'
import { confirmDialog, fact, groups, impact, sidePanel, formField, menuBox } from './variants.mjs'
import { formFooter, pair } from './day-plan-variants.mjs'
import { CATEGORY } from './components.mjs'
import { dayPlan, WORKSPACE_TOP, TOOLTIP_H } from './day-plan.mjs'

// ---------- 示例数据 ----------
// 完成标准与执行详情（F21：面试题保留原题、编号与完整回答要求；schema task 的 completion_criteria、execution_scope、materials、steps）
const DETAILS = [
  ['完成标准', '50 道题全部独立作答，每题能讲清原理并写出示例 SQL；错题隔天重做全部正确'],
  ['范围', '《MySQL 面试题精选》第 1–50 题（保留原题、编号与完整回答要求）：索引与 B+ 树 1–15、事务锁与 MVCC 16–35、SQL 优化与执行计划 36–50'],
  ['资料与出处', '《MySQL 面试题精选》第 1–3 章；《高性能 MySQL》第 1、5、6 章'],
  ['步骤', '1. 先独立作答并计时\n2. 对照参考答案，补全原理与示例 SQL\n3. 错题记入错题本，隔天重做'],
]

// 子任务：目标归属沿用根任务（05 Q2.3）；累计耗时为各自本身的执行时段
const SUBTASKS = [
  ['Success', '已完成', '索引与 B+ 树（第 1–15 题）', '1 小时 10 分'],
  ['Info', '待办', '事务、锁与 MVCC（第 16–35 题）', '未记录耗时'],
  ['Info', '待办', 'SQL 优化与执行计划（第 36–50 题）', '未记录耗时'],
]

// 依赖只在前置任务已完成时满足（05 Q18）；行为 [名称, 状态徽标, 右侧说明（文字或节点）, 文字颜色]
const BEFORE = [['MySQL 索引原理', badge('Success', '已完成'), '依赖已满足']]
const AFTER = [['阅读《高性能 MySQL》第 6 章', badge('Info', '待办'), '等待本任务完成', 'muted-foreground']]

// 目标归属：每条归属的目标与阶段状态，共同决定是否存在有效归属路径（05 Q15）；行为 [目标, 阶段或里程碑, 目标状态徽标]
const LINKS = [
  ['Java 后端', '阶段：面试准备（进行中）', badge('Info', '进行中')],
  ['数据库专项', '未指定阶段或里程碑', badge('Info', '进行中')],
]

// 执行历史：按业务日期，新日期在上；11-16 与 day-plan 默认页面第 3 项一致
const HISTORY_DAYS = [
  {
    date: '11月16日', week: '星期一',
    entries: [{
      kind: '计划项', time: '11:10–12:00 · 50 分钟', status: 'Undone', actual: '45 分钟', progress: '40%',
      facts: [['执行时段', '11:10–11:55'], ['快捷反馈', '时间不够'], ['执行位置', '讲到 MVCC'], ['问题', '间隙锁的加锁范围还不清楚'], ['处置意愿', '继续'], ['备注', '明天先做两道锁相关的题']],
    }],
  },
  {
    date: '11月15日', week: '星期日',
    entries: [{ kind: '计划项', time: '11:10–12:00 · 50 分钟', status: 'Undone', actual: '45 分钟', progress: '25%', facts: [['执行时段', '11:10–11:55'], ['执行位置', '第 16 题'], ['处置意愿', '继续']] }],
  },
  {
    date: '11月13日', week: '星期五',
    entries: [{ kind: '计划外活动', time: '21:00–21:30 · 看 MySQL 锁的文章', status: null, actual: '30 分钟', progress: null, facts: [['执行时段', '21:00–21:30']] }],
  },
  {
    date: '11月12日', week: '星期四',
    entries: [{ kind: '计划项', time: '19:30–20:20 · 50 分钟', status: 'Done', actual: '50 分钟', progress: '10%', facts: [['执行时段', '19:30–20:20'], ['执行位置', '第 1–8 题']] }],
  },
]

const CHANGES = [
  ['Neutral', '11月16日 22:10 · Web', '预计耗时 5 小时 → 6 小时'],
  ['Neutral', '11月14日 20:30 · AI 经 MCP', '新增子任务「SQL 优化与执行计划（第 36–50 题）」'],
  ['Neutral', '11月10日 19:20 · AI 经 MCP', '创建任务，归属「Java 后端 · 面试准备」与「数据库专项」'],
]

const REVIEW_HINT = '确认任务完成后开启复习序列：第 1 轮在完成确认日期后 1 天到期，之后各轮在上一次复习完成日期后 3、7、14、30 天到期（间隔取开启时作息页的默认值）；「需要复习」随之锁定。'

// 默认任务（待办）
const MYSQL = {
  name: '刷 MySQL 面试题', crumbs: ['任务'], status: 'todo', cat: '学习', priority: '高', due: '2026-11-30', estimate: '6 小时', started: '已开始 · 首次执行 11月12日',
  details: DETAILS, subtasks: SUBTASKS, subMeta: '已完成 1 / 共 3', before: BEFORE, after: AFTER,
  days: HISTORY_DAYS, daysSummary: '4 天 · 本身累计 2 小时 50 分',
  stats: [['预计耗时', '6 小时'], ['本身累计', '2 小时 50 分'], ['含子任务累计', '4 小时']], progress: ['40%', '11月16日'],
  links: LINKS, schedulable: ['ok', '可排程：任务为待办，2 条归属路径均有效'],
  review: { needs: '是', hint: REVIEW_HINT },
  attrs: [['说明', '为 Java 后端面试准备 MySQL 部分，与数据库专项共用'], ['类型', '学习'], ['优先级', '高'], ['期限', '2026-11-30'], ['预计耗时', '6 小时']],
  changes: CHANGES.slice(0, 2),
}

// 复习序列（06 Q11、Q25、Q29）：「MySQL 索引原理」11-12 确认完成；第 1 轮 11-13 到期并达标；第 2 轮 11-16 到期，
// 承载它的复习计划项（day-plan 默认页面第 1 项）已完成、尚未确认达标；之后各轮的到期日要等上一轮完成后才能推导
const ROUNDS = [
  ['第 1 轮', '1 天', '到期 11月13日', badge('Success', '11月13日 达标')],
  ['第 2 轮', '3 天', '到期 11月16日', badge('Warning', '待确认达标')],
  ['第 3 轮', '7 天', '上一轮完成后 7 天', null],
  ['第 4 轮', '14 天', '上一轮完成后 14 天', null],
  ['第 5 轮', '30 天', '上一轮完成后 30 天', null],
]
const SEQ_ACTIVE = { tone: 'Info', label: '进行中', rounds: ROUNDS, base: '基准：11月12日 确认完成', note: '复习达标在承载它的复习计划项或计划外活动上确认；第 2 轮的复习计划项已于 11月16日 完成。', actions: [['Link', '调整剩余间隔'], ['Ghost', '暂停复习']] }

// 已完成任务：完成标准与执行详情锁定（05 Q12），复习序列进行中
const INDEX = {
  name: 'MySQL 索引原理', crumbs: ['任务'], status: 'completed', cat: '学习', priority: '中', due: '2026-11-14', estimate: '2 小时', started: '11月12日 确认完成',
  details: [
    ['完成标准', '能画出 B+ 树结构并解释聚簇索引、二级索引与回表；能判断 10 条示例 SQL 是否走索引'],
    ['范围', 'B+ 树结构、聚簇与二级索引、回表与覆盖索引、最左前缀、索引失效场景；每次复习须覆盖完整范围'],
    ['资料与出处', '《高性能 MySQL》第 5 章；MySQL 8.0 参考手册「Optimization and Indexes」'],
    ['步骤', '1. 阅读资料并画出 B+ 树结构图\n2. 逐条判断示例 SQL 是否走索引，并用 EXPLAIN 验证\n3. 写一页总结'],
  ],
  subtasks: [], before: [], after: [['刷 MySQL 面试题', badge('Info', '待办'), '依赖已满足']],
  days: [
    { date: '11月16日', week: '星期一', entries: [{ kind: '复习计划项 · 第 2 轮', time: '08:30–09:20 · 50 分钟', status: 'Done', actual: '50 分钟', progress: null, facts: [['执行时段', '08:30–09:20'], ['复习达标', '待确认']] }] },
    { date: '11月13日', week: '星期五', entries: [{ kind: '复习计划项 · 第 1 轮', time: '08:30–09:10 · 40 分钟', status: 'Done', actual: '40 分钟', progress: null, facts: [['执行时段', '08:30–09:10'], ['复习达标', '11月13日 确认']] }] },
    { date: '11月12日', week: '星期四', entries: [{ kind: '计划项', time: '14:00–15:20 · 1 小时 20 分', status: 'Done', actual: '1 小时 20 分', progress: '100%', facts: [['执行时段', '14:00–15:20'], ['执行位置', '总结写完']] }] },
    { date: '11月11日', week: '星期三', entries: [{ kind: '计划项', time: '20:00–20:40 · 40 分钟', status: 'Undone', actual: '40 分钟', progress: '50%', facts: [['执行时段', '20:00–20:40'], ['快捷反馈', '时间不够'], ['执行位置', '回表与覆盖索引']] }] },
  ],
  daysSummary: '4 天 · 累计 3 小时 30 分',
  stats: [['预计耗时', '2 小时'], ['累计耗时', '3 小时 30 分']], progress: ['100%', '11月12日'],
  links: [['数据库专项', '未指定阶段或里程碑', badge('Info', '进行中')]], schedulable: ['ok', '复习可排程：复习序列进行中，第 2 轮已到期，「数据库专项」为进行中'],
  review: { needs: '是（已锁定）', seq: SEQ_ACTIVE },
  attrs: [['说明', '刷面试题前先打牢索引基础'], ['类型', '学习'], ['优先级', '中'], ['期限', '2026-11-14'], ['预计耗时', '2 小时']],
  changes: [['Success', '11月12日 15:25 · Web', '确认任务完成，开启复习序列'], ['Neutral', '11月10日 19:20 · AI 经 MCP', '创建任务，归属「数据库专项」']],
}

// 子任务（已完成、不需要复习）：面包屑带父任务，目标归属沿用根任务（05 Q2.3）
const SUB = {
  name: '索引与 B+ 树（第 1–15 题）', crumbs: ['任务', '刷 MySQL 面试题'], status: 'completed', cat: '学习', priority: '高', due: '2026-11-20', estimate: '1 小时 30 分', started: '11月14日 确认完成',
  details: [
    ['完成标准', '第 1–15 题全部独立作答，每题能讲清原理'],
    ['范围', '《MySQL 面试题精选》第 1–15 题（保留原题、编号与完整回答要求）'],
    ['资料与出处', '《MySQL 面试题精选》第 1 章'],
    ['步骤', '同父任务：独立作答，对照答案补全，错题隔天重做'],
  ],
  parent: [['刷 MySQL 面试题', badge('Info', '待办'), '父任务']], subtasks: [], before: [], after: [],
  days: [{ date: '11月14日', week: '星期六', entries: [{ kind: '计划项', time: '10:00–11:10 · 1 小时 10 分', status: 'Done', actual: '1 小时 10 分', progress: '100%', facts: [['执行时段', '10:00–11:10'], ['执行位置', '第 15 题']] }] }],
  daysSummary: '1 天 · 累计 1 小时 10 分',
  stats: [['预计耗时', '1 小时 30 分'], ['累计耗时', '1 小时 10 分']], progress: ['100%', '11月14日'],
  inherited: '刷 MySQL 面试题', links: LINKS, schedulable: ['neutral', '不参与排程：任务已完成'],
  review: { needs: '否（已锁定）', hint: '任务已完成，「需要复习」已锁定。' },
  attrs: [['说明', '刷 MySQL 面试题的第一部分'], ['类型', '学习'], ['优先级', '高'], ['期限', '2026-11-20'], ['预计耗时', '1 小时 30 分']],
  changes: [['Success', '11月14日 11:15 · Web', '确认任务完成'], ['Neutral', '11月10日 19:20 · AI 经 MCP', '创建任务，作为「刷 MySQL 面试题」的子任务']],
}

// 独立任务（05 Q7.5）：不归属任何目标，按自身状态与依赖参与排程；还没有执行记录，可以永久删除
const FILES = {
  name: '整理电脑文件', crumbs: ['任务'], status: 'todo', cat: '工作', priority: '低', due: '未设置', estimate: '1 小时', started: '未开始',
  details: [['完成标准', '下载、桌面与文稿目录按项目归档，无用文件删除'], ['范围', '未填写'], ['资料与出处', '未填写'], ['步骤', '未填写']],
  subtasks: [], before: [], after: [], days: [], daysSummary: '没有执行记录',
  stats: [['预计耗时', '1 小时'], ['累计耗时', '0 分钟']], progress: null,
  links: null, schedulable: ['ok', '可排程：独立任务，任务为待办'], noCorrection: true,
  review: { needs: '否', hint: '设为「是」后，确认任务完成时开启复习序列。' },
  attrs: [['说明', '未填写'], ['类型', '工作'], ['优先级', '低'], ['期限', '未设置'], ['预计耗时', '1 小时']],
  changes: [['Neutral', '11月15日 21:10 · Web', '新建独立任务']],
}

// 执行状态：只读展示，圆点颜色同 Exec/Status（04 Q1）
const EXEC_DOT = { NotStarted: ['subtle-foreground', '未开始'], InProgress: ['info', '进行中'], Done: ['success', '已完成'], Undone: ['warning-dot', '未完成'] }

// 当前画板的任务数据与状态；断连时所有提交按钮禁用（07 Q8.2，同 goal-detail）
let D = MYSQL
let S = {}
const act = (Variant, Label, State = 'Default', p = {}) => btn(Variant, Label, S.offline && Variant !== 'Link' ? 'Disabled' : State, p)

// ---------- 左栏 ----------
// 页头按任务状态（05 Q3）：待办 ↔ 已暂停；待办或已暂停 → 已完成（只在 Web）、已取消；已完成 → 待办（撤销完成）；已取消 → 待办（恢复）
const HEADER = {
  todo: () => ({ badge: badge('Info', '待办', 'Solid', 'Md'), actions: [act('Ghost', '暂停任务'), act('Danger', '取消任务'), act('Secondary', '确认任务完成'), more('Outline')] }),
  paused: () => ({ badge: badge('Warning', '已暂停', 'Solid', 'Md'), actions: [act('Secondary', '恢复任务'), act('Danger', '取消任务'), act('Secondary', '确认任务完成'), more('Outline')] }),
  completed: () => ({ badge: badge('Success', '已完成', 'Solid', 'Md'), actions: [act('Secondary', '撤销完成'), more('Outline')] }),
  cancelled: () => ({ badge: badge('Neutral', '已取消', 'Soft', 'Md'), actions: [act('Secondary', '恢复任务'), more('Outline')] }),
  // 归档只是标记（05 Q3.5）：页头操作只保留取消归档与更多（永久删除）
  archived: () => ({ badge: badge('Neutral', '已取消', 'Soft', 'Md'), extra: badge('Neutral', '已归档', 'Soft', 'Md'), actions: [act('Secondary', '取消归档'), more('Outline')] }),
}

// 面包屑按来源：从日计划进入时为「日计划 · 日期」，点击回到该日期并恢复选中项（ticket 33 用户决定 1）；其他入口为「任务」；子任务另带父任务
function header() {
  const h = HEADER[S.status ?? D.status]()
  const crumbs = S.from === 'day' ? ['日计划 · 11月16日'] : D.crumbs
  return Frame(
    { name: 'Task header', flex: 'col', gap: 8, w: 'fill', h: 'hug', pl: 4 },
    row(
      'Breadcrumb',
      { gap: 6 },
      crumbs.flatMap((c, i) => [i ? T('/', { size: 'sm', color: 'subtle-foreground' }) : null, T(c, { size: 'sm', color: 'muted-foreground', name: i ? 'Parent' : 'Source' })]),

    ),
    row(
      'Title row',
      { gap: 12 },
      T(D.name, { size: '3xl', weight: 600, name: 'Task name' }),
      h.badge,
      h.extra,
      spacer(),
      row('Management actions', { gap: 8, w: 'hug' }, h.actions),
    ),
    row(
      'Meta row',
      { gap: 16 },
      Inst('Tag/Category', { Category: CATEGORY[D.cat] }),
      badge(D.priority === '高' ? 'Warning' : 'Neutral', `优先级 ${D.priority}`, 'Soft', 'Md'),
      row('Deadline', { gap: 6, w: 'hug' }, Icon('calendar', 16, 'foreground-soft'), T(`期限 ${D.due}`, { size: 'base', color: 'foreground-soft' })),
      T(S.started ?? D.started, { size: 'base', color: 'muted-foreground', name: 'Started' }),
    ),
  )
}

// 完成标准与执行详情：待办或已暂停时可就地编辑（Field/Row 悬停铅笔），已完成后锁定、已取消时只读（05 Q12）
const LOCK = { completed: '已锁定：修改需要先撤销完成确认', cancelled: '任务已取消，恢复后才能修改', archived: '任务已取消，恢复后才能修改' }
function details() {
  const lock = LOCK[S.status ?? D.status]
  return card(
    'Execution details',
    { gap: 6, pb: 10 },
    row(
      'Card header',
      { gap: 8 },
      T('完成标准与执行详情', { size: 'lg', weight: 600 }),
      spacer(),
      lock ? Icon('lock', 14, 'muted-foreground') : null,
      T(lock ?? '确认完成后锁定', { size: 'sm', color: 'muted-foreground', name: 'Lock note' }),
    ),
    Frame({ name: 'Fields', flex: 'col', w: 'fill', h: 'hug' }, D.details.slice(0, S.executionDetails ? undefined : 2).map(([l, v]) => field(l, v))),
    D.details.length > 2 ? Inst('Disclosure', { State: S.executionDetails ? 'Expanded' : 'Collapsed', Label: S.executionDetails ? '收起资料与步骤' : '资料与执行步骤', w: 'fill' }) : null,
  )
}

const subHead = (title, meta) => row(`Head/${title}`, { gap: 8, h: 24 }, T(title, { size: 'base', weight: 600 }), meta ? T(meta, { size: 'sm', color: 'muted-foreground', name: 'Meta' }) : null)
const taskRow = (name, status, trail, trailColor = 'foreground-soft') =>
  row(
    `Task/${name}`,
    { gap: 12, h: 36, px: 10 },
    Frame({ name: 'Status', flex: 'row', items: 'center', w: 56, h: 'hug' }, status),
    T(name, { size: 'base', w: 'fill', name: 'Name' }),
    // 右侧说明可以是文字或已生成的节点（如 Alert/Inline）；节点也是 JSX 字符串，按开头的「<」区分
    trail.startsWith('<') ? trail : T(trail, { size: 'sm', color: trailColor, name: 'Trail' }),
    Icon('chevron-right', 16, 'muted-foreground'),
  )
const taskList = (rows, empty) =>
  rows.length
    ? Frame({ name: 'List', flex: 'col', w: 'fill', h: 'hug', stroke: col('border'), rounded: rad('md') }, rows.flatMap(([n, b, t, c], i) => [i ? divider() : null, taskRow(n, b, t, c)]))
    : row('Empty', { h: 36, px: 10, rounded: rad('md'), bg: col('background') }, T(empty, { size: 'sm', color: 'muted-foreground', name: 'Empty' }))

// 子任务与依赖：只读，打开对应任务详情；依赖的前置任务已取消时标记「依赖已取消」（05 Q18），并显示 Goal Planning 已记录的未满足原因（02 Q6）
function structure() {
  const before = S.before ?? D.before
  return card(
    'Structure',
    { gap: 10, pb: 14 },
    row('Card header', { gap: 8 }, T('子任务与依赖', { size: 'lg', weight: 600 }), spacer(), T('在 Goal Planning 维护关系', { size: 'sm', color: 'muted-foreground', name: 'Readonly note' })),
    D.parent ? [subHead('父任务', '目标归属沿用根任务'), taskList(D.parent)] : null,
    subHead('子任务', D.subtasks.length ? D.subMeta : null),
    taskList(D.subtasks.map(([tone, label, name, time]) => [name, badge(tone, label), time, time === '未记录耗时' ? 'muted-foreground' : 'foreground-soft']), '没有子任务'),
    subHead('前置任务'),
    taskList(before, '没有前置任务'),
    S.depNote ?? null,
    subHead('后续任务'),
    taskList(S.after ?? D.after, '没有后续任务'),
  )
}

// 一条执行记录：计划项或计划外活动；执行状态只读（在日计划中修改），估计进度为当日自评（04 Q22）
function entry(e) {
  const [dot, label] = e.status ? EXEC_DOT[e.status] : []
  return Frame(
    { name: `Entry/${e.kind}`, flex: 'col', gap: 6, w: 'fill', h: 'hug' },
    row(
      'Entry head',
      { gap: 12 },
      T(e.kind, { size: 'sm', weight: 500, name: 'Kind' }),
      T(e.time, { size: 'sm', color: 'foreground-soft', name: 'Time' }),
      e.status ? row('Exec status', { gap: 6, w: 'hug' }, Frame({ name: 'Dot', w: 8, h: 8, rounded: rad('full'), bg: col(dot) }), T(label, { size: 'sm', name: 'Label' })) : null,
      spacer(),
      T(`实际 ${e.actual}`, { size: 'sm', name: 'Actual' }),
      T(e.progress ? `估计进度 ${e.progress}` : '估计进度 未填写', { size: 'sm', color: e.progress ? 'foreground' : 'muted-foreground', w: 112, name: 'Progress' }),
    ),
    Frame(
      { name: 'Facts', flex: 'row', wrap: true, gap: 20, rowGap: 4, w: 'fill', h: 'hug' },
      e.facts.map(([k, v]) => row(`Fact/${k}`, { gap: 6, w: 'hug' }, T(k, { size: 'sm', color: 'muted-foreground', name: 'Key' }), T(v, { size: 'sm', color: 'foreground-soft', name: 'Value' }))),
    ),
  )
}

// ticket 54 G12：执行历史按业务日期游标分页（listTaskExecutionHistory；一个日期不跨页），还有更多日期时在卡片底部「加载更多」；
// 加载中不重复提交，失败时保留已显示的记录并可重试。total 为有记录的业务日期数
export function historyFooter(state, shown = 4, total = 6) {
  const count = T(`已显示 ${shown} 个日期，共 ${total} 个`, { size: 'sm', color: 'muted-foreground', name: 'Count' })
  if (state === 'loading') return row('History more', { gap: 12, h: 40, justify: 'center' }, count, btn('Secondary', '加载中…', 'Loading'))
  if (state === 'failed')
    return row('History more', { gap: 12, h: 40, justify: 'center' }, Inst('Alert/Inline', { Tone: 'Danger', Text: '加载失败，已显示的记录不受影响' }), btn('Secondary', '重试'))
  return row('History more', { gap: 12, h: 40, justify: 'center' }, count, btn('Secondary', '加载更多'))
}

// 执行历史：始终展示任务本身的全部执行记录，不受归属变化影响（05 Q9.3）；子任务的记录在各自详情中，投入卡片汇总含子任务累计
function executionHistory() {
  return card(
    'Execution history',
    { gap: 4, pb: 8 },
    row('Card header', { gap: 8, h: 32 }, T('执行历史', { size: 'lg', weight: 600 }), T(D.daysSummary, { size: 'sm', color: 'muted-foreground', name: 'Summary' }), spacer(), T('执行状态与反馈在日计划中修改', { size: 'sm', color: 'muted-foreground', name: 'Edit note' })),
    D.days.length
      ? D.days.flatMap((d) => [
          divider(),
          row(
            `Day/${d.date}`,
            { gap: 16, items: 'start', py: 10 },
            Frame({ name: 'Date', flex: 'col', gap: 0, w: 88, h: 'hug' }, T(d.date, { size: 'base', weight: 500, name: 'Date' }), T(d.week, { size: 'xs', color: 'muted-foreground', name: 'Week' })),
            Frame({ name: 'Entries', flex: 'col', gap: 10, w: 'fill', h: 'hug' }, d.entries.map(entry)),
            btn('Link', '查看当日'),
          ),
        ])
      : [
          divider(),
          Frame(
            { name: 'Empty', flex: 'col', items: 'center', justify: 'center', gap: 4, w: 'fill', h: 112, bg: col('background'), rounded: rad('md') },
            T('还没有执行记录', { size: 'base', color: 'muted-foreground' }),
            T('安排进日计划或记录计划外活动后，这里按日期显示执行时段、耗时与反馈。', { size: 'sm', color: 'muted-foreground' }),
          ),
        ],
    S.historyMore ? [divider(), historyFooter(S.historyMore)] : null,
  )
}

// ---------- 右栏 ----------
// 投入：任务预计耗时与累计实际耗时对比（04 Q12.3），有子任务时本身与含子任务分开（04 Q20）；只显示具体值，不显示比例
function investment() {
  const stat = (Label, Value) => Inst('Stat', { Label, Value, w: 'fill' })
  const vline = () => Frame({ name: 'Divider', w: 1, h: 'fill', bg: col('divider') })
  return card(
    'Investment',
    { gap: 10, pt: 14, pb: 14 },
    T('投入', { size: 'lg', weight: 600 }),
    row('Stats', { gap: 12, px: 4, items: 'stretch' }, D.stats.flatMap(([l, v], i) => [i ? vline() : null, stat(l, v)])),
    D.progress
      ? Frame(
          { name: 'Latest progress', flex: 'col', gap: 2, w: 'fill', h: 'hug', px: 12, py: 8, bg: col('secondary'), rounded: rad('md') },
          row('Progress line', { gap: 8 }, T('最近一次估计进度', { size: 'sm', color: 'foreground-soft' }), T(D.progress[0], { size: 'sm', weight: 600, name: 'Value' }), spacer(), T(D.progress[1], { size: 'sm', color: 'muted-foreground', name: 'Date' })),
          T('进度为单次自评。100% 后仍须确认完成。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Hint' }),
        )
      : null,
  )
}

// 可排程结果：ok 为可排程（或复习可排程），neutral 为任务本身的状态使其不参与排程，warn 为归属路径失效
const SCHED = { ok: ['success-soft', 'circle-check', 'success-foreground'], neutral: ['muted', 'info', 'foreground-soft'], warn: ['warning-soft', 'triangle-alert', 'warning'] }

// 目标归属与可排程：归属只读；可排程由后端判定，页面只显示结果（05 Q15）；「更正历史归属」走预览影响 → 确认（05 Q16）
function attribution() {
  const links = S.links ?? D.links
  const [tone, text] = S.schedulable ?? D.schedulable
  const [bg, icon, fg] = SCHED[tone]
  return card(
    'Goal links',
    { gap: 8, pb: 12 },
    row('Card header', { gap: 8 }, T('目标归属', { size: 'lg', weight: 600 }), spacer(), D.inherited ? T('沿用根任务的归属', { size: 'sm', color: 'muted-foreground', name: 'Readonly note' }) : null),
    D.inherited ? T(`子任务的目标归属沿用根任务「${D.inherited}」，不单独配置。`, { size: 'sm', color: 'muted-foreground', w: 'fill', name: 'Inherited' }) : null,
    links
      ? Frame(
          { name: 'Links', flex: 'col', w: 'fill', h: 'hug' },
          links.flatMap(([goal, sub, status], i) => [
            i ? divider() : null,
            row(`Link/${goal}`, { gap: 10, py: 8, px: 4 }, Icon('flag-triangle-right', 16, 'foreground-soft'), Frame({ name: 'Text', flex: 'col', gap: 0, w: 'fill', h: 'hug' }, T(goal, { size: 'base', weight: 500, name: 'Goal' }), T(sub, { size: 'xs', color: 'muted-foreground', name: 'Sub' })), status),
          ]),
        )
      : row('Independent', { gap: 10, py: 8, px: 4 }, Icon('flag-triangle-right', 16, 'subtle-foreground'), T('独立任务：不归属任何目标', { size: 'base', color: 'foreground-soft', w: 'fill', name: 'Text' })),
    row('Schedulable', { gap: 8, px: 10, py: 8, bg: col(bg), rounded: rad('md') }, Icon(icon, 16, fg), T(text, { size: 'sm', color: fg, w: 'fill', name: 'Text' })),
    D.noCorrection
      ? null
      : [divider(), row('Correction', { gap: 8 }, T('历史投入按执行时段发生时的归属统计', { size: 'sm', color: 'muted-foreground', w: 'fill', name: 'Hint' }), btn('Link', '更正历史归属', S.offline ? 'Disabled' : 'Default'))],
  )
}

// 复习序列（06 Q29）：各轮间隔、到期日与达标；进行中可暂停、已暂停可恢复，已结束与已作废不能恢复（06 Q25）
const SEQ_STATUS = { 进行中: 'Info', 已暂停: 'Warning', 已结束: 'Success', 已作废: 'Neutral' }
export function sequence(q) {
  return Frame(
    { name: 'Sequence', flex: 'col', gap: 8, w: 'fill', h: 'hug' },
    row('Sequence head', { gap: 8 }, T('复习序列', { size: 'base', weight: 600 }), badge(SEQ_STATUS[q.label], q.label), spacer(), T(q.base, { size: 'sm', color: 'muted-foreground', name: 'Base' })),
    Frame(
      { name: 'Rounds', flex: 'col', w: 'fill', h: 'hug', stroke: col('border'), rounded: rad('md') },
      q.rounds.flatMap(([n, gap, due, mark], i) => [
        i ? divider() : null,
        row(
          `Round/${n}`,
          { gap: 10, h: 34, px: 10 },
          T(n, { size: 'sm', weight: 500, w: 48, name: 'Round' }),
          T(`间隔 ${gap}`, { size: 'sm', color: 'muted-foreground', w: 64, name: 'Interval' }),
          T(due, { size: 'sm', color: mark ? 'foreground' : 'muted-foreground', w: 'fill', name: 'Due' }),
          mark,
        ),
      ]),
    ),
    q.note ? T(q.note, { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Note' }) : null,
    q.actions?.length ? row('Sequence actions', { gap: 8, justify: 'end' }, q.actions.map(([v, l]) => act(v, l))) : null,
  )
}

// 复习：待办任务只有「需要复习」属性，任务完成确认后锁定并开启复习序列（06 Q29、Q30）
function review() {
  const r = S.review ?? D.review
  return card(
    'Review',
    { gap: 6, pb: 12 },
    T('复习', { size: 'lg', weight: 600 }),
    field('需要复习', r.needs),
    r.hint === REVIEW_HINT ? [
      T('确认任务完成后开启复习序列，并锁定「需要复习」。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Review start' }),
      Inst('Disclosure', { State: S.reviewDetails ? 'Expanded' : 'Collapsed', Label: S.reviewDetails ? '收起复习间隔' : '查看复习间隔', w: 'fill' }),
    ] : null,
    r.hint && (r.hint !== REVIEW_HINT || S.reviewDetails) ? T(r.hint, { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Review interval details' }) : null,
    r.seq ? sequence(r.seq) : null,
    r.extra ?? null,
  )
}

function attributes() {
  return card('Task attributes', { gap: 6, pb: 8 }, Inst('Disclosure', { State: S.attributesOpen ? 'Expanded' : 'Collapsed', Label: '任务属性与编辑', w: 'fill' }), S.attributesOpen ? Frame({ name: 'Fields', flex: 'col', w: 'fill', h: 'hug' }, D.attrs.map(([l, v]) => field(l, v))) : null)
}

function changeHistory() {
  return card(
    'Change history',
    { gap: 0, pb: 8 },
    T('变更历史', { size: 'lg', weight: 600 }),
    Frame({ name: 'Spacer', w: 'fill', h: 8 }),
    divider(),
    historyItems(S.changes ?? D.changes),
    divider(),
    row('History footer', { justify: 'center', h: 32 }, btn('Link', '查看全部')),
  )
}

// ---------- 画板 ----------
// st：task（任务数据，默认「刷 MySQL 面试题」）、from（'day' 表示从日计划进入）、status、started、banner、pending（主栏顶部的待确认变更卡片）、
// taskCount（顶栏「任务」待确认数量）、historyMore（执行历史分页尾部 idle/loading/failed）、offline、connection、header（页头替换）、
// before / after / depNote（依赖区替换）、links / schedulable（归属区替换）、review、changes、main / aside（整栏替换）、overlay
export function taskDetail({ width, height, name, st = {} }) {
  D = st.task ?? MYSQL
  S = st
  const page = Frame(
    { name, flex: 'col', w: width, h: height ?? 'hug', bg: col('background'), overflow: height ? 'hidden' : undefined },
    // ticket 54 G11：「任务」待确认数量徽标只在新画板上显示（TaskCount=Shown），既有画板沿用原变体
    Inst('Shell/TopBar', { Page: 'tasks', Connection: st.connection ?? 'Connected', GoalCount: 'Shown', ...(st.taskCount ? { TaskCount: 'Shown' } : {}), w: 'fill' }),
    // 页头横跨主栏与右栏（2026-11-17 用户决定），两栏在页头下方顶端对齐；提示条仍在主栏顶部
    Frame(
      { name: 'Body', flex: 'col', gap: 16, w: 'fill', h: 'hug', px: 32, pt: 12, pb: 24 },
      st.header ?? header(),
      Frame(
        { name: 'Workspace', flex: 'row', items: 'start', gap: 24, w: 'fill', h: 'hug' },
        Frame({ name: 'Main column', flex: 'col', gap: 16, w: 'fill', h: 'hug' }, st.main ?? [st.banner, st.pending, details(), structure(), executionHistory()]),
        Frame({ name: 'Aside', flex: 'col', gap: 16, w: 440, h: 'hug' }, st.aside ?? [investment(), attribution(), review(), attributes(), changeHistory()]),
      ),
    ),
    st.overlay ? overlay(width, height, st.overlay) : null,
  )
  D = MYSQL
  S = {}
  return page
}

export const TASK_DETAIL_ARTBOARDS = [
  { name: 'task-detail / 1440×900', width: 1440, x: 0, y: 0, jsx: () => taskDetail({ width: 1440, height: 900, name: 'task-detail / 1440×900' }) },
  { name: 'task-detail / 1366×768', width: 1366, x: 1600, y: 0, jsx: () => taskDetail({ width: 1366, height: 768, name: 'task-detail / 1366×768' }) },
  { name: 'task-detail / 1366 / 全高', width: 1366, x: 3126, y: 0, jsx: () => taskDetail({ width: 1366, name: 'task-detail / 1366 / 全高' }) },
  { name: 'task-detail / 变体 / 从日计划进入', width: 1440, x: 0, y: 1100, jsx: () => taskDetail({ width: 1440, height: 900, name: 'task-detail / 变体 / 从日计划进入', st: { from: 'day' } }) },
]

// ---------- 状态变体（ticket 33 检查点 1 后用户决定在本 ticket 内完成）----------
const note = (text, color = 'foreground-soft') => T(text, { size: 'sm', color, w: 'fill', name: 'Note' })
const input = (Kind, Value, State = 'Default', p = {}) => Inst('Field/Input', { Kind, State, Value, w: 'fill', ...p })
const sk = (w, shape = 'Line', h) => Inst('Skeleton', { Shape: shape, w, ...(h ? { h } : {}) })

// 确认任务完成（04 Q4.3、05 Q3.2、Q15.7）：展示完成标准，列出未完成的子任务（不自动级联），说明锁定与复习序列的开启
const completeDialog = (state = 'Default') =>
  confirmDialog({
    title: '确认完成「刷 MySQL 面试题」？',
    desc: '请确认已满足任务完成标准',
    note: '确认后可以撤销',
    body: [
      fact('完成标准', DETAILS[0][1]),
      impact('仍有未完成的子任务', '确认后不会自动完成、取消或修改这些子任务。', ['待办子任务 2'], [['待办子任务', [SUBTASKS[1][2], SUBTASKS[2][2]]]]),
      fact('确认后', '完成标准、执行详情与「需要复习」锁定；开启复习序列，第 1 轮于 11月17日 到期'),
      state === 'Error' ? alert('Danger', '确认失败：服务返回错误，任务状态没有改变。可以重试。') : null,
    ],
    actions: state === 'Loading' ? [btn('Secondary', '取消', 'Disabled'), btn('Primary', '确认中…', 'Loading')] : [btn('Secondary', '取消', 'Focus'), btn('Primary', '确认完成')],
  })

// 撤销完成确认（05 Q3.3、06 Q22）：复习序列作废且不能恢复；历次达标与执行记录保留；后续任务的依赖重新判断，冻结计划不追溯修改
const undoDialog = () =>
  confirmDialog({
    title: '撤销「MySQL 索引原理」的完成确认？',
    desc: '任务回到待办，完成标准与执行详情可以修改。',
    note: '撤销后可以再次确认完成',
    body: [
      impact('以下内容会受到影响', '历次复习达标与执行记录保留，并归属原复习序列；已冻结的计划不追溯修改。', ['复习序列 1', '后续任务 1'], [
        ['复习序列', ['进行中 → 已作废，不能恢复；再次确认完成时从第 1 轮开始新的复习序列']],
        ['后续任务', ['刷 MySQL 面试题：依赖重新变为不满足']],
      ]),
    ],
    actions: [btn('Secondary', '返回', 'Focus'), btn('DangerSolid', '撤销完成')],
  })

// 永久删除被拒绝（05 Q14.2）：仅告知，列出阻断项
const deleteRejectedDialog = () =>
  confirmDialog({
    title: '不能永久删除「刷 MySQL 面试题」',
    desc: '该任务有以下需要保留的业务历史或引用。',
    note: '如果不再推进，可以先取消任务，再归档。',
    size: 'Compact',
    body: [
      groups(
        [
          ['执行记录', ['4 天，累计 2 小时 50 分']],
          ['计划与草稿引用', ['11月12日、15日、16日 正式计划', '11月17日 草稿']],
          ['子任务', ['3 个']],
          ['依赖引用', ['后续任务「阅读《高性能 MySQL》第 6 章」']],
        ],
        { counts: false },
      ),
    ],
    actions: [btn('Primary', '知道了', 'Focus')],
  })

// 永久删除预览（05 Q14）：没有阻断项时列出删除范围
const deletePreviewDialog = () =>
  confirmDialog({
    title: '永久删除任务「整理电脑文件」？',
    desc: '该任务没有执行记录、计划或草稿引用、子任务、依赖或成果证明引用，可以永久删除。',
    note: '永久删除不能撤销；只保留不含被删内容的操作记录。',
    body: [groups([['将删除', ['任务「整理电脑文件」及其完成标准与执行详情']], ['不受影响', ['没有目标归属、子任务或依赖']], ['可能保留的文字引用', ['按当前任务名未找到匹配，旧名或简称可能仍出现在备注中。']]], { counts: false })],
    actions: [btn('Secondary', '取消', 'Focus'), btn('DangerSolid', '永久删除')],
  })

// 永久删除结果：旧快照无法清理、新快照也无法生成时，删除仍然有效，但须警告残留并给出准确路径与手动处理方式（07 Q3.5–Q3.7）
const SNAPSHOT_PATH = '~/Planloom/snapshot/planloom-snapshot.html'
const deleteResidueDialog = () =>
  confirmDialog({
    title: '已永久删除「整理电脑文件」',
    note: '关闭后回到任务列表',
    body: [
      alert('Warning', '旧快照可能仍包含被删除的内容：新快照生成失败（磁盘空间不足），旧快照也无法移除。'),
      row('Path', { gap: 8 }, fact('快照文件', SNAPSHOT_PATH), btn('Link', '复制路径')),
      note('请在设置的 HTML 快照中重新生成；仍然失败时，可以在访达中手动删除该文件。你自行复制或备份的快照不会被清理。'),
    ],
    actions: [btn('Secondary', '前往设置'), btn('Primary', '知道了', 'Focus')],
  })

// 更正历史归属（05 Q16）：业务日期区间 +「原目标 → 新目标」，新目标只能是当前有效归属或「不归属任何目标」；
// 执行时段已计入新目标时只移除原目标（Q16.4）；确认前预览统计变化，确认时重新校验；不改当前归属、执行时段与冻结计划
const correctionDialog = () =>
  dialog(
    '更正历史归属',
    [
      note('刷 MySQL 面试题 · 只调整所选范围内的历史投入归属，不改变当前归属', 'muted-foreground'),
      pair(formField('开始日期', input('Date', '2026-11-12')), formField('结束日期', input('Date', '2026-11-16'))),
      pair(formField('原目标', input('Select', '数据库专项')), formField('新目标', input('Select', 'Java 后端', 'Focus'))),
      T('新目标只能是当前有效的目标归属，或「不归属任何目标」。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Target hint' }),
      Frame(
        { name: 'Preview', flex: 'col', gap: 6, w: 'fill', h: 'hug', px: 12, py: 10, bg: col('secondary'), rounded: rad('md') },
        T('影响预览', { size: 'sm', weight: 600 }),
        note('涉及本任务的执行时段 4 条（4 天），共 2 小时 50 分'),
        ...[['数据库专项', '11 月减少 2 小时 50 分'], ['Java 后端', '不变：这些时段已计入'], ['全局总投入', '不变']].map(([k, v]) =>
          row(`Effect/${k}`, { gap: 12 }, T(k, { size: 'sm', color: 'foreground-soft', w: 96, name: 'Key' }), T(v, { size: 'sm', w: 'fill', name: 'Value' })),
        ),
      ),
      alert('Info', '更正不修改执行时段、实际耗时与已冻结的计划版本；确认时会重新校验历史记录与归属。'),
    ],
    formFooter('确认更正'),
    560,
  )

// 依赖已取消（05 Q18、02 Q6）：前置任务已取消时依赖不满足；显示 Goal Planning 已记录的未满足原因，移除或替换依赖在对话中进行
const DEP_CANCELLED = {
  before: [...BEFORE, ['MySQL 事务隔离级别笔记', badge('Neutral', '已取消'), Inst('Alert/Inline', { Tone: 'Warning', Text: '依赖已取消' })]],
  depNote: Frame(
    { name: 'Dependency note', flex: 'col', gap: 8, w: 'fill', h: 'hug' },
    Frame(
      { name: 'Recorded reason', flex: 'col', gap: 2, w: 'fill', h: 'hug', px: 12, py: 8, bg: col('secondary'), rounded: rad('md') },
      T('Goal Planning 已记录的未满足原因 · 11月16日', { size: 'xs', color: 'muted-foreground', name: 'Caption' }),
      T('事务隔离级别并入本任务第 16–35 题，待在对话中移除该依赖。', { size: 'sm', color: 'foreground-soft', w: 'fill', name: 'Reason' }),
    ),
    alert('Warning', '依赖不满足：前置任务「MySQL 事务隔离级别笔记」已取消。安排进日计划时报告排程冲突「依赖不满足」并标记「依赖已取消」；移除或替换依赖在 Goal Planning 对话中进行。'),
  ),
}

// 不可排程（05 Q15.3、06 Q22.3）：任务为待办，但所有归属路径都无效；已在正式计划中的计划项保留，只显示警告
const UNSCHEDULABLE = {
  links: [['Java 后端', '阶段：面试准备（进行中）', badge('Warning', '已暂停')], ['数据库专项', '未指定阶段或里程碑', badge('Warning', '已暂停')]],
  schedulable: ['warn', '不可排程：2 条归属路径都无效（两个目标均已暂停）。已在计划中的计划项保留，并显示不可排程警告。'],
}

const loadingHeader = () => Frame({ name: 'Task header', flex: 'col', gap: 12, w: 'fill', h: 'hug', pl: 4, pt: 4 }, sk(120), sk(260, 'Line', 24), sk(320))
const loadingMain = () => [
  card('Execution details', { gap: 12 }, sk(160), sk('fill'), sk('fill'), sk(360)),
  card('Structure', { gap: 12 }, sk(120), sk('fill', 'Block', 36), sk('fill', 'Block', 36), sk('fill', 'Block', 36)),
  card('Execution history', { gap: 12 }, sk(100), sk('fill', 'Block', 56), sk('fill', 'Block', 56)),
]
const loadingAside = () => [
  card('Investment', { gap: 12 }, sk(80), sk('fill', 'Block', 48), sk('fill', 'Block', 40)),
  card('Goal links', { gap: 12 }, sk(100), sk('fill', 'Block', 44), sk('fill', 'Block', 44)),
  card('Review', { gap: 12 }, sk(80), sk('fill'), sk(240)),
]


// ---------- ticket 54 批次 3 ----------
// G11：以任务为主目标对象的待确认变更（TASK_ATTRIBUTION_CORRECTION，05 Q16），卡片沿用 goal-detail 的待确认变更卡片。
// 已失效的提议仍显示原预览的业务日期与归属范围，跟当前有效数据区分。
const effect = (k, v) => row(`Effect/${k}`, { gap: 12 }, T(k, { size: 'sm', color: 'foreground-soft', w: 140, name: 'Key' }), T(v, { size: 'sm', w: 'fill', name: 'Value' }))
const correctionBody = () =>
  Frame(
    { name: 'Correction preview', flex: 'col', gap: 6, w: 'fill', h: 'hug', px: 12, py: 10, bg: col('secondary'), rounded: rad('md') },
    effect('更正范围', '2026-11-12 至 2026-11-16 · 数据库专项 → Java 后端'),
    T('涉及本任务的执行时段 4 条（4 天），共 2 小时 50 分', { size: 'sm', w: 'fill', name: 'Scope' }),
    effect('数据库专项 · 2026-11', '减少 2 小时 50 分'),
    effect('Java 后端 · 2026-11', '不变：这些时段已计入'),
    effect('全局总投入', '不变'),
    T('之后在该范围内补录的执行时段，也按更正后的归属统计。', { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Backfill' }),
  )
const correctionPending = (o = {}) =>
  pendingChange({
    tag: '历史归属更正', meta: 'AI 经 MCP 提议 · 11月17日 21:20', subject: '更正本任务的历史投入归属',
    body: correctionBody(), ai: '这几天刷的是事务与锁的题，属于 Java 后端面试准备，不应计入数据库专项。',
    ...o,
  })
const invalidatedCorrection = () =>
  correctionPending({
    statusBadge: badge('Danger', '已失效'),
    notice: alert('Danger', '确认未执行：待确认变更已失效。范围内的执行时段在 AI 提议后有修改，原预览不再成立，历史归属没有改变。需要 AI 重新提议。'),
    actions: row('Decision actions', { gap: 8, justify: 'end' }, btn('Secondary', '知道了')),
  })

// G27：永久删除成功后读取快照状态失败（ticket 52 Q6），与 goal-detail 同一文案结构
const deleteSnapshotUnknownDialog = () =>
  confirmDialog({
    title: '已永久删除「整理电脑文件」',
    note: '关闭后回到任务列表',
    body: [
      alert('Warning', '删除成功，快照清理结果尚未确认：暂时无法读取快照状态。'),
      note('旧快照可能仍包含被删除的内容。可以稍后在设置的 HTML 快照中查看实际结果；如有残留，按那里的提示重新生成或手动删除。'),
    ],
    actions: [btn('Secondary', '前往设置'), btn('Primary', '知道了', 'Focus')],
  })

// G12：有 6 个有记录的业务日期，首页显示最近 4 个
const MYSQL_MORE = { ...MYSQL, started: '已开始 · 首次执行 11月8日', daysSummary: '6 天 · 本身累计 3 小时 50 分', stats: [['预计耗时', '6 小时'], ['本身累计', '3 小时 50 分'], ['含子任务累计', '5 小时']] }
// G21：父任务的变更历史中，已永久删除的子任务只显示「已删除的任务」（HistoryEntryVO.deletion = PERMANENT，name 为 null）；
// 任务历史只有永久删除（DELETE_TASK），没有普通删除类操作
const DELETED_SUB_CHANGES = [
  ['Neutral', '11月17日 21:10 · Web', '永久删除子任务「已删除的任务」'],
  CHANGES[0],
  ['Neutral', '11月15日 19:05 · AI 经 MCP', '新增子任务「已删除的任务」'],
  CHANGES[1],
]

const PAUSED_BANNER = alert('Warning', '任务已暂停：本任务及其子任务不参与排程，已有计划项与执行记录不变；完成标准与执行详情仍可修改。')
const CANCELLED_CHANGE = ['Neutral', '11月16日 22:44 · Web', '取消任务']
const VARIANT_LIST = [
  ['任务属性展开', { attributesOpen: true }],
  ['资料与执行步骤', { executionDetails: true }],
  ['复习间隔展开', { reviewDetails: true }],
  ['已暂停', { status: 'paused', banner: PAUSED_BANNER, schedulable: ['neutral', '不可排程：任务已暂停'], changes: [['Neutral', '11月16日 21:30 · Web', '暂停任务'], CHANGES[0]] }],
  ['已完成 复习序列进行中', { task: INDEX, banner: alert('Success', '已于 11月12日 确认完成。完成标准与执行详情已锁定，修改需要先撤销完成确认。') }],
  ['撤销完成确认', { task: INDEX, overlay: { kind: 'dialog', content: undoDialog() } }],
  [
    '已取消',
    {
      status: 'cancelled', started: '11月16日 22:44 取消',
      banner: alert('Neutral', '任务已取消，不参与排程；依赖本任务的后续任务在排程时标记「依赖已取消」。恢复后回到待办。'),
      after: [['阅读《高性能 MySQL》第 6 章', badge('Info', '待办'), '依赖不满足', 'muted-foreground']],
      schedulable: ['neutral', '不可排程：任务已取消'], changes: [CANCELLED_CHANGE, CHANGES[0]],
    },
  ],
  [
    '已取消 已归档',
    {
      status: 'archived', started: '11月16日 22:44 取消',
      banner: alert('Neutral', '已归档：任务列表默认不显示，可以取消归档。归档不改变任务状态，也不是删除。'),
      after: [['阅读《高性能 MySQL》第 6 章', badge('Info', '待办'), '依赖不满足', 'muted-foreground']],
      schedulable: ['neutral', '不可排程：任务已取消'], changes: [['Neutral', '11月17日 09:05 · Web', '归档任务'], CANCELLED_CHANGE],
    },
  ],
  ['依赖已取消', DEP_CANCELLED],
  ['不可排程', UNSCHEDULABLE],
  ['子任务', { task: SUB }],
  ['独立任务 无执行记录', { task: FILES }],
  ['确认任务完成', { overlay: { kind: 'dialog', content: completeDialog() } }],
  ['永久删除被拒绝', { overlay: { kind: 'dialog', content: deleteRejectedDialog() } }],
  ['永久删除预览', { task: FILES, overlay: { kind: 'dialog', content: deletePreviewDialog() } }],
  ['永久删除结果 快照残留', { task: FILES, overlay: { kind: 'dialog', content: deleteResidueDialog() } }],
  ['更正历史归属', { overlay: { kind: 'dialog', content: correctionDialog() } }],
  ['加载中', { header: loadingHeader(), main: loadingMain(), aside: loadingAside() }],
  ['服务不可用', { connection: 'Unavailable', offline: true, banner: alert('Danger', '无法连接本地服务。以下数据可能已过期，修改已暂停；连接恢复后会重新读取。') }],
  // ticket 54 批次 3（追加在末尾，既有画板坐标不变）
  ['待确认变更 历史归属更正', { pending: correctionPending(), taskCount: true }],
  ['待确认变更 确认后已失效', { pending: invalidatedCorrection() }],
  ['永久删除结果 快照状态未确认', { task: FILES, overlay: { kind: 'dialog', content: deleteSnapshotUnknownDialog() } }],
]
// 执行历史与变更历史在首屏之外，画板取全高，放在变体网格右侧单独一列，不压住网格
const TALL_LIST = [
  ['执行历史 加载更多', { task: MYSQL_MORE, historyMore: 'idle' }],
  ['变更历史 子任务已永久删除', { changes: DELETED_SUB_CHANGES }],
]

// ---------- 局部状态汇总板 ----------
const tile = (title, w, ...kids) => Frame({ name: `State/${title}`, flex: 'col', gap: 10, w, h: 'hug' }, T(title, { size: 'sm', weight: 600, color: 'muted-foreground' }), ...kids)
const reviewCard = (needs, ...kids) => card('Review', { gap: 6, pb: 12 }, T('复习', { size: 'lg', weight: 600 }), field('需要复习', needs), ...kids)
const PASSED = (d) => badge('Success', `${d} 达标`)

// 剩余间隔调整（06 Q11.3）：只改未完成轮次，已完成轮次不变；到期日由后端重新推导
const intervalRow = (n, v, due, State = 'Default') =>
  row(`Interval/${n}`, { gap: 10 }, T(n, { size: 'sm', weight: 500, w: 48, name: 'Round' }), input('Input', v, State, { w: 64 }), T('天', { size: 'sm', color: 'foreground-soft', name: 'Unit' }), T(due, { size: 'sm', color: 'muted-foreground', w: 'fill', name: 'Due' }))
const intervalPanel = () =>
  sidePanel({
    title: '调整剩余复习间隔',
    kind: 'Edit',
    meta: badge('Info', '进行中'),
    note: '有未保存的修改',
    w: 440,
    body: [
      note('MySQL 索引原理 · 第 1 轮已于 11月13日 达标，间隔 1 天不再修改', 'muted-foreground'),
      Frame(
        { name: 'Intervals', flex: 'col', gap: 8, w: 'fill', h: 'hug' },
        intervalRow('第 2 轮', '4', '到期 11月17日（原 11月16日）', 'Focus'),
        intervalRow('第 3 轮', '7', '上一轮完成后 7 天'),
        intervalRow('第 4 轮', '14', '上一轮完成后 14 天'),
        intervalRow('第 5 轮', '30', '上一轮完成后 30 天'),
      ),
      alert('Info', '保存后由后端重新推导剩余轮次的到期日；不改变已完成的轮次，也不改变作息页的默认间隔。'),
    ],
    actions: [btn('Secondary', '取消'), btn('Primary', '保存')],
  })

function localSheet() {
  const tiles = [
    tile(
      '复习序列 · 已暂停（06 Q25.2）',
      440,
      reviewCard(
        '是（已锁定）',
        sequence({
          label: '已暂停', base: '基准：11月12日 确认完成', rounds: ROUNDS.map((r, i) => (i === 1 ? [r[0], r[1], '到期 11月16日 · 已逾期', badge('Neutral', '未达标')] : r)),
          note: '恢复后继续第 2 轮，不重新开始，也不补齐逾期轮次；到期日仍按已确认的复习完成日期推导，可能已逾期。', actions: [['Secondary', '恢复复习']],
        }),
      ),
    ),
    tile(
      '复习序列 · 已结束（06 Q25.3）',
      440,
      reviewCard(
        '是（已锁定）',
        sequence({
          label: '已结束', base: '基准：9月1日 确认完成',
          rounds: [['第 1 轮', '1 天', '到期 9月2日', PASSED('9月2日')], ['第 2 轮', '3 天', '到期 9月5日', PASSED('9月5日')], ['第 3 轮', '7 天', '到期 9月12日', PASSED('9月12日')], ['第 4 轮', '14 天', '到期 9月26日', PASSED('9月26日')], ['第 5 轮', '30 天', '到期 10月26日', PASSED('10月26日')]],
          note: '五轮全部达标，不能通过恢复新增轮次。',
        }),
      ),
    ),
    tile(
      '复习序列 · 撤销后再次完成：新序列与已作废序列（06 Q22.1–22.2）',
      440,
      reviewCard(
        '是（已锁定）',
        sequence({ label: '进行中', base: '基准：11月18日 确认完成', rounds: [['第 1 轮', '1 天', '到期 11月19日', null], ...ROUNDS.slice(1).map(([n, g]) => [n, g, `上一轮完成后 ${g}`, null])], actions: [['Link', '调整剩余间隔'], ['Ghost', '暂停复习']] }),
        divider(),
        row('Voided', { gap: 8, h: 32 }, T('已作废的复习序列', { size: 'sm', color: 'foreground-soft' }), badge('Neutral', '已作废'), spacer(), T('11月17日 作废 · 第 1 轮已达标', { size: 'xs', color: 'muted-foreground', name: 'Meta' }), Icon('chevron-down', 16, 'muted-foreground')),
      ),
    ),
    tile('调整剩余复习间隔（Popover/Panel Kind=Edit，06 Q11.3）', 440, intervalPanel()),
    tile(
      '页头 · 更多菜单（05 Q3.5、Q14：归档只用于已完成或已取消，永久删除只在 Web 且有阻断项检查）',
      912,
      row(
        'Menus',
        { gap: 24, items: 'start' },
        Frame({ name: 'Open', flex: 'col', gap: 6, w: 'hug', h: 'hug' }, T('待办、已暂停', { size: 'xs', color: 'muted-foreground' }), menuBox('Menu/待办', [['Danger', '永久删除', 'Hover']])),
        Frame({ name: 'Closed', flex: 'col', gap: 6, w: 'hug', h: 'hug' }, T('已完成、已取消', { size: 'xs', color: 'muted-foreground' }), menuBox('Menu/已结束', [['Default', '归档'], ['Danger', '永久删除']])),
        Frame({ name: 'Archived', flex: 'col', gap: 6, w: 'hug', h: 'hug' }, T('已归档', { size: 'xs', color: 'muted-foreground' }), menuBox('Menu/已归档', [['Danger', '永久删除']])),
      ),
    ),
    tile('确认任务完成 · 确认中（防止重复提交）', 520, completeDialog('Loading')),
    tile('确认任务完成 · 确认失败（保留内容并显示错误）', 520, completeDialog('Error')),
    // ticket 54 G12：执行历史「加载更多」的加载中与失败（卡片底部）
    // 两种状态放在同一格：换行布局中分成两格时，第二格会压在上一行的高弹窗上
    tile(
      '执行历史 · 加载更多：加载中；失败（已显示的记录保留，可重试）',
      912,
      card('Execution history', { gap: 0, py: 4 }, historyFooter('loading')),
      card('Execution history', { gap: 0, py: 4 }, historyFooter('failed')),
    ),
  ]
  return Frame({ name: 'task-detail / 局部状态', flex: 'row', wrap: true, items: 'start', gap: 40, rowGap: 40, w: W * 2 + 160, h: 'hug', p: 40, bg: col('background') }, tiles)
}

const W = 1440
const H = 900
// 变体从第 2 格开始（第 1 格是「从日计划进入」，在 y 1100），每行 4 张；从 y 1400 起排，避开高 1208 的「1366 / 全高」
const VY = 1400
export const TASK_DETAIL_VARIANTS = [
  ...VARIANT_LIST.map(([name, st], k) => {
    const i = k + 1
    const full = `task-detail / 变体 / ${name}`
    return { name: full, width: W, x: (i % 4) * (W + 160), y: VY + Math.floor(i / 4) * (H + 200), jsx: () => taskDetail({ width: W, height: H, name: full, st }) }
  }),
  { name: 'task-detail / 局部状态', width: W * 2 + 160, x: 0, y: VY + Math.ceil((VARIANT_LIST.length + 1) / 4) * (H + 200), jsx: localSheet },
  ...TALL_LIST.map(([name, st], k) => {
    const full = `task-detail / 变体 / ${name}`
    return { name: full, width: W, x: (4 + k) * (W + 160), y: VY, jsx: () => taskDetail({ width: W, name: full, st }) }
  }),
]

// 日计划中的入口（ticket 33 用户决定 1）：右栏计划项名称悬停显示下划线与悬停说明，点击整页进入任务详情；已确认画板不变，只新增这一张变体。
// 悬停说明放在名称上方（底边距名称 4px），不遮住名称与下方的目标、活动标签；放在 day-plan 页
export const TITLE_TIP_GAP = 4
const TITLE_TOP = WORKSPACE_TOP + 16
const ENTRY = { titleHover: true, tooltip: { x: 978 + 16, y: TITLE_TOP - TITLE_TIP_GAP - TOOLTIP_H, title: '打开任务详情', meta: '整页打开，返回后恢复本日的选中项' } }
export const TASK_DETAIL_DAY_PLAN_VARIANTS = [
  { name: 'day-plan / 变体 / 任务名称悬停 进入任务详情', width: 1440, x: 3200, y: 11600, jsx: () => dayPlan({ width: 1440, height: 900, name: 'day-plan / 变体 / 任务名称悬停 进入任务详情', st: ENTRY }) },
]
