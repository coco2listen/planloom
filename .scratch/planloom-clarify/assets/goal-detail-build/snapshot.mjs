// snapshot 页面画板（snapshot 设计 ticket 41）。
// 设计依据：07 Q1（单个文件、滚动窗口：生成时业务日期之前 6 天、当天、之后全部已有正式计划的业务日期；页内按日期分区、用锚点导航）、
// Q2（内容闭合清单与隐私提示）、Q2.7（自包含：不依赖网络、CDN、在线字体与远程脚本）、Q4（固定在规划空间 snapshot/ 目录）。
// 本页是离线静态文件，不是 Spring Boot 路由：没有主导航、连接状态与任何操作入口；视觉上是一份可直接阅读的文档。
// 日期分区的内容与 day-plan、day-review 一致（起止时间、跨午夜、任务名称、所属目标、预计时长、执行状态、累计实际耗时、
// 进度自估、备注与反馈、计划外记录、复盘状态），但全部只读。
// 示例数据（不是需求事实）：2026-11-18 22:41（Asia/Shanghai）生成，业务日期 2026-11-18；窗口 11月12日–11月19日，共 8 个业务日期。
import { Frame, T, Icon, col, rad } from './lib.mjs'
import { row, spacer, divider, badge } from './page.mjs'
import { brandMark, EXEC } from './components.mjs'

const PAPER_W = 960
const PAD = 32
const INNER_W = PAPER_W - PAD * 2
const INDEX_W = (INNER_W - 7 * 8) / 8

// 生成时间与业务日期（示例）
const GENERATED_AT = '2026-11-18 22:41 (Asia/Shanghai)'
const BUSINESS_DAY = '2026 年 11 月 18 日 星期三'

// ---------- 示例数据 ----------
// status：EXEC 的四态；actual：累计实际耗时（未结束的执行时段不计入）；progress：用户自估的进度（选填）
// task：计划外记录关联的任务；note / feedback：自由文本（「包含备注与反馈」关闭时整页移除）
const DAYS = [
  {
    date: '11月12日',
    weekday: '星期四',
    version: 2,
    review: { confirmed: true, at: '11月13日 03:40' },
    items: [
      { time: '08:30–09:20', dur: '50 分钟', title: 'MySQL 索引原理', goal: 'Java 后端', status: 'Done', actual: '50 分钟', progress: '100%', note: '先看了 B+ 树页结构，覆盖索引留到下一轮' },
      { time: '09:30–11:00', dur: '1 小时 30 分', title: '实现订单接口', goal: 'Java 后端', status: 'Done', actual: '1 小时 25 分', progress: '90%', feedback: '位置「公司工位」；问题「取消订单的幂等键还没想清楚」' },
      { time: '11:10–12:00', dur: '50 分钟', title: '刷 MySQL 面试题', goal: 'Java 后端', status: 'Undone', actual: '45 分钟', progress: '40%', note: '只做完 12 道，锁相关的题目留到明天', feedback: '快捷反馈「时间不够」' },
      { time: '23:30–次日 00:15', dur: '45 分钟', title: '整理面试笔记', goal: 'Java 后端', status: 'Done', actual: '45 分钟', progress: '60%', note: '把索引与事务的要点合并成一页' },
    ],
    unplanned: [{ time: '12:40–13:10', dur: '30 分钟', cat: '实践', title: '排查本地 MySQL 连接问题', task: '实现订单接口', note: '连接池参数与文档不一致' }],
  },
  {
    date: '11月13日',
    weekday: '星期五',
    version: 1,
    review: { confirmed: true, at: '11月14日 09:20' },
    items: [
      { time: '08:30–09:20', dur: '50 分钟', title: '复习 JVM 内存模型', goal: 'Java 后端', status: 'Done', actual: '50 分钟', progress: '80%', feedback: '位置「图书馆」' },
      { time: '09:30–11:00', dur: '1 小时 30 分', title: '完善订单查询接口', goal: 'Java 后端', status: 'Done', actual: '1 小时 20 分', progress: '100%' },
      { time: '14:00–15:00', dur: '1 小时', title: '阅读《高性能 MySQL》第 5 章', goal: 'Java 后端', status: 'Undone', actual: '40 分钟', progress: '30%', note: '只读到索引选择性一节' },
    ],
    unplanned: [],
  },
  {
    date: '11月14日',
    weekday: '星期六',
    version: null,
    review: { confirmed: false, at: null },
    items: [],
    unplanned: [{ time: '10:00–10:30', dur: '30 分钟', cat: '复习', title: '回看 JVM 内存模型笔记', task: 'JVM 内存模型', note: '复习第 1 轮，标记了 3 个待补的点' }],
  },
  {
    date: '11月15日',
    weekday: '星期日',
    version: 1,
    review: { confirmed: true, at: '11月15日 22:35' },
    items: [
      { time: '09:00–10:30', dur: '1 小时 30 分', title: '整理订单服务的接口文档', goal: 'Java 后端', status: 'Done', actual: '1 小时 30 分', progress: '100%' },
      { time: '15:00–15:50', dur: '50 分钟', title: '刷 MySQL 面试题', goal: 'Java 后端', status: 'Done', actual: '50 分钟', progress: '70%' },
    ],
    unplanned: [{ time: '20:00–20:40', dur: '40 分钟', cat: '运动', title: '散步', task: null, note: null }],
  },
  {
    date: '11月16日',
    weekday: '星期一',
    version: 3,
    review: { confirmed: true, at: '11月17日 03:20' },
    items: [
      { time: '08:30–09:20', dur: '50 分钟', title: 'MySQL 索引原理', goal: 'Java 后端', status: 'Done', actual: '50 分钟', progress: '100%', note: '复习第 2 轮达标' },
      { time: '09:30–11:00', dur: '1 小时 30 分', title: '实现订单接口', goal: 'Java 后端', status: 'Done', actual: '1 小时 25 分', progress: '90%', feedback: '位置「公司工位」' },
      { time: '11:10–12:00', dur: '50 分钟', title: '刷 MySQL 面试题', goal: 'Java 后端', status: 'Undone', actual: '45 分钟', progress: '40%', note: '明天先做两道锁相关的题', feedback: '快捷反馈「时间不够」' },
      { time: '13:30–14:10', dur: '40 分钟', title: 'Docker 入门：镜像与容器', goal: 'DevOps', status: 'InProgress', actual: '45 分钟', progress: '60%', feedback: '问题「容器网络模式容易混淆」；处置意愿「继续」' },
    ],
    unplanned: [
      { time: '12:40–13:10', dur: '30 分钟', cat: '实践', title: '排查本地 MySQL 连接问题', task: '实现订单接口', note: null },
      { time: '17:20–17:50', dur: '30 分钟', cat: '复习', title: '回看 JVM 内存模型笔记', task: 'JVM 内存模型', note: '复习第 1 轮' },
    ],
  },
  {
    date: '11月17日',
    weekday: '星期二',
    version: 2,
    review: { confirmed: true, at: '11月18日 02:10' },
    items: [
      { time: '08:30–09:20', dur: '50 分钟', title: '复习索引选择性', goal: 'Java 后端', status: 'Done', actual: '50 分钟', progress: '100%' },
      { time: '09:30–11:00', dur: '1 小时 30 分', title: '编写订单服务单元测试', goal: 'Java 后端', status: 'Done', actual: '1 小时 30 分', progress: '100%' },
      { time: '14:00–15:00', dur: '1 小时', title: '背面试题：事务隔离级别', goal: 'Java 后端', status: 'Undone', actual: '35 分钟', progress: '30%', note: '隔离级别与 MVCC 的关系还要再看' },
    ],
    unplanned: [],
  },
  {
    date: '11月18日',
    weekday: '星期三',
    version: 1,
    review: { confirmed: false, at: null },
    items: [
      { time: '08:30–09:20', dur: '50 分钟', title: 'MySQL 索引原理', goal: 'Java 后端', status: 'Done', actual: '50 分钟', progress: '100%' },
      { time: '09:30–11:00', dur: '1 小时 30 分', title: '实现订单取消接口', goal: 'Java 后端', status: 'Done', actual: '1 小时 20 分', progress: '90%', note: '幂等键复用订单号与操作类型' },
      { time: '19:00–20:30', dur: '1 小时 30 分', title: '算法练习：二叉树遍历', goal: 'Java 后端', status: 'Done', actual: '1 小时 30 分', progress: '60%' },
    ],
    unplanned: [],
  },
  {
    date: '11月19日',
    weekday: '星期四',
    version: 1,
    review: { confirmed: false, at: null },
    items: [
      { time: '08:30–09:20', dur: '50 分钟', title: '复习 MySQL 锁机制', goal: 'Java 后端', status: 'NotStarted', actual: null, progress: null },
      { time: '09:30–11:00', dur: '1 小时 30 分', title: '实现订单取消接口', goal: 'Java 后端', status: 'NotStarted', actual: null, progress: null },
      { time: '15:00–16:00', dur: '1 小时', title: '整理面试笔记', goal: 'Java 后端', status: 'NotStarted', actual: null, progress: null },
    ],
    unplanned: [],
  },
]

// 「包含备注与反馈」开关：关闭时整页不出现备注与反馈（07 Q2.4）
let S = {}
const showNotes = () => S.notes !== false

// ---------- 文档头 ----------
function notice() {
  return Frame(
    { name: 'Stale notice', flex: 'row', items: 'start', gap: 10, w: 'fill', h: 'hug', p: 12, bg: col('warning-soft'), rounded: rad('md') },
    Frame({ name: 'Icon wrap', flex: 'row', items: 'center', w: 16, h: 20 }, Icon('triangle-alert', 16, 'warning')),
    Frame(
      { name: 'Body', flex: 'col', gap: 4, w: 'fill', h: 'hug' },
      T('只反映生成时已保存的事实，可能已过期', { size: 'sm', weight: 600, color: 'warning', name: 'Title' }),
      T('快照生成后不会再更新。需要在 Web 中查看或修改时，请在终端运行 planloom start 恢复服务，再打开 Planloom；以恢复后的数据为准。', { size: 'sm', color: 'warning', w: 'fill', name: 'Text' }),
    ),
  )
}

function privacy() {
  return row(
    'Privacy',
    { gap: 8, items: 'start', w: 'fill' },
    Frame({ name: 'Icon wrap', flex: 'row', items: 'center', w: 16, h: 18 }, Icon('lock', 14, 'muted-foreground')),
    T(
      showNotes()
        ? '快照是保存在本机的 HTML 文件，可直接用浏览器打开，也可能被他人读取；其中包含计划、备注等私人信息，请勿上传或分享。'
        : '快照是保存在本机的 HTML 文件，可直接用浏览器打开，也可能被他人读取；其中包含任务名称、目标名称等文本，可能仍含私人信息，请勿上传或分享。',
      { size: 'xs', color: 'muted-foreground', w: 'fill', name: 'Text' },
    ),
  )
}

function documentHeader() {
  return Frame(
    { name: 'Document header', flex: 'col', gap: 16, w: 'fill', h: 'hug' },
    Frame(
      { name: 'Title block', flex: 'col', gap: 10, w: 'fill', h: 'hug' },
      row('Masthead', { gap: 10, items: 'center', w: 'fill' }, brandMark(28), T('Planloom', { size: '2xl', weight: 600, name: 'Brand name' }), spacer(), badge('Neutral', '只读 · 离线')),
      T('日计划快照', { size: '3xl', weight: 600, name: 'Document title' }),
      row(
        'Generated',
        { gap: 10, items: 'center', wrap: true, rowGap: 4, w: 'fill' },
        T(`生成于 ${GENERATED_AT}`, { size: 'sm', color: 'foreground-soft', name: 'Generated at' }),
        Frame({ name: 'Separator', w: 1, h: 12, bg: col('border-strong') }),
        T(`业务日期 ${BUSINESS_DAY}`, { size: 'sm', color: 'foreground-soft', name: 'Business day' }),
      ),
    ),
    notice(),
    privacy(),
  )
}

// ---------- 日期索引（锚点导航）----------
// 8 个等宽日期格；只显示显式日期与星期，不使用「今天」「明天」（07 Q2.2）
function dateIndex() {
  return Frame(
    { name: 'Date index', flex: 'col', gap: 10, w: 'fill', h: 'hug' },
    row(
      'Index header',
      { gap: 8, items: 'center', w: 'fill' },
      T('日期索引', { size: 'xs', weight: 600, color: 'muted-foreground', name: 'Index title' }),
      spacer(),
      T(`覆盖 ${DAYS[0].date}–${DAYS[DAYS.length - 1].date}，共 ${DAYS.length} 个业务日期`, { size: 'xs', color: 'muted-foreground', name: 'Index range' }),
    ),
    row(
      'Index tiles',
      { gap: 8, items: 'stretch', w: 'fill' },
      DAYS.map((d) =>
        Frame(
          { name: `Index/${d.date}`, flex: 'col', gap: 2, w: INDEX_W, h: 'hug', px: 10, py: 8, bg: col('secondary'), rounded: rad('md') },
          T(d.date, { size: 'sm', weight: 500, name: 'Date' }),
          T(d.weekday, { size: 'xs', color: 'muted-foreground', name: 'Weekday' }),
        ),
      ),
    ),
  )
}

// ---------- 日期分区 ----------
function status(s) {
  const [dot, label] = EXEC[s]
  return row('Status', { gap: 6, items: 'center', w: 'hug' }, Frame({ name: 'Dot', w: 7, h: 7, rounded: rad('full'), bg: col(dot) }), T(label, { size: 'sm', color: 'foreground', name: 'Status label' }))
}

function itemRow(it) {
  const facts = [it.actual ? `实际 ${it.actual}` : '未记录耗时', it.progress ? `进度 ${it.progress}` : null].filter(Boolean).join(' · ')
  return Frame(
    { name: `Item/${it.time}`, flex: 'row', items: 'start', gap: 12, w: 'fill', h: 'hug', py: 10 },
    Frame({ name: 'Time', flex: 'col', gap: 0, w: 128, h: 'hug' }, T(it.time, { size: 'base', weight: 500, name: 'Range' }), T(it.dur, { size: 'xs', color: 'muted-foreground', name: 'Duration' })),
    Frame(
      { name: 'Body', flex: 'col', gap: 4, w: 'fill', h: 'hug' },
      T(it.title, { size: 'base', weight: 500, name: 'Title' }),
      T(it.goal, { size: 'xs', color: 'muted-foreground', name: 'Goal' }),
      showNotes() && it.note ? T(`备注：${it.note}`, { size: 'xs', color: 'foreground-soft', name: 'Note', w: 'fill' }) : null,
      showNotes() && it.feedback ? T(`反馈：${it.feedback}`, { size: 'xs', color: 'foreground-soft', name: 'Feedback', w: 'fill' }) : null,
    ),
    Frame({ name: 'Facts', flex: 'col', gap: 3, w: 184, h: 'hug' }, status(it.status), T(facts, { size: 'xs', color: 'muted-foreground', name: 'Meta', w: 'fill' })),
  )
}

function unplannedRow(u) {
  const meta = [u.cat, u.task ? `关联任务：${u.task}` : null].filter(Boolean).join(' · ')
  return Frame(
    { name: `Unplanned/${u.time}`, flex: 'row', items: 'start', gap: 12, w: 'fill', h: 'hug', py: 8 },
    Frame({ name: 'Time', flex: 'col', gap: 0, w: 128, h: 'hug' }, T(u.time, { size: 'base', weight: 500, name: 'Range' }), T(u.dur, { size: 'xs', color: 'muted-foreground', name: 'Duration' })),
    Frame(
      { name: 'Body', flex: 'col', gap: 4, w: 'fill', h: 'hug' },
      T(u.title, { size: 'base', weight: 500, name: 'Title' }),
      T(meta, { size: 'xs', color: 'muted-foreground', name: 'Meta' }),
      showNotes() && u.note ? T(`备注：${u.note}`, { size: 'xs', color: 'foreground-soft', name: 'Note', w: 'fill' }) : null,
    ),
  )
}

function daySection(d) {
  const planBadge = d.version ? badge('Info', `已发布 · 第 ${d.version} 版`, 'Soft', 'Md') : badge('Neutral', '未发布正式计划', 'Soft', 'Md')
  const reviewBadge = d.review.confirmed ? badge('Success', '复盘 · 已确认', 'Soft', 'Md') : badge('Neutral', '复盘 · 未确认', 'Soft', 'Md')
  return Frame(
    { name: `Day/${d.date}`, flex: 'col', gap: 12, w: 'fill', h: 'hug' },
    row(
      'Day header',
      { gap: 10, items: 'center', w: 'fill' },
      T(d.date, { size: '2xl', weight: 600, name: 'Date' }),
      T(d.weekday, { size: 'base', color: 'muted-foreground', name: 'Weekday' }),
      spacer(),
      planBadge,
      reviewBadge,
      d.review.confirmed ? T(d.review.at, { size: 'xs', color: 'muted-foreground', name: 'Review time' }) : null,
    ),
    d.version ? null : T('该业务日没有正式计划。', { size: 'sm', color: 'muted-foreground', name: 'No plan' }),
    d.items.length
      ? Frame({ name: 'Plan items', flex: 'col', w: 'fill', h: 'hug' }, d.items.flatMap((it, i) => [i ? divider() : null, itemRow(it)]))
      : null,
    d.unplanned.length
      ? Frame(
          { name: 'Unplanned', flex: 'col', gap: 8, w: 'fill', h: 'hug', pt: 4 },
          divider(),
          T('计划外活动', { size: 'xs', weight: 600, color: 'muted-foreground', name: 'Unplanned title' }),
          d.unplanned.flatMap((u, i) => [i ? divider() : null, unplannedRow(u)]),
        )
      : null,
  )
}

function days() {
  return Frame({ name: 'Days', flex: 'col', gap: 24, w: 'fill', h: 'hug' }, DAYS.flatMap((d, i) => [i ? divider() : null, daySection(d)]))
}

function paper() {
  return Frame(
    { name: 'Paper', flex: 'col', gap: 24, w: PAPER_W, h: 'hug', p: PAD, bg: col('card'), stroke: col('border'), rounded: rad('lg') },
    documentHeader(),
    divider(),
    dateIndex(),
    divider(),
    days(),
  )
}

// st：notes（false 为「包含备注与反馈」关闭）
export function snapshot({ width, height, name, st = {} }) {
  S = st
  const page = Frame(
    { name, flex: 'col', items: 'center', w: width, h: height ?? 'hug', bg: col('background'), px: 32, py: 32, overflow: height ? 'hidden' : undefined },
    paper(),
  )
  S = {}
  return page
}

export const SNAPSHOT_ARTBOARDS = [
  { name: 'snapshot / 1440×900', width: 1440, x: 0, y: 0, jsx: () => snapshot({ width: 1440, height: 900, name: 'snapshot / 1440×900' }) },
  { name: 'snapshot / 1366×768', width: 1366, x: 1600, y: 0, jsx: () => snapshot({ width: 1366, height: 768, name: 'snapshot / 1366×768' }) },
  { name: 'snapshot / 1440 / 全高', width: 1440, x: 3126, y: 0, jsx: () => snapshot({ width: 1440, name: 'snapshot / 1440 / 全高' }) },
]

// 状态变体：「包含备注与反馈」关闭（07 Q2.4）是唯一的配置项；关闭后整页移除备注与反馈自由文本，
// 隐私提示相应改为「任务名称、目标名称等文本」，仍然提示可能含私人信息（07 Q2.5）
export const SNAPSHOT_VARIANTS = [
  {
    name: 'snapshot / 变体 / 不包含备注与反馈',
    width: 1440,
    x: 0,
    y: 3900,
    jsx: () => snapshot({ width: 1440, height: 900, name: 'snapshot / 变体 / 不包含备注与反馈', st: { notes: false } }),
  },
]
