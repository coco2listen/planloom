// 从零重建 docs/design/frontend/planloom.fig：种子文档 → 令牌 → Components 页 → 各页面画板（goal-detail、day-plan、day-draft、day-review、day-versions、task-detail、task-list、goal-list）。
// 用法：node build.mjs --out <file.fig> [--pages <页面...>] [--snapshot <file.json>]
//   --pages：只构建 Components 页与所列页面（含其状态变体），实测只针对所构建的画板；用于迭代，不能写入 docs/design/frontend/planloom.fig。
//   --snapshot：把全部画板与 Components 分区的生成 JSX 及令牌、图标输入的摘要写入 JSON（不启动 OpenPencil，与 --pages 无关），
//     供 docs/design/frontend/tools/jsx-diff.mjs 与 check-text.mjs --changed 找出变化的画板；只给 --snapshot 时不构建。
// 警告：从零重建，输出文件中构建脚本之外的内容（例如之后直接在 .fig 中设计的页面）会被覆盖。
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { HERE, ROOT, tool, evalJs, pageId, nodeId, Frame, col, writeJson } from './lib.mjs'
import { SECTIONS, NAV_WIDTH } from './components.mjs'
import { ARTBOARDS } from './page.mjs'
import { VARIANTS } from './variants.mjs'
import { DAY_PLAN_ARTBOARDS, WORKSPACE_TOP, TOOLTIP_H } from './day-plan.mjs'
import { DAY_DRAFT_ARTBOARDS } from './day-draft.mjs'
import { DAY_PLAN_VARIANTS, DAY_PLAN_BATCH4_VARIANTS, DAY_PLAN_BATCH5_VARIANTS, FIXED_TIP_BOARD } from './day-plan-variants.mjs'
import { DAY_DRAFT_VARIANTS } from './day-draft-variants.mjs'
import { DAY_REVIEW_ARTBOARDS } from './day-review.mjs'
import { DAY_REVIEW_VARIANTS, DAY_PLAN_REVIEW_VARIANTS, REVIEW_TIP_BOARD } from './day-review-variants.mjs'
import { DAY_VERSIONS_ARTBOARDS, DAY_VERSIONS_VARIANTS } from './day-versions.mjs'
import { TASK_DETAIL_ARTBOARDS, TASK_DETAIL_VARIANTS, TASK_DETAIL_DAY_PLAN_VARIANTS, TITLE_TIP_GAP } from './task-detail.mjs'
import { TASK_LIST_ARTBOARDS, TASK_LIST_VARIANTS, TASK_COLUMNS, FILTER_TOP, POPOVER_GAP } from './task-list.mjs'
import { GOAL_LIST_ARTBOARDS, GOAL_LIST_VARIANTS, GOAL_COLUMNS } from './goal-list.mjs'
import { SCHEDULE_ARTBOARDS, SCHEDULE_SLOT_COUNT, SCHEDULE_BAND_SEGMENT_COUNT } from './schedule.mjs'
import { SCHEDULE_VARIANTS } from './schedule-variants.mjs'
import { RULES_ARTBOARDS } from './rules.mjs'
import { RULES_VARIANTS } from './rules-variants.mjs'
import { STATS_ARTBOARDS } from './stats.mjs'
import { STATS_VARIANTS } from './stats-variants.mjs'
import { SETTINGS_ARTBOARDS, SETTINGS_VARIANTS, SETTINGS_CONTENT_WIDTH, SETTINGS_GAP, SETTINGS_NAV_WIDTH } from './settings.mjs'
import { SETUP_ARTBOARDS, SETUP_VARIANTS, NOT_INITIALIZED_DAY_PLAN_BOARD } from './setup.mjs'
import { SNAPSHOT_ARTBOARDS, SNAPSHOT_VARIANTS } from './snapshot.mjs'

// 设计页面与其画板；新增页面在此登记
const PAGES = [
  ['goal-detail', [...ARTBOARDS, ...VARIANTS]],
  ['day-plan', [...DAY_PLAN_ARTBOARDS, ...DAY_PLAN_VARIANTS, ...DAY_PLAN_REVIEW_VARIANTS, ...TASK_DETAIL_DAY_PLAN_VARIANTS, NOT_INITIALIZED_DAY_PLAN_BOARD, ...DAY_PLAN_BATCH4_VARIANTS, ...DAY_PLAN_BATCH5_VARIANTS]],
  ['day-draft', [...DAY_DRAFT_ARTBOARDS, ...DAY_DRAFT_VARIANTS]],
  ['day-review', [...DAY_REVIEW_ARTBOARDS, ...DAY_REVIEW_VARIANTS]],
  ['day-versions', [...DAY_VERSIONS_ARTBOARDS, ...DAY_VERSIONS_VARIANTS]],
  ['task-detail', [...TASK_DETAIL_ARTBOARDS, ...TASK_DETAIL_VARIANTS]],
  ['task-list', [...TASK_LIST_ARTBOARDS, ...TASK_LIST_VARIANTS]],
  ['goal-list', [...GOAL_LIST_ARTBOARDS, ...GOAL_LIST_VARIANTS]],
  ['schedule', [...SCHEDULE_ARTBOARDS, ...SCHEDULE_VARIANTS]],
  ['rules', [...RULES_ARTBOARDS, ...RULES_VARIANTS]],
  ['stats', [...STATS_ARTBOARDS, ...STATS_VARIANTS]],
  ['settings', [...SETTINGS_ARTBOARDS, ...SETTINGS_VARIANTS]],
  ['setup', [...SETUP_ARTBOARDS, ...SETUP_VARIANTS]],
  ['snapshot', [...SNAPSHOT_ARTBOARDS, ...SNAPSHOT_VARIANTS]],
]

const args = process.argv.slice(2)
const opt = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined)
const optList = (flag) => {
  if (!args.includes(flag)) return undefined
  const rest = args.slice(args.indexOf(flag) + 1)
  const end = rest.findIndex((a) => a.startsWith('--'))
  return end < 0 ? rest : rest.slice(0, end)
}

const SNAPSHOT = opt('--snapshot')
if (SNAPSHOT) {
  const boards = PAGES.flatMap(([page, abs]) => abs.map((ab) => [ab.name, { page, x: ab.x, y: ab.y, jsx: ab.jsx() }]))
  const dup = boards.map(([n]) => n).filter((n, i, all) => all.indexOf(n) !== i)
  if (dup.length) throw new Error(`画板重名：${dup.join('、')}`)
  const sha = (f) => createHash('sha256').update(readFileSync(join(HERE, f))).digest('hex')
  writeJson(SNAPSHOT, {
    inputs: { 'tokens.tokens.json': sha('tokens.tokens.json'), 'icons.lucide.json': sha('icons.lucide.json') },
    sections: Object.fromEntries(SECTIONS.map(([, fn]) => [fn.sectionName, fn()])),
    boards: Object.fromEntries(boards),
  })
  console.log(`JSX 快照：${SECTIONS.length} 个分区、${boards.length} 张画板 → ${SNAPSHOT}`)
}

// 从零重建会覆盖整个 .fig（包括之后直接在 .fig 中新增的页面），所以必须显式给出 --out
if (!args.includes('--out')) {
  if (SNAPSHOT) process.exit(0)
  throw new Error('必须用 --out 指定输出文件；写入 docs/design/frontend/planloom.fig 前确认其中没有构建脚本之外的修改')
}
const OUT = opt('--out')
const ONLY = optList('--pages')
if (ONLY) {
  const unknown = ONLY.filter((p) => !PAGES.some(([n]) => n === p))
  if (!ONLY.length || unknown.length) throw new Error(`--pages 需要页面名（${PAGES.map(([n]) => n).join('、')}），未知：${unknown.join('、')}`)
  // 部分构建不能覆盖产物；按真实路径比较，相对路径、绝对路径与符号链接都会被识别
  const real = (f) => (existsSync(f) ? realpathSync(f) : join(realpathSync(dirname(resolve(f))), basename(f)))
  if (real(OUT) === real(join(ROOT, 'docs/design/frontend/planloom.fig'))) throw new Error('带 --pages 时不能写入 docs/design/frontend/planloom.fig')
}
// 本次构建的页面；不带 --pages 时为全部页面
const BUILT = PAGES.filter(([n]) => !ONLY || ONLY.includes(n))
const built = new Set(BUILT.flatMap(([, boards]) => boards.map((ab) => ab.name)))
const only = (boards) => boards.filter((ab) => built.has(ab.name))
const work = join(mkdtempSync(join(tmpdir(), 'pl-fig-')), 'planloom.fig')
const t0 = Date.now()
const log = (m) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s] ${m}`)

// 1. 种子文档：OpenPencil 没有 headless 新建命令，用最小 HTML 导入后删掉导入页
const seed = join(tmpdir(), 'pl-seed.html')
writeFileSync(seed, '<html><body><div>seed</div></body></html>')
execFileSync('openpencil', ['import', seed, '-o', work], { stdio: 'ignore' })
tool(work, 'create_page', { name: 'Components' })
for (const [name] of BUILT) tool(work, 'create_page', { name })
tool(work, 'delete_node', { id: pageId(work, 'DOM/CSS') })
log('种子文档完成')

// 2. 令牌
const tokens = readFileSync(join(HERE, 'tokens.tokens.json'), 'utf8')
const imp = tool(work, 'import_design_tokens', { files: [{ path: 'Planloom/Light.tokens.json', text: tokens }] })
if (imp.skipped?.length || imp.issues?.length) console.warn('令牌导入问题：', JSON.stringify(imp).slice(0, 1500))
log(`令牌导入：新增 ${imp.added}`)

// 3. Components 页
const comps = pageId(work, 'Components')
tool(work, 'render', { parent_id: comps, x: 0, y: 0, jsx: Frame({ name: 'Components', flex: 'col', gap: 64, p: 64, w: 'hug', h: 'hug', bg: col('background') }) })
// 0.16.0 重新打开文件时，被实例首次引用的组件变体会挪到组件集最前，子项按新顺序重排，组件集「按内容收缩」的尺寸却仍按文件内顺序计算，
// 换行组件集因此溢出（如 Field/Input）。所以每个分区渲染后、还没有实例引用其中的组件时，组件集一律改为不用自动布局，按渲染时的坐标与尺寸固定。
// 颜色令牌的网格（Swatches）渲染后宽度只有 100，同样固定为子项实际范围
// 根框 ID 由上一分区的固定脚本返回（少一次按名称查找的整文件加载）；脚本先核对分区确实渲染在该根框内
let root = nodeId(work, 'Components', 'Components')
for (const [i, [key, fn]] of SECTIONS.entries()) {
  tool(work, 'render', { parent_id: root, insert_index: i, jsx: fn() })
  const pin = evalJs(work, `(() => {
    const sec = figma.root.findAll(n => n.type === "FRAME" && n.name === ${JSON.stringify(fn.sectionName)})[0];
    if (sec.parent.id !== ${JSON.stringify(root)} || sec.parent.name !== "Components") throw new Error(sec.name + " 不在 Components 根框内：" + sec.parent.name);
    return { root: sec.parent.id, pinned: sec.findAll(n => n.type === "COMPONENT_SET" || n.name === "Swatches").map(s => {
      const kids = s.children.map(c => [c, c.x, c.y]);
      // 子项必须仍是渲染顺序（逐行从左到右），否则说明已被重排，固定下来的就不是目录顺序
      kids.forEach(([c, x, y], j) => { if (j && !(y > kids[j - 1][2] || (y === kids[j - 1][2] && x > kids[j - 1][1]))) throw new Error(s.name + " 的子项已被重排：" + c.name) });
      const w = s.name === "Swatches" ? Math.max(...kids.map(([c, x]) => x + c.width)) : s.width;
      const h = s.name === "Swatches" ? Math.max(...kids.map(([c, , y]) => y + c.height)) : s.height;
      s.layoutMode = "NONE";
      kids.forEach(([c, x, y]) => { c.x = x; c.y = y });
      s.resize(w, h);
      return s.name + " " + w + "×" + h;
    }) };
  })()`, { write: true })
  root = pin.root
  const { pinned } = pin
  log(`Components：${key}${pinned.length ? `（固定 ${pinned.join('、')}）` : ''}`)
}

// 弹窗与浮层的内容区设为插槽：实例可放自己的内容
const slotIds = evalJs(work, `figma.root.findAll(n => n.type === "FRAME" && n.name.startsWith("Slot/") && n.parent && n.parent.type === "COMPONENT" || (n.type === "FRAME" && n.name.startsWith("Slot/") && n.parent && n.parent.parent && n.parent.parent.type === "COMPONENT")).map(n => n.id)`)
for (const id of slotIds) tool(work, 'create_slot', { id })
log(`插槽：${slotIds.length} 个`)

// 4. 页面画板：每次 tool 调用都要启动 OpenPencil 并加载整个文件，所以每个页面只渲染一次——各画板先渲染进一个不用自动布局的临时容器，
// 再一次移到页面上并按登记的坐标放置，顺序与逐张渲染相同
for (const [name, boards] of BUILT) {
  const page = pageId(work, name)
  // 节点 ID 在重新打开文件后会变，临时容器按名称查找
  tool(work, 'render', { parent_id: page, x: 0, y: 0, jsx: Frame({ name: 'Batch', w: 1, h: 1 }, boards.map((ab) => ab.jsx())) })
  const moved = evalJs(work, `(() => {
    const page = figma.root.children.find(p => p.name === ${JSON.stringify(name)});
    const batch = page.children.find(n => n.name === "Batch");
    const out = ${JSON.stringify(boards.map((ab) => [ab.name, ab.x, ab.y]))}.map(([name, x, y], i) => {
      const ab = batch.children[0];
      if (!ab || ab.name !== name) throw new Error("第 " + i + " 张画板应为 " + name + "，实际为 " + (ab && ab.name));
      page.appendChild(ab);
      ab.x = x; ab.y = y;
      return name;
    });
    if (batch.children.length) throw new Error("临时容器中还剩 " + batch.children.length + " 个节点");
    batch.remove();
    return out;
  })()`, { write: true })
  log(`画板：${name} ${moved.length} 张`)
}

// 把 SlotFill 中渲染好的内容移入同一挂载框里实例的插槽（JSX 实例的子节点不会进入插槽，只能事后移动）
const filled = evalJs(work, `(() => {
  const out = [];
  for (const fill of figma.root.findAll(n => n.name === "SlotFill")) {
    const mount = fill.parent;
    const inst = mount.children.find(c => c.type === "INSTANCE");
    if (!inst) throw new Error("SlotFill 旁没有实例：" + mount.name);
    for (const content of [...fill.children]) {
      const slotName = "Slot/" + content.name.slice("Fill/".length);
      const slot = inst.findOne(n => n.type === "SLOT" && n.name === slotName);
      if (!slot) throw new Error(mount.name + " 缺少插槽 " + slotName);
      slot.children.forEach(k => { k.visible = false });
      slot.appendChild(content);
      if (slotName === "Slot/Body") content.layoutSizingHorizontal = "FILL";
      out.push(mount.name + " → " + slotName);
    }
    fill.remove();
    // 重新打开文件时，父级布局按填入插槽前的实例高度计算；挂载框固定为实例实测尺寸，居中与堆叠才正确
    mount.primaryAxisSizingMode = "FIXED"; mount.counterAxisSizingMode = "FIXED";
    mount.resize(inst.width, inst.height);
    // 侧边浮层：图层不用自动布局，按触发位置与实测高度写死坐标，夹在视口内（边距 16）
    const layer = mount.parent;
    if (layer && layer.name.startsWith("Popover layer|")) {
      const [k, v] = layer.name.split("|")[1].split("=");
      const want = k === "top" ? Number(v) : Number(v) - mount.height;
      layer.layoutMode = "NONE";
      mount.x = layer.width - 32 - mount.width;
      mount.y = Math.max(16, Math.min(want, layer.height - 16 - mount.height));
      layer.name = "Popover layer";
    }
  }
  return out;
})()`, { write: true })
log(`插槽内容：${filled.length} 处`)

// 5. 安全修复：把与令牌同值的硬编码颜色（内联 SVG 描边等）绑定到变量
// 全部页面一次调用（每次调用都要重新加载整个文件）
const { pages } = tool(work, 'list_pages', {}, { write: false })
const fixIds = ['Components', ...BUILT.map(([n]) => n)].map((name) => pages.find((p) => p.name === name).id)
const fix = tool(work, 'lint_fix', { ids: fixIds, rules: ['no-hardcoded-colors'] })
log(`lint_fix：${JSON.stringify(fix).slice(0, 200)}`)

// 创建组件集、插槽及向插槽移入内容都会把相关祖先节点挪到父级最前，所以在构建最后按 SECTIONS 顺序重排分区，分区内保持「标题 → 说明 → 内容」
const order = SECTIONS.map(([, fn]) => fn.sectionName)
evalJs(work, `(() => {
  const root = figma.root.findAll(n => n.type === "FRAME" && n.name === "Components")[0];
  const names = ${JSON.stringify(order)};
  names.forEach((name, i) => {
    const sec = root.children.find(c => c.name === name);
    if (!sec) throw new Error("缺少分区 " + name);
    root.insertChild(i, sec);
    const body = sec.children.find(c => c.name === "Body");
    if (body) sec.insertChild(sec.children.length - 1, body);
  });
  // 有插槽后重新打开文件时，根框的「按内容收缩」会塌成 128×128，且被插槽内容引用的组件集会被挪到最前（0.16.0 行为）。
  // 所以根框改为不用自动布局：按顺序写死各分区坐标，并固定为实测尺寸
  let y = 64, w = 0;
  const secs = names.map(name => root.children.find(c => c.name === name));
  // 分区同理：重新打开时组件集所在的 Body 被挪到分区最前，自动布局把它叠在标题与说明上。分区改为不用自动布局，按「标题 → 说明 → 内容」写死坐标
  for (const sec of secs) {
    const body = sec.children.find(c => c.name === "Body");
    const texts = sec.children.filter(c => c !== body).sort((a, b) => b.fontSize - a.fontSize);
    const parts = [...texts, body];
    const sw = Math.max(...parts.map(c => c.width));
    sec.layoutMode = "NONE";
    let sy = 0;
    for (const c of parts) { c.x = 0; c.y = sy; sy += c.height + 12 }
    sec.resize(sw, sy - 12);
  }
  root.layoutMode = "NONE";
  for (const sec of secs) { sec.x = 64; sec.y = y; y += sec.height + 64; w = Math.max(w, sec.width) }
  root.resize(w + 128, y);
  return root.children.map(c => c.name);
})()`, { write: true })
log('Components 分区已重排')

// 局部状态汇总板含插槽实例，重新打开时「按内容收缩」的高度同样不可靠，固定为实测尺寸（goal-detail 与 task-detail 各一张）
const SHEETS = ['goal-detail / 局部状态', 'task-detail / 局部状态'].filter((n) => built.has(n))
if (SHEETS.length) evalJs(work, `${JSON.stringify(SHEETS)}.map(name => {
  const sheet = figma.root.findAll(n => n.type === "FRAME" && n.name === name)[0];
  // 横向换行布局：宽度保持固定，只让高度（交叉轴）按内容计算后再固定
  const w = sheet.width;
  sheet.counterAxisSizingMode = "AUTO";
  const h = sheet.height;
  sheet.counterAxisSizingMode = "FIXED"; sheet.resize(w, h);
  return [w, h];
})`, { write: true })

// 6–8. 实测：以下检查都只读，脚本合并为一次 eval（每次调用都要重新加载整个文件），断言按原顺序逐项执行
// 导航必须以画板中心为中心（±1px）
const navCode = `figma.root.children.flatMap(p => p.children.filter(n => n.type === "FRAME")).flatMap(ab => ab.findAll(n => n.name === "Nav" && n.parent && n.parent.name !== "Nav").slice(0, 1).map(nav => {
  const o = ab.absoluteBoundingBox, r = nav.absoluteBoundingBox;
  return [ab.name, o.width, r.x - o.x + r.width / 2, r.width];
}))`
// 7. day-plan、day-draft、day-review 与 day-versions 的默认画板三栏（时间轴、计划项、右栏）顶端对齐（±1px），且与悬停说明定位所用的 WORKSPACE_TOP 一致；1440 下列坐标与宽度符合规范
// middle：中栏的测量节点；day-review 的中栏以待核对提醒与复盘概况开头，测量整个中栏（Lists）
const measureCode = (names, middle = 'Plan items') => `figma.root.children.filter(p => ["day-plan", "day-draft", "day-review", "day-versions"].includes(p.name)).flatMap(p => p.children).filter(ab => ab.type === "FRAME" && ${JSON.stringify(names)}.includes(ab.name)).map(ab => {
  const o = ab.absoluteBoundingBox;
  const box = (name) => { const n = ab.findOne(k => k.name === name); if (!n) return null; const b = n.absoluteBoundingBox; return [Math.round(b.x - o.x), Math.round(b.y - o.y), Math.round(b.width)] };
  return [ab.name, o.width, box("Timeline"), box(${JSON.stringify(middle)}), box("Aside")];
})`
// day-versions 的宿主就是 day-plan 默认页面，三栏同样实测（ticket 32）
const COL_BOARDS = only([...DAY_PLAN_ARTBOARDS, ...DAY_DRAFT_ARTBOARDS, ...DAY_VERSIONS_ARTBOARDS])
const COL_REVIEW_BOARDS = only(DAY_REVIEW_ARTBOARDS)
// 状态变体（ticket 28、29、42）：标题提示条可把工作区整体下移，只要求各栏顶端互相对齐；没有选中对象的变体不显示右栏，计划工作区随之加宽到 1232。
// day-review 变体与默认画板一样测量整个中栏（Lists）
// day-versions 变体的宿主同样是 day-plan（右栏详情让位，栏宽保留）
// task-detail 的日计划入口变体（ticket 33）同样是 day-plan 变体
const VARIANT_BOARDS = only([...DAY_PLAN_VARIANTS, ...DAY_PLAN_BATCH4_VARIANTS, ...DAY_PLAN_BATCH5_VARIANTS, ...DAY_DRAFT_VARIANTS, ...DAY_PLAN_REVIEW_VARIANTS, ...DAY_VERSIONS_VARIANTS, ...TASK_DETAIL_DAY_PLAN_VARIANTS])
const REVIEW_VARIANT_BOARDS = only(DAY_REVIEW_VARIANTS)
// 悬停说明：不与时间轴卡片（刻度、当前时刻线、任务块）及被悬停的列表行相交，高度与定位所用的 TOOLTIP_H 一致
// 右栏计划项名称的悬停说明（ticket 33）另行检查（titleTips）
// 作息块 / 实际轨计划外块的悬停说明（批次 3）没有对应的悬停列表行，按活动悬停类别另行检查（activityTips）：不压时间轴与选中行
const TITLE_TIP_BOARDS = only(TASK_DETAIL_DAY_PLAN_VARIANTS).map((a) => a.name)
const ACTIVITY_TIP_BOARDS = [FIXED_TIP_BOARD, REVIEW_TIP_BOARD]
const tipsCode = `figma.root.children.filter(p => p.name === "day-plan").flatMap(p => p.children).filter(ab => ab.type === "FRAME" && !${JSON.stringify(TITLE_TIP_BOARDS)}.includes(ab.name) && !${JSON.stringify(ACTIVITY_TIP_BOARDS)}.includes(ab.name)).flatMap(ab => {
  const tip = ab.findOne(n => n.type === "INSTANCE" && n.name === "Tooltip");
  if (!tip) return [];
  const hit = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
  const t = tip.absoluteBoundingBox;
  const row = ab.findAll(n => n.name.startsWith("Plan item/") && n.strokes && n.strokes.length && !n.findOne(k => k.name === "Selection" && k.fills && k.fills.length))[0];
  return [[ab.name, Math.round(t.height), hit(t, ab.findOne(n => n.name === "Timeline").absoluteBoundingBox), row ? row.name : null, row ? hit(t, row.absoluteBoundingBox) : null]];
})`
// （ticket 33）右栏计划项名称的悬停说明：底边距名称上缘 TITLE_TIP_GAP，左缘与名称对齐，不与名称、目标与活动标签所在的元信息行相交，高度为 TOOLTIP_H
const titleTipsCode = `figma.root.children.filter(p => p.name === "day-plan").flatMap(p => p.children).filter(ab => ab.type === "FRAME" && ${JSON.stringify(TITLE_TIP_BOARDS)}.includes(ab.name)).map(ab => {
  const tip = ab.findOne(n => n.type === "INSTANCE" && n.name === "Tooltip");
  const head = ab.findOne(n => n.name === "Detail header");
  const title = head && head.findOne(n => n.name === "Title");
  const meta = head && head.findOne(n => n.name === "Meta row");
  const hit = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
  if (!tip || !title) return [ab.name, null];
  const t = tip.absoluteBoundingBox, n = title.absoluteBoundingBox;
  return [ab.name, Math.round(t.height), Math.round(n.y - (t.y + t.height)), Math.round(t.x - n.x), hit(t, n) || hit(t, meta.absoluteBoundingBox), title.textDecoration];
})`
// （批次 3）活动悬停说明：高度为 TOOLTIP_H，不压时间轴卡片，也不压选中计划项行（保持详情上下文可见）
const activityTipsCode = `figma.root.children.filter(p => p.name === "day-plan" || p.name === "day-review").flatMap(p => p.children).filter(ab => ab.type === "FRAME" && ${JSON.stringify(ACTIVITY_TIP_BOARDS)}.includes(ab.name)).map(ab => {
  const tip = ab.findOne(n => n.type === "INSTANCE" && n.name === "Tooltip");
  const sel = ab.findAll(n => n.name.startsWith("Plan item/") && n.findOne(k => k.name === "Selection" && k.fills && k.fills.length))[0];
  const hit = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
  if (!tip) return [ab.name, null, null, null];
  const t = tip.absoluteBoundingBox;
  return [ab.name, Math.round(t.height), hit(t, ab.findOne(n => n.name === "Timeline").absoluteBoundingBox), sel ? hit(t, sel.absoluteBoundingBox) : null];
})`
// 10. （ticket 33）task-detail 两栏：主栏与右栏顶端对齐；1440 下主栏 x 32 宽 912、右栏 x 968 宽 440（goal-detail 版面），1366 下右栏仍为 440。
//     状态变体同样实测（局部状态汇总板没有页面版面，不测）
const TASK_SHEET = 'task-detail / 局部状态'
const TASK_BOARDS = only([...TASK_DETAIL_ARTBOARDS, ...TASK_DETAIL_VARIANTS]).filter((a) => a.name !== TASK_SHEET)
//     goal-detail 采用同一版面（页头横跨两栏），一并实测（局部状态汇总板除外）
const GOAL_BOARDS = only([...ARTBOARDS, ...VARIANTS]).filter((a) => a.name !== 'goal-detail / 局部状态')
const taskCode = `figma.root.children.filter(p => p.name === "task-detail" || p.name === "goal-detail").flatMap(p => p.children).filter(ab => ab.type === "FRAME" && !ab.name.endsWith(" / 局部状态")).map(ab => {
  const o = ab.absoluteBoundingBox;
  const box = (name) => { const n = ab.findOne(k => k.name === name); if (!n) return null; const b = n.absoluteBoundingBox; return [Math.round(b.x - o.x), Math.round(b.y - o.y), Math.round(b.width)] };
  return [ab.name, o.width, box("Main column"), box("Aside"), box("Task header") ?? box("Goal header")];
})`
// 8. （ticket 30）Components 页根框、分区、Body 与其中的组件集等容器包住全部可见子项，组件集内变体互不重叠，分区之间不重叠
const compCode = `(() => {
  const root = figma.root.findAll(n => n.type === "FRAME" && n.name === "Components")[0];
  const bad = [];
  const shown = p => p.children.filter(c => c.visible !== false);
  const hit = (a, b) => a.x < b.x + b.width - 0.5 && a.x + a.width > b.x + 0.5 && a.y < b.y + b.height - 0.5 && a.y + a.height > b.y + 0.5;
  const contain = (p, path) => { for (const c of shown(p)) if (c.x < -0.5 || c.y < -0.5 || c.x + c.width > p.width + 0.5 || c.y + c.height > p.height + 0.5) bad.push(path + " 超出：" + c.name) };
  contain(root, "Components");
  const secs = shown(root);
  secs.forEach((s, i) => secs.slice(i + 1).forEach(t => { if (hit(s, t)) bad.push("分区重叠：" + s.name + " / " + t.name) }));
  for (const sec of secs) {
    contain(sec, sec.name);
    const body = sec.children.find(c => c.name === "Body");
    if (!body) { bad.push(sec.name + " 缺少 Body"); continue }
    contain(body, sec.name + "/Body");
    for (const box of shown(body)) {
      contain(box, sec.name + "/" + box.name);
      if (box.type !== "COMPONENT_SET") continue;
      const kids = shown(box);
      kids.forEach((a, i) => kids.slice(i + 1).forEach(b => { if (hit(a, b)) bad.push(box.name + " 变体重叠：" + a.name + " / " + b.name) }));
    }
  }
  return bad;
})()`
// 9. （ticket 32）版本历史浮层：左缘不进入中栏（落在中栏与右栏之间的间隔或右栏内），右缘对齐右栏，底边距视口底边至少 16；
//    顶端与中栏顶端对齐，内容超过可用高度时按浮层规则上移、底边停在距视口底边 16 处
const versionsCode = `figma.root.children.filter(p => p.name === "day-versions").flatMap(p => p.children).filter(ab => ab.type === "FRAME").map(ab => {
  const o = ab.absoluteBoundingBox;
  const b = (n) => { const r = n.absoluteBoundingBox; return [Math.round(r.x - o.x), Math.round(r.y - o.y), Math.round(r.width), Math.round(r.height)] };
  const panel = ab.findOne(n => n.name === "Popover/版本历史");
  return [ab.name, o.width, o.height, panel && b(panel), b(ab.findOne(n => n.name === "Lists")), b(ab.findOne(n => n.name === "Aside"))];
})`
// 11. （ticket 34）task-list 单栏：列表 x 32、宽为画板宽 − 64；表头各列与每一行的同名单元格左缘、宽度一致（±1px）；名称列 1440 下宽 572。
//     默认画板必须有行；状态变体中的空状态与加载中没有行（局部状态汇总板没有页面版面，不测）。
//     筛选与排序浮层：顶端在触发按钮下方 POPOVER_GAP，触发按钮顶端为 FILTER_TOP；筛选浮层左缘对齐按钮，排序浮层右缘对齐按钮
const LIST_SHEET = 'task-list / 局部状态'
const LIST_BOARDS = only([...TASK_LIST_ARTBOARDS, ...TASK_LIST_VARIANTS]).filter((a) => a.name !== LIST_SHEET)
const LIST_DEFAULTS = only(TASK_LIST_ARTBOARDS).map((a) => a.name)
const listCode = `figma.root.children.filter(p => p.name === "task-list").flatMap(p => p.children).filter(ab => ab.type === "FRAME" && ab.name !== ${JSON.stringify(LIST_SHEET)}).map(ab => {
  const o = ab.absoluteBoundingBox;
  const list = ab.findOne(n => n.name === "Task list");
  if (!list) return [ab.name, null];
  const l = list.absoluteBoundingBox;
  const pop = ab.findOne(n => n.name.startsWith("Popover/"));
  const trig = pop && ab.findOne(n => n.type === "INSTANCE" && (n.name === "Sort" || n.name === "Filter/" + pop.name.slice(8)));
  const b = (n) => { const r = n.absoluteBoundingBox; return [Math.round(r.x - o.x), Math.round(r.y - o.y), Math.round(r.width), Math.round(r.height)] };
  const popover = pop ? [pop.name, b(pop), trig ? [trig.name, b(trig)] : null] : null;
  const hd = list.findOne(n => n.name === "List head");
  if (!hd) return [ab.name, o.width, Math.round(l.x - o.x), Math.round(l.width), null, 0, [], popover];
  const head = hd.children.map(c => [Math.round(c.absoluteBoundingBox.x - o.x), Math.round(c.width)]);
  const bad = list.children.filter(r => r.name.startsWith("Row/")).flatMap(r => r.children.map((c, i) => [r.name, i, Math.round(c.absoluteBoundingBox.x - o.x), Math.round(c.width)]).filter(([, i, x, w]) => !head[i] || Math.abs(head[i][0] - x) > 1 || Math.abs(head[i][1] - w) > 1));
  return [ab.name, o.width, Math.round(l.x - o.x), Math.round(l.width), head, list.children.filter(r => r.name.startsWith("Row/")).length, bad.slice(0, 5), popover];
})`
// 12. （ticket 35）goal-list 单栏：列表 x 32、宽为画板宽 − 64；表头各列与每一行的同名单元格左缘、宽度一致（±1px）；名称列 1440 下宽 720。
//     默认画板必须有行；筛选与排序浮层规则与 task-list 相同（顶端在触发按钮下方 POPOVER_GAP，筛选左对齐、排序右对齐）
const GOAL_LIST_SHEET = 'goal-list / 局部状态'
const GOAL_LIST_BOARDS = only([...GOAL_LIST_ARTBOARDS, ...GOAL_LIST_VARIANTS]).filter((a) => a.name !== GOAL_LIST_SHEET)
const GOAL_LIST_DEFAULTS = only(GOAL_LIST_ARTBOARDS).map((a) => a.name)
const goalListCode = `figma.root.children.filter(p => p.name === "goal-list").flatMap(p => p.children).filter(ab => ab.type === "FRAME" && ab.name !== ${JSON.stringify(GOAL_LIST_SHEET)}).map(ab => {
  const o = ab.absoluteBoundingBox;
  const list = ab.findOne(n => n.name === "Goal list");
  if (!list) return [ab.name, null];
  const l = list.absoluteBoundingBox;
  const pop = ab.findOne(n => n.name.startsWith("Popover/"));
  const trig = pop && ab.findOne(n => n.type === "INSTANCE" && (n.name === "Sort" || n.name === "Filter/" + pop.name.slice(8)));
  const b = (n) => { const r = n.absoluteBoundingBox; return [Math.round(r.x - o.x), Math.round(r.y - o.y), Math.round(r.width), Math.round(r.height)] };
  const popover = pop ? [pop.name, b(pop), trig ? [trig.name, b(trig)] : null] : null;
  const hd = list.findOne(n => n.name === "List head");
  if (!hd) return [ab.name, o.width, Math.round(l.x - o.x), Math.round(l.width), null, 0, [], popover];
  const head = hd.children.map(c => [Math.round(c.absoluteBoundingBox.x - o.x), Math.round(c.width)]);
  const bad = list.children.filter(r => r.name.startsWith("Row/")).flatMap(r => r.children.map((c, i) => [r.name, i, Math.round(c.absoluteBoundingBox.x - o.x), Math.round(c.width)]).filter(([, i, x, w]) => !head[i] || Math.abs(head[i][0] - x) > 1 || Math.abs(head[i][1] - w) > 1));
  return [ab.name, o.width, Math.round(l.x - o.x), Math.round(l.width), head, list.children.filter(r => r.name.startsWith("Row/")).length, bad.slice(0, 5), popover];
})`
// 13. （ticket 36）schedule 两栏：主栏 x 32、1440 下 912（1366 下 838），右栏 x 为主栏右缘 + 24、宽 440，两栏顶端对齐；
//     页头与生效条横跨画板宽 − 64；七日标签等宽；时段表表头与行逐列对齐；有效作息带铺满卡片内容宽、段间无缝隙；固定占用段有斜线纹理
const SCHEDULE_BOARDS = only([...SCHEDULE_ARTBOARDS, ...SCHEDULE_VARIANTS])
const SCHEDULE_SHEET = 'schedule / 局部状态'
const scheduleCode = `figma.root.children.filter(p => p.name === "schedule").flatMap(p => p.children).filter(ab => ab.type === "FRAME").map(ab => {
  const o = ab.absoluteBoundingBox;
  const b = (n) => { if (!n) return null; const r = n.absoluteBoundingBox; return [Math.round(r.x - o.x), Math.round(r.y - o.y), Math.round(r.width), Math.round(r.height)] };
  const main = ab.findOne(n => n.name === "Main column");
  const aside = ab.findOne(n => n.name === "Aside");
  const header = ab.findOne(n => n.name === "Page header");
  const strip = ab.findOne(n => n.name === "Effective strip");
  const band = ab.findOne(n => n.name === "Band");
  const head = ab.findOne(n => n.name === "Slot head");
  const rows = ab.findAll(n => /^Slot\\/\\d{2}:\\d{2}$/.test(n.name));
  const tabs = ab.findAll(n => n.name.startsWith("Day tab/"));
  const headCells = head ? head.children.map(c => b(c)) : [];
  const badRows = head ? rows.flatMap(r => r.children.map((c, i) => [r.name, i, b(c)]).filter(([, i, x]) => !headCells[i] || Math.abs(headCells[i][0] - x[0]) > 1 || Math.abs(headCells[i][2] - x[2]) > 1)) : [];
  const segs = band ? band.children.filter(c => c.name.startsWith("Activity/")) : [];
  const segAbs = segs.map(c => c.absoluteBoundingBox);
  const bandBad = [];
  if (!band) bandBad.push("缺少 Band");
  else {
    if (segAbs.length !== ${SCHEDULE_BAND_SEGMENT_COUNT}) bandBad.push("段数 " + segAbs.length);
    if (segAbs.length) {
      if (Math.abs(segAbs[0].x - band.absoluteBoundingBox.x) > 1) bandBad.push("首段未贴左缘");
      for (let i = 1; i < segAbs.length; i++) if (Math.abs(segAbs[i].x - (segAbs[i - 1].x + segAbs[i - 1].width)) > 1) bandBad.push("段间缝隙 " + i);
      const lastSeg = segAbs[segAbs.length - 1];
      if (Math.abs(lastSeg.x + lastSeg.width - (band.absoluteBoundingBox.x + band.absoluteBoundingBox.width)) > 1) bandBad.push("末段未贴右缘");
    }
  }
  const hatchSeg = band && band.children.find(c => c.name === "Activity/16:00 工作");
  const tabW = tabs.map(t => Math.round(t.absoluteBoundingBox.width));
  return [ab.name, o.width, b(main), b(aside), b(header), b(strip), band ? b(band) : null, headCells, rows.length, tabs.length, tabW, badRows.slice(0, 5), bandBad, !!(hatchSeg && hatchSeg.children.some(c => c.name === "Hatch"))];
})`
// 14. （ticket 37）rules 单栏：页头与 Content x 32、宽为画板宽 − 64；每条规则卡与决策分组卡同宽；
//     「显示已停用」开关在规则区标题行右缘（画板宽 − 32）
const RULES_BOARDS = only([...RULES_ARTBOARDS, ...RULES_VARIANTS])
const RULES_SHEET = 'rules / 局部状态'
const RULES_PAGE_BOARDS = RULES_BOARDS.filter((b) => b.name !== RULES_SHEET)
const rulesCode = `figma.root.children.filter(p => p.name === "rules").flatMap(p => p.children).filter(ab => ab.type === "FRAME" && ab.name !== ${JSON.stringify(RULES_SHEET)}).map(ab => {
  const o = ab.absoluteBoundingBox;
  const b = (n) => { if (!n) return null; const r = n.absoluteBoundingBox; return [Math.round(r.x - o.x), Math.round(r.y - o.y), Math.round(r.width)] };
  const content = ab.findOne(n => n.name === "Content");
  const cards = ab.findAll(n => n.name.startsWith("Rule/") || n.name.startsWith("Decision group/")).map(b);
  const toggle = ab.findOne(n => n.name === "Show disabled");
  return [ab.name, o.width, b(content), cards, b(toggle)];
})`
// 15. （ticket 38）stats 单栏：Body、筛选条、KPI、主图、分类行 x 32、宽为画板宽 − 64；
//     分类卡 440，趋势卡为主栏剩余宽度；两卡等高；主图绘图区宽 = 画板宽 − 152，趋势绘图区宽 = 趋势卡内容宽 − 48 − 8
const STATS_BOARDS = only([...STATS_ARTBOARDS, ...STATS_VARIANTS])
// 16. settings 分类导航与当前分类对齐，工作区居中，仅读取当前分类所对应的内容节点。
const SETTINGS_BOARDS = only([...SETTINGS_ARTBOARDS, ...SETTINGS_VARIANTS])
const settingsCode = `figma.root.children.filter(p => p.name === "settings").flatMap(p => p.children).filter(ab => ab.type === "FRAME").map(ab => {
  const o = ab.absoluteBoundingBox;
  const b = (n) => { if (!n) return null; const r = n.absoluteBoundingBox; return [Math.round(r.x - o.x), Math.round(r.y - o.y), Math.round(r.width), Math.round(r.height)] };
  const header = ab.findOne(n => n.name === "Page header");
  const nav = ab.findOne(n => n.name === "Settings navigation");
  const panels = ab.findAll(n => n.name.startsWith("Settings panel/"));
  const sections = panels.flatMap(p => p.children.filter(n => n.name.startsWith("Panel/")));
  return [ab.name, o.width, b(header), b(nav), panels.map(n => [n.name, b(n)]), sections.map(n => [n.name, b(n)])];
})`
const statsCode = `figma.root.children.filter(p => p.name === "stats").flatMap(p => p.children).filter(ab => ab.type === "FRAME").map(ab => {
  const o = ab.absoluteBoundingBox;
  const b = (n) => { if (!n) return null; const r = n.absoluteBoundingBox; return [Math.round(r.x - o.x), Math.round(r.y - o.y), Math.round(r.width), Math.round(r.height)] };
  return [ab.name, o.width, b(ab.findOne(n => n.name === "Body")), b(ab.findOne(n => n.name === "Filter bar")), b(ab.findOne(n => n.name === "KPI")), b(ab.findOne(n => n.name === "Main chart")), b(ab.findOne(n => n.name === "Breakdown row")), b(ab.findOne(n => n.name === "Breakdown")), b(ab.findOne(n => n.name === "Trend")), b(ab.findOne(n => n.name === "Plot/Main")), b(ab.findOne(n => n.name === "Plot/Trend"))];
})`
// 17.（ticket 40）setup 无主导航：内容列宽 720 且在画板内水平居中；两张卡与内容列同宽；内容在 1440×900 与 1366×768 内垂直居中且不被裁切
const SETUP_BOARDS = only([...SETUP_ARTBOARDS, ...SETUP_VARIANTS])
const setupCode = `figma.root.children.filter(p => p.name === "setup").flatMap(p => p.children).filter(ab => ab.type === "FRAME").map(ab => {
  const o = ab.absoluteBoundingBox;
  const b = (n) => { if (!n) return null; const r = n.absoluteBoundingBox; return [Math.round(r.x - o.x), Math.round(r.y - o.y), Math.round(r.width), Math.round(r.height)] };
  return [ab.name, o.width, o.height, b(ab.findOne(n => n.name === "Content")), b(ab.findOne(n => n.name === "Card/Planning space")), b(ab.findOne(n => n.name === "Card/Preferences")), b(ab.findOne(n => n.name === "Actions"))];
})`
// 18.（ticket 41）snapshot 是离线静态文件，没有主导航与连接状态：纸张宽 960 且在画板内水平居中，顶端 32；
// 日期索引 8 格等宽；每个日期分区与纸张内容同宽；全高画板的画板高等于纸张高加 64
const SNAPSHOT_BOARDS = only([...SNAPSHOT_ARTBOARDS, ...SNAPSHOT_VARIANTS])
const snapshotCode = `figma.root.children.filter(p => p.name === "snapshot").flatMap(p => p.children).filter(ab => ab.type === "FRAME").map(ab => {
  const o = ab.absoluteBoundingBox;
  const b = (n) => { if (!n) return null; const r = n.absoluteBoundingBox; return [Math.round(r.x - o.x), Math.round(r.y - o.y), Math.round(r.width), Math.round(r.height)] };
  const days = ab.findAll(n => n.name.startsWith("Day/"));
  return [ab.name, o.width, o.height, b(ab.findOne(n => n.name === "Paper")), ab.findAll(n => n.name.startsWith("Index/")).map(n => Math.round(n.width)), days.length, days.length ? b(days[0]) : null];
})`
const { nav, cols, vcols, tips, titleTips, activityTips, tasks, compBad, versions, lists, goalLists, schedules, rules: rulePages, stats: statsPages, settings: settingsPages, setup: setupPages, snapshot: snapshotPages } = evalJs(work, `({
  lists: ${listCode},
  goalLists: ${goalListCode},
  schedules: ${scheduleCode},
  rules: ${rulesCode},
  stats: ${statsCode},
  titleTips: ${titleTipsCode},
  activityTips: ${activityTipsCode},
  tasks: ${taskCode},
  versions: ${versionsCode},
  nav: ${navCode},
  cols: [...${measureCode(COL_BOARDS.map((a) => a.name))}, ...${measureCode(COL_REVIEW_BOARDS.map((a) => a.name), 'Lists')}],
  vcols: [...${measureCode(VARIANT_BOARDS.map((a) => a.name))}, ...${measureCode(REVIEW_VARIANT_BOARDS.map((a) => a.name), 'Lists')}],
  tips: ${tipsCode},
  compBad: ${compCode},
  settings: ${settingsCode},
  setup: ${setupCode},
  snapshot: ${snapshotCode},
})`)

// 各页面的默认画板都必须实测到导航（局部状态汇总板没有顶栏）
const noNav = only([...ARTBOARDS, ...DAY_PLAN_ARTBOARDS, ...DAY_PLAN_VARIANTS, ...DAY_PLAN_BATCH4_VARIANTS, ...DAY_PLAN_BATCH5_VARIANTS, ...DAY_DRAFT_ARTBOARDS, ...DAY_DRAFT_VARIANTS, ...DAY_REVIEW_ARTBOARDS, ...DAY_REVIEW_VARIANTS, ...DAY_PLAN_REVIEW_VARIANTS, ...DAY_VERSIONS_ARTBOARDS, ...DAY_VERSIONS_VARIANTS, ...TASK_BOARDS, ...TASK_DETAIL_DAY_PLAN_VARIANTS, ...LIST_BOARDS, ...GOAL_LIST_BOARDS, ...SCHEDULE_BOARDS.filter((b) => b.name !== SCHEDULE_SHEET), ...RULES_BOARDS.filter((b) => b.name !== RULES_SHEET), ...STATS_BOARDS, ...SETTINGS_BOARDS]).map((a) => a.name).filter((n) => !nav.some(([m]) => m === n))
if (noNav.length) throw new Error(`以下画板没有实测到导航：${noNav.join('、')}`)
for (const [name, w, center, navW] of nav) {
  if (name === 'Components') continue
  if (Math.abs(center - w / 2) > 1 || ![NAV_WIDTH + 24, NAV_WIDTH, NAV_WIDTH - 24].includes(navW)) throw new Error(`${name}：导航中心 ${center}，画板中心 ${w / 2}，导航宽 ${navW}（NAV_WIDTH=${NAV_WIDTH}）`)
}
log('导航居中：' + nav.filter(([n]) => n !== 'Components').map(([n, w, c]) => `${n} ${c}/${w / 2}`).join('；'))

if (cols.length !== COL_BOARDS.length + COL_REVIEW_BOARDS.length) throw new Error(`三栏实测只找到 ${cols.length} 张画板`)
for (const [name, w, tl, list, detail] of cols) {
  const tops = [tl[1], list[1], detail[1]]
  if (Math.max(...tops) - Math.min(...tops) > 1 || Math.abs(tops[0] - WORKSPACE_TOP) > 1) throw new Error(`${name}：三栏顶端 ${tops.join('/')}，WORKSPACE_TOP=${WORKSPACE_TOP}`)
  if (w === 1440 && JSON.stringify([tl, list, detail].map(([x, , cw]) => [x, cw])) !== JSON.stringify([[32, 128], [176, 782], [978, 430]])) throw new Error(`${name}：列坐标与宽度 ${JSON.stringify([tl, list, detail])}`)
}
if (vcols.length !== VARIANT_BOARDS.length + REVIEW_VARIANT_BOARDS.length) throw new Error(`变体实测只找到 ${vcols.length} 张画板`)
for (const [name, , tl, list, detail] of vcols) {
  if (!tl || !list) throw new Error(`${name}：缺少 Timeline 或中栏`)
  const tops = [tl, list, detail].filter(Boolean).map((b) => b[1])
  const want = detail ? [[32, 128], [176, 782], [978, 430]] : [[32, 128], [176, 1232]]
  if (Math.max(...tops) - Math.min(...tops) > 1) throw new Error(`${name}：各栏顶端 ${tops.join('/')}`)
  if (JSON.stringify([tl, list, detail].filter(Boolean).map(([x, , cw]) => [x, cw])) !== JSON.stringify(want)) throw new Error(`${name}：列坐标与宽度 ${JSON.stringify([tl, list, detail])}`)
}
log('变体各栏对齐：' + vcols.map(([n, , tl, , d]) => `${n.replace(/^day-(plan|draft|review) \/ 变体 \/ /, '$1：')} 顶端 ${tl[1]}${d ? '' : '（无右栏）'}`).join('；'))
log('三栏对齐：' + cols.map(([n, , tl, list, d]) => `${n} 顶端 ${tl[1]}/${list[1]}/${d[1]}，x ${tl[0]}/${list[0]}/${d[0]}，宽 ${tl[2]}/${list[2]}/${d[2]}`).join('；'))

for (const [name, h, onTimeline, rowName, onRow] of tips) {
  if (h !== TOOLTIP_H || onTimeline || !rowName || onRow) throw new Error(`${name}：悬停说明高 ${h}（TOOLTIP_H=${TOOLTIP_H}），压时间轴 ${onTimeline}，悬停行 ${rowName} 被遮挡 ${onRow}`)
}
log('悬停说明定位：' + tips.map(([n, h, , r]) => `${n} 高 ${h}，不压时间轴与 ${r}`).join('；'))

if (titleTips.length !== TITLE_TIP_BOARDS.length) throw new Error(`名称悬停说明实测只找到 ${titleTips.length} 张画板`)
for (const [name, h, gap, dx, onText, deco] of titleTips) {
  if (h !== TOOLTIP_H || gap !== TITLE_TIP_GAP || dx !== 0 || onText || deco !== 'UNDERLINE') throw new Error(`${name}：名称悬停说明高 ${h}（TOOLTIP_H=${TOOLTIP_H}），距名称 ${gap}，左缘差 ${dx}，压名称或元信息 ${onText}，名称装饰 ${deco}`)
}
if (titleTips.length) log('名称悬停说明：' + titleTips.map(([n, h, gap]) => `${n} 高 ${h}，距名称 ${gap}`).join('；'))

const builtActivityTips = ACTIVITY_TIP_BOARDS.filter((n) => built.has(n))
if (activityTips.length !== builtActivityTips.length) throw new Error(`活动悬停说明实测只找到 ${activityTips.length} 张画板`)
for (const [name, h, onTimeline, onSelected] of activityTips) {
  if (h !== TOOLTIP_H || onTimeline || onSelected !== false) throw new Error(`${name}：活动悬停说明高 ${h}（TOOLTIP_H=${TOOLTIP_H}），压时间轴 ${onTimeline}，压选中行 ${onSelected}`)
}
if (activityTips.length) log('活动悬停说明：' + activityTips.map(([n, h]) => `${n} 高 ${h}，不压时间轴与选中行`).join('；'))

if (tasks.length !== TASK_BOARDS.length + GOAL_BOARDS.length) throw new Error(`task-detail 与 goal-detail 两栏实测只找到 ${tasks.length} 张画板`)
// 页头横跨两栏（x 32，宽 = 画板宽 − 64），两栏在页头下方
for (const [name, w, main, aside, head] of tasks) {
  if (!head || head[0] !== 32 || head[2] !== w - 64 || head[1] >= main[1]) throw new Error(`${name}：页头 ${head}，主栏 ${main}`)
  if (!main || !aside || main[1] !== aside[1] || main[0] !== 32 || aside[2] !== 440 || aside[0] + 440 !== w - 32 || main[0] + main[2] + 24 !== aside[0] || (w === 1440 && main[2] !== 912)) throw new Error(`${name}：主栏 ${main}，右栏 ${aside}，画板宽 ${w}`)
}
if (tasks.length) log('task-detail 与 goal-detail 两栏：' + tasks.map(([n, , m, a]) => `${n} 顶端 ${m[1]}/${a[1]}，x ${m[0]}/${a[0]}，宽 ${m[2]}/${a[2]}`).join('；'))

if (versions.length !== only([...DAY_VERSIONS_ARTBOARDS, ...DAY_VERSIONS_VARIANTS]).length) throw new Error(`版本历史浮层实测只找到 ${versions.length} 张画板`)
for (const [name, w, h, panel, lists, aside] of versions) {
  if (!panel) throw new Error(`${name}：缺少版本历史浮层`)
  const [px, py, pw, ph] = panel
  if (px < lists[0] + lists[2] || px + pw !== aside[0] + aside[2] || py + ph > h - 16 || (py !== lists[1] && py + ph !== h - 16)) throw new Error(`${name}：浮层 ${panel}，中栏 ${lists}，右栏 ${aside}，画板 ${w}×${h}`)
}
log('版本历史浮层：' + versions.map(([n, , h, [px, py, pw, ph]]) => `${n} x ${px}–${px + pw}，y ${py}–${py + ph}（画板高 ${h}）`).join('；'))

if (lists.length !== LIST_BOARDS.length) throw new Error(`task-list 列表实测只找到 ${lists.length} 张画板`)
for (const [name, w, x, lw, head, n, bad, popover] of lists) {
  if (x === undefined) throw new Error(`${name}：没有任务列表`)
  if (x !== 32 || lw !== w - 64 || (head && (head.length !== TASK_COLUMNS.length || bad.length || (w === 1440 && head[0][1] !== 572))) || (LIST_DEFAULTS.includes(name) && !n)) throw new Error(`${name}：列表 x ${x} 宽 ${lw}，表头 ${JSON.stringify(head)}，行 ${n}，未对齐 ${JSON.stringify(bad)}`)
  if (popover) {
    const [pn, [px, py, pw], t] = popover
    if (!t) throw new Error(`${name}：${pn} 没有找到触发按钮`)
    const [, [tx, ty, tw, th]] = t
    const aligned = t[0] === 'Sort' ? px + pw === tx + tw : px === tx
    if (ty !== FILTER_TOP || py !== ty + th + POPOVER_GAP || !aligned) throw new Error(`${name}：${pn} ${JSON.stringify(popover)}，FILTER_TOP=${FILTER_TOP}`)
  }
}
if (lists.length) log('task-list 列表：' + lists.map(([n, , x, lw, head, rows, , pop]) => `${n} x ${x} 宽 ${lw}${head ? `，名称列 ${head[0][1]}，${rows} 行各列与表头对齐` : '，无行'}${pop ? `，${pop[0]} 位于触发按钮下方 ${POPOVER_GAP}` : ''}`).join('；'))

if (goalLists.length !== GOAL_LIST_BOARDS.length) throw new Error(`goal-list 列表实测只找到 ${goalLists.length} 张画板`)
for (const [name, w, x, lw, head, n, bad, popover] of goalLists) {
  if (x === undefined) throw new Error(`${name}：没有目标列表`)
  if (x !== 32 || lw !== w - 64 || (head && (head.length !== GOAL_COLUMNS.length || bad.length || (w === 1440 && head[0][1] !== 720))) || (GOAL_LIST_DEFAULTS.includes(name) && !n)) throw new Error(`${name}：列表 x ${x} 宽 ${lw}，表头 ${JSON.stringify(head)}，行 ${n}，未对齐 ${JSON.stringify(bad)}`)
  if (popover) {
    const [pn, [px, py, pw], t] = popover
    if (!t) throw new Error(`${name}：${pn} 没有找到触发按钮`)
    const [, [tx, ty, tw, th]] = t
    const aligned = t[0] === 'Sort' ? px + pw === tx + tw : px === tx
    if (ty !== FILTER_TOP || py !== ty + th + POPOVER_GAP || !aligned) throw new Error(`${name}：${pn} ${JSON.stringify(popover)}，FILTER_TOP=${FILTER_TOP}`)
  }
}
if (goalLists.length) log('goal-list 列表：' + goalLists.map(([n, , x, lw, head, rows, , pop]) => `${n} x ${x} 宽 ${lw}${head ? `，名称列 ${head[0][1]}，${rows} 行各列与表头对齐` : '，无行'}${pop ? `，${pop[0]} 位于触发按钮下方 ${POPOVER_GAP}` : ''}`).join('；'))

if (schedules.length !== SCHEDULE_BOARDS.length) throw new Error(`schedule 版面实测只找到 ${schedules.length} 张画板`)
for (const [name, w, main, aside, header, strip, band, headCells, nRows, nTabs, tabW, badRows, bandBad, workHatch] of schedules) {
  if (name === SCHEDULE_SHEET) continue
  const mainW = w === 1440 ? 912 : 838
  if (!main || main[0] !== 32 || main[2] !== mainW || !aside || aside[0] !== main[0] + main[2] + 24 || aside[2] !== 440 || main[1] !== aside[1]) throw new Error(`${name}：主栏 ${JSON.stringify(main)}，右栏 ${JSON.stringify(aside)}`)
  if (!header || header[0] !== 32 || header[2] !== w - 64 || header[1] >= main[1]) throw new Error(`${name}：页头 ${JSON.stringify(header)}，主栏 ${JSON.stringify(main)}`)
  if (!strip || strip[0] !== 32 || strip[2] !== w - 64 || strip[1] <= header[1] || strip[1] >= main[1]) throw new Error(`${name}：生效条 ${JSON.stringify(strip)}`)
  const loading = name.includes('加载中')
  const exception = name.includes('编辑作息例外')
  const gap = name.includes('周模板缺口')
  if (loading) continue
  if (!band || band[0] !== 32 + 16 || band[2] !== mainW - 32) throw new Error(`${name}：有效作息带 ${JSON.stringify(band)}，主栏宽 ${mainW}`)
  if (exception) {
    if (nTabs !== 0 || nRows !== SCHEDULE_SLOT_COUNT || headCells.length !== 5 || badRows.length) throw new Error(`${name}：例外编辑 ${JSON.stringify({ nTabs, nRows, headCells, badRows })}`)
  } else if (gap) {
    if (nTabs !== 7 || tabW.some((x) => Math.abs(x - tabW[0]) > 1) || nRows !== SCHEDULE_SLOT_COUNT - 1 || headCells.length !== 5 || badRows.length) throw new Error(`${name}：缺口态 ${JSON.stringify({ nTabs, tabW, nRows, headCells, badRows })}`)
  } else {
    const editing = /编辑周模板|未保存修改|保存生效预览|保存失败|未配置|复制到其他星期|保存部分成功/.test(name)
    if (nTabs !== 7 || tabW.some((x) => Math.abs(x - tabW[0]) > 1) || nRows !== (editing ? SCHEDULE_SLOT_COUNT : 0) || headCells.length !== (editing ? 5 : 0) || badRows.length) throw new Error(`${name}：时段表 ${JSON.stringify({ nTabs, tabW, nRows, headCells, badRows })}`)
  }
  if (!gap && bandBad.length) throw new Error(`${name}：有效作息带 ${bandBad.join('；')}`)
  if (!workHatch) throw new Error(`${name}：工作固定占用段缺少斜线纹理`)
}
if (schedules.length) log('schedule 两栏与时段表：' + schedules.map(([n, , m, a, , , bd, , r, t]) => `${n} 主栏 ${m ? m[2] : '-'} 右栏 ${a ? a[2] : '-'}，${t} 个标签，${r} 个时段，色带 ${bd ? bd[2] : '-'}`).join('；'))
if (rulePages.length !== RULES_PAGE_BOARDS.length) throw new Error(`rules 单栏实测只找到 ${rulePages.length} 张画板`)
for (const [name, w, content, cards, toggle] of rulePages) {
  if (!content || content[0] !== 32 || content[2] !== w - 64) throw new Error(`${name}：Content ${JSON.stringify(content)}`)
  const bad = cards.filter(([x, , cw]) => x !== 32 || cw !== w - 64)
  if (bad.length) throw new Error(`${name}：规则/决策卡未与 Content 同宽 ${JSON.stringify(bad)}`)
  if (!name.includes('加载中') && (!toggle || toggle[0] + toggle[2] !== w - 32)) throw new Error(`${name}：显示已停用开关 ${JSON.stringify(toggle)}`)
}
if (statsPages.length !== STATS_BOARDS.length) throw new Error(`stats 单栏实测只找到 ${statsPages.length} 张画板`)
for (const [name, w, body, filter, kpi, main, rowBox, donut, trend, plotMain, plotTrend] of statsPages) {
  if (name.includes('加载中') || name.includes('空状态')) continue
  const full = w - 64
  const bad = [['Filter bar', filter], ['KPI', kpi], ['Main chart', main], ['Breakdown row', rowBox]].filter(([, b]) => !b || b[0] !== 32 || b[2] !== full)
  if (bad.length) throw new Error(`${name}：${bad.map(([n]) => n).join('、')} 未与内容同宽 ${JSON.stringify(bad)}`)
  if (!donut || donut[0] !== 32 || donut[2] !== 440) throw new Error(`${name}：分类卡 ${JSON.stringify(donut)}`)
  if (!trend || trend[0] !== 32 + 440 + 24 || trend[2] !== full - 440 - 24) throw new Error(`${name}：趋势卡 ${JSON.stringify(trend)}`)
  if (donut[3] !== trend[3]) throw new Error(`${name}：分类卡高 ${donut[3]}，趋势卡高 ${trend[3]}`)
  if (!plotMain || plotMain[2] !== w - 152) throw new Error(`${name}：主图绘图区 ${JSON.stringify(plotMain)}，应为 ${w - 152}`)
  const trendPlotW = full - 440 - 24 - 32 - 48 - 8
  if (!plotTrend || plotTrend[2] !== trendPlotW) throw new Error(`${name}：趋势绘图区 ${JSON.stringify(plotTrend)}，应为 ${trendPlotW}`)
}
const statsMeasured = statsPages.filter(([n]) => !n.includes('加载中') && !n.includes('空状态'))
if (statsMeasured.length) log('stats 单栏：' + statsMeasured.map(([n, w, , , , , , d, t, pm, pt]) => `${n} 分类卡 ${d[2]}×${d[3]}、趋势卡 ${t[2]}×${t[3]}；绘图区 ${pm[2]}/${pt[2]}`).join('；'))

if (rulePages.length) log('rules 单栏：' + rulePages.map(([n, , c, cards, t]) => `${n} Content x ${c[0]} 宽 ${c[2]}，${cards.length} 张卡同宽，开关右缘 ${t ? t[0] + t[2] : '—'}`).join('；'))

if (settingsPages.length !== SETTINGS_BOARDS.length) throw new Error(`settings 分类布局只找到 ${settingsPages.length} 张画板`)
const settingsSections = {
  business: ['Panel/Business day'],
  runtime: ['Panel/Runtime'],
  data: ['Panel/Planning space', 'Panel/Snapshot'],
  ai: ['Panel/AI integrations'],
}
for (const [name, w, header, nav, panels, sections] of settingsPages) {
  const { category } = SETTINGS_BOARDS.find(board => board.name === name)
  const x = (w - SETTINGS_CONTENT_WIDTH) / 2
  const panelX = x + SETTINGS_NAV_WIDTH + SETTINGS_GAP
  const panelW = SETTINGS_CONTENT_WIDTH - SETTINGS_NAV_WIDTH - SETTINGS_GAP
  const [[panelName, panel] = []] = panels
  if (!header || header[0] !== x || header[2] !== SETTINGS_CONTENT_WIDTH) throw new Error(`${name}：页头 ${JSON.stringify(header)}`)
  if (!nav || nav[0] !== x || nav[2] !== SETTINGS_NAV_WIDTH || nav[1] <= header[1]) throw new Error(`${name}：分类导航 ${JSON.stringify(nav)}`)
  if (panels.length !== 1 || panelName !== `Settings panel/${category}` || panel[0] !== panelX || panel[1] !== nav[1] || panel[2] !== panelW) {
    throw new Error(`${name}：分类面板 ${JSON.stringify(panels)}`)
  }
  const sectionNames = JSON.stringify(sections.map(([label]) => label))
  if (sectionNames !== JSON.stringify(settingsSections[category]) || sections.some(([, bounds]) => bounds[0] !== panelX || bounds[2] !== panelW)) {
    throw new Error(`${name}：读取区布局 ${JSON.stringify(sections)}`)
  }
}
if (settingsPages.length) log(`settings 分类布局：${settingsPages.length} 张，左侧导航 ${SETTINGS_NAV_WIDTH}、右侧为当前分类`)

if (setupPages.length !== SETUP_BOARDS.length) throw new Error(`setup 版面实测只找到 ${setupPages.length} 张画板`)
const SETUP_DEFAULTS = only(SETUP_ARTBOARDS).map((a) => a.name)
for (const [name, w, h, content, space, pref, actions] of setupPages) {
  const x = Math.round((w - 720) / 2)
  if (!content || content[0] !== x || content[2] !== 720) throw new Error(`${name}：内容列 ${JSON.stringify(content)}，应为 x ${x}、宽 720`)
  if (SETUP_DEFAULTS.includes(name)) for (const [label, c] of [['规划空间卡', space], ['基本偏好卡', pref], ['操作行', actions]]) if (!c || c[0] !== x || c[2] !== 720) throw new Error(`${name}：${label} ${JSON.stringify(c)} 未与内容列同宽`)
  if (content[1] + content[3] > h - 32) throw new Error(`${name}：内容高 ${content[3]}，在画板 ${h} 内被裁切`)
  const wantY = Math.round(32 + (h - 64 - content[3]) / 2)
  if (Math.abs(content[1] - wantY) > 1) throw new Error(`${name}：内容顶端 ${content[1]}，垂直居中应为 ${wantY}（内容高 ${content[3]}，画板高 ${h}）`)
}
if (setupPages.length) log('setup 单栏：' + setupPages.map(([n, w, h, c]) => `${n} 内容 ${c[2]}×${c[3]}，x ${c[0]}，y ${c[1]}/${h}`).join('；'))

if (snapshotPages.length !== SNAPSHOT_BOARDS.length) throw new Error(`snapshot 版面实测只找到 ${snapshotPages.length} 张画板`)
for (const [name, w, h, paper, tiles, nDays, first] of snapshotPages) {
  const x = Math.round((w - 960) / 2)
  if (!paper || paper[0] !== x || paper[2] !== 960 || paper[1] !== 32) throw new Error(`${name}：纸张 ${JSON.stringify(paper)}，应为 x ${x}、宽 960、y 32`)
  if (tiles.length !== 8 || tiles.some((t) => Math.abs(t - tiles[0]) > 1)) throw new Error(`${name}：日期索引 ${JSON.stringify(tiles)}，应为 8 格等宽`)
  if (nDays !== 8 || !first || first[0] !== x + 32 || first[2] !== 960 - 64) throw new Error(`${name}：日期分区 ${JSON.stringify({ nDays, first })}，应为 8 个且与纸张内容同宽`)
  if (name.includes('全高') && Math.abs(h - (paper[3] + 64)) > 1) throw new Error(`${name}：画板高 ${h}，应为纸张高 ${paper[3]} 加 64`)
}
if (snapshotPages.length) log('snapshot 文档：' + snapshotPages.map(([n, w, h, p, t]) => `${n} 纸张 ${p[2]}×${p[3]}，x ${p[0]}，索引 ${t[0]}×${t.length}`).join('；'))

if (compBad.length) throw new Error(`Components 页布局：\n${compBad.join('\n')}`)
log('Components 页：容器包住全部子项，分区与组件集变体互不重叠')

copyFileSync(work, OUT)
log(`已写入 ${OUT}`)
