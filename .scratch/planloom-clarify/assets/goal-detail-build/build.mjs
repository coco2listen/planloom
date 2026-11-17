// 从零重建 docs/design/frontend/planloom.fig：种子文档 → 令牌 → Components 页 → 各页面画板（goal-detail、day-plan、day-draft、day-review）。
// 用法：node build.mjs --out <file.fig>
// 警告：从零重建，输出文件中构建脚本之外的内容（例如之后直接在 .fig 中设计的页面）会被覆盖。
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { HERE, ROOT, tool, evalJs, pageId, nodeId, Frame, col } from './lib.mjs'
import { SECTIONS, NAV_WIDTH } from './components.mjs'
import { ARTBOARDS } from './page.mjs'
import { VARIANTS } from './variants.mjs'
import { DAY_PLAN_ARTBOARDS, WORKSPACE_TOP, TOOLTIP_H } from './day-plan.mjs'
import { DAY_DRAFT_ARTBOARDS } from './day-draft.mjs'
import { DAY_PLAN_VARIANTS } from './day-plan-variants.mjs'
import { DAY_DRAFT_VARIANTS } from './day-draft-variants.mjs'
import { DAY_REVIEW_ARTBOARDS } from './day-review.mjs'
import { DAY_REVIEW_VARIANTS, DAY_PLAN_REVIEW_VARIANTS } from './day-review-variants.mjs'

// 设计页面与其画板；新增页面在此登记
const PAGES = [
  ['goal-detail', [...ARTBOARDS, ...VARIANTS]],
  ['day-plan', [...DAY_PLAN_ARTBOARDS, ...DAY_PLAN_VARIANTS, ...DAY_PLAN_REVIEW_VARIANTS]],
  ['day-draft', [...DAY_DRAFT_ARTBOARDS, ...DAY_DRAFT_VARIANTS]],
  ['day-review', [...DAY_REVIEW_ARTBOARDS, ...DAY_REVIEW_VARIANTS]],
]

const args = process.argv.slice(2)
const outIdx = args.indexOf('--out')
// 从零重建会覆盖整个 .fig（包括之后直接在 .fig 中新增的页面），所以必须显式给出 --out
if (outIdx < 0) throw new Error('必须用 --out 指定输出文件；写入 docs/design/frontend/planloom.fig 前确认其中没有构建脚本之外的修改')
const OUT = args[outIdx + 1]
const work = join(mkdtempSync(join(tmpdir(), 'pl-fig-')), 'planloom.fig')
const t0 = Date.now()
const log = (m) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s] ${m}`)

// 1. 种子文档：OpenPencil 没有 headless 新建命令，用最小 HTML 导入后删掉导入页
const seed = join(tmpdir(), 'pl-seed.html')
writeFileSync(seed, '<html><body><div>seed</div></body></html>')
execFileSync('openpencil', ['import', seed, '-o', work], { stdio: 'ignore' })
tool(work, 'create_page', { name: 'Components' })
for (const [name] of PAGES) tool(work, 'create_page', { name })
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
for (const [i, [key, fn]] of SECTIONS.entries()) {
  tool(work, 'render', { parent_id: nodeId(work, 'Components', 'Components'), insert_index: i, jsx: fn() })
  const pinned = evalJs(work, `(() => {
    const sec = figma.root.findAll(n => n.type === "FRAME" && n.name === ${JSON.stringify(fn.sectionName)})[0];
    return sec.findAll(n => n.type === "COMPONENT_SET" || n.name === "Swatches").map(s => {
      const kids = s.children.map(c => [c, c.x, c.y]);
      // 子项必须仍是渲染顺序（逐行从左到右），否则说明已被重排，固定下来的就不是目录顺序
      kids.forEach(([c, x, y], j) => { if (j && !(y > kids[j - 1][2] || (y === kids[j - 1][2] && x > kids[j - 1][1]))) throw new Error(s.name + " 的子项已被重排：" + c.name) });
      const w = s.name === "Swatches" ? Math.max(...kids.map(([c, x]) => x + c.width)) : s.width;
      const h = s.name === "Swatches" ? Math.max(...kids.map(([c, , y]) => y + c.height)) : s.height;
      s.layoutMode = "NONE";
      kids.forEach(([c, x, y]) => { c.x = x; c.y = y });
      s.resize(w, h);
      return s.name + " " + w + "×" + h;
    });
  })()`, { write: true })
  log(`Components：${key}${pinned.length ? `（固定 ${pinned.join('、')}）` : ''}`)
}

// 弹窗与浮层的内容区设为插槽：实例可放自己的内容
const slotIds = evalJs(work, `figma.root.findAll(n => n.type === "FRAME" && n.name.startsWith("Slot/") && n.parent && n.parent.type === "COMPONENT" || (n.type === "FRAME" && n.name.startsWith("Slot/") && n.parent && n.parent.parent && n.parent.parent.type === "COMPONENT")).map(n => n.id)`)
for (const id of slotIds) tool(work, 'create_slot', { id })
log(`插槽：${slotIds.length} 个`)

// 4. 页面画板
for (const [name, boards] of PAGES) {
  const page = pageId(work, name)
  for (const ab of boards) {
    tool(work, 'render', { parent_id: page, x: ab.x, y: ab.y, jsx: ab.jsx() })
    log(`画板：${ab.name}`)
  }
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
for (const name of ['Components', ...PAGES.map(([n]) => n)]) {
  const fix = tool(work, 'lint_fix', { ids: [pageId(work, name)], rules: ['no-hardcoded-colors'] })
  log(`lint_fix ${name}：${JSON.stringify(fix).slice(0, 200)}`)
}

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

// 局部状态汇总板含插槽实例，重新打开时「按内容收缩」的高度同样不可靠，固定为实测尺寸
evalJs(work, `(() => {
  const sheet = figma.root.findAll(n => n.type === "FRAME" && n.name === "goal-detail / 局部状态")[0];
  // 横向换行布局：宽度保持固定，只让高度（交叉轴）按内容计算后再固定
  const w = sheet.width;
  sheet.counterAxisSizingMode = "AUTO";
  const h = sheet.height;
  sheet.counterAxisSizingMode = "FIXED"; sheet.resize(w, h);
  return [w, h];
})()`, { write: true })

// 6. 实测：导航必须以画板中心为中心（±1px）
const nav = evalJs(work, `figma.root.children.flatMap(p => p.children.filter(n => n.type === "FRAME")).flatMap(ab => ab.findAll(n => n.name === "Nav" && n.parent && n.parent.name !== "Nav").slice(0, 1).map(nav => {
  const o = ab.absoluteBoundingBox, r = nav.absoluteBoundingBox;
  return [ab.name, o.width, r.x - o.x + r.width / 2, r.width];
}))`)
// 各页面的默认画板都必须实测到导航（局部状态汇总板没有顶栏）
const noNav = [...ARTBOARDS, ...DAY_PLAN_ARTBOARDS, ...DAY_PLAN_VARIANTS, ...DAY_DRAFT_ARTBOARDS, ...DAY_DRAFT_VARIANTS, ...DAY_REVIEW_ARTBOARDS, ...DAY_REVIEW_VARIANTS, ...DAY_PLAN_REVIEW_VARIANTS].map((a) => a.name).filter((n) => !nav.some(([m]) => m === n))
if (noNav.length) throw new Error(`以下画板没有实测到导航：${noNav.join('、')}`)
for (const [name, w, center, navW] of nav) {
  if (name === 'Components') continue
  if (Math.abs(center - w / 2) > 1 || ![NAV_WIDTH, NAV_WIDTH - 24].includes(navW)) throw new Error(`${name}：导航中心 ${center}，画板中心 ${w / 2}，导航宽 ${navW}（NAV_WIDTH=${NAV_WIDTH}）`)
}
log('导航居中：' + nav.filter(([n]) => n !== 'Components').map(([n, w, c]) => `${n} ${c}/${w / 2}`).join('；'))

// 7. 实测：day-plan、day-draft 与 day-review 的默认画板三栏（时间轴、计划项、右栏）顶端对齐（±1px），且与悬停说明定位所用的 WORKSPACE_TOP 一致；1440 下列坐标与宽度符合规范
// middle：中栏的测量节点；day-review 的中栏以待核对提醒与复盘概况开头，测量整个中栏（Lists）
const measure = (names, middle = 'Plan items') => evalJs(work, `figma.root.children.filter(p => ["day-plan", "day-draft", "day-review"].includes(p.name)).flatMap(p => p.children).filter(ab => ab.type === "FRAME" && ${JSON.stringify(names)}.includes(ab.name)).map(ab => {
  const o = ab.absoluteBoundingBox;
  const box = (name) => { const n = ab.findOne(k => k.name === name); if (!n) return null; const b = n.absoluteBoundingBox; return [Math.round(b.x - o.x), Math.round(b.y - o.y), Math.round(b.width)] };
  return [ab.name, o.width, box("Timeline"), box(${JSON.stringify(middle)}), box("Aside")];
})`)
const cols = [...measure([...DAY_PLAN_ARTBOARDS, ...DAY_DRAFT_ARTBOARDS].map((a) => a.name)), ...measure(DAY_REVIEW_ARTBOARDS.map((a) => a.name), 'Lists')]
if (cols.length !== DAY_PLAN_ARTBOARDS.length + DAY_DRAFT_ARTBOARDS.length + DAY_REVIEW_ARTBOARDS.length) throw new Error(`三栏实测只找到 ${cols.length} 张画板`)
for (const [name, w, tl, list, detail] of cols) {
  const tops = [tl[1], list[1], detail[1]]
  if (Math.max(...tops) - Math.min(...tops) > 1 || Math.abs(tops[0] - WORKSPACE_TOP) > 1) throw new Error(`${name}：三栏顶端 ${tops.join('/')}，WORKSPACE_TOP=${WORKSPACE_TOP}`)
  if (w === 1440 && JSON.stringify([tl, list, detail].map(([x, , cw]) => [x, cw])) !== JSON.stringify([[32, 128], [176, 782], [978, 430]])) throw new Error(`${name}：列坐标与宽度 ${JSON.stringify([tl, list, detail])}`)
}
// 状态变体（ticket 28、29、42）：标题提示条可把工作区整体下移，只要求各栏顶端互相对齐；没有选中对象的变体不显示右栏，计划工作区随之加宽到 1232。
// day-review 变体与默认画板一样测量整个中栏（Lists）
const VARIANT_BOARDS = [...DAY_PLAN_VARIANTS, ...DAY_DRAFT_VARIANTS, ...DAY_PLAN_REVIEW_VARIANTS]
const vcols = [...measure(VARIANT_BOARDS.map((a) => a.name)), ...measure(DAY_REVIEW_VARIANTS.map((a) => a.name), 'Lists')]
if (vcols.length !== VARIANT_BOARDS.length + DAY_REVIEW_VARIANTS.length) throw new Error(`变体实测只找到 ${vcols.length} 张画板`)
for (const [name, , tl, list, detail] of vcols) {
  if (!tl || !list) throw new Error(`${name}：缺少 Timeline 或中栏`)
  const tops = [tl, list, detail].filter(Boolean).map((b) => b[1])
  const want = detail ? [[32, 128], [176, 782], [978, 430]] : [[32, 128], [176, 1232]]
  if (Math.max(...tops) - Math.min(...tops) > 1) throw new Error(`${name}：各栏顶端 ${tops.join('/')}`)
  if (JSON.stringify([tl, list, detail].filter(Boolean).map(([x, , cw]) => [x, cw])) !== JSON.stringify(want)) throw new Error(`${name}：列坐标与宽度 ${JSON.stringify([tl, list, detail])}`)
}
log('变体各栏对齐：' + vcols.map(([n, , tl, , d]) => `${n.replace(/^day-(plan|draft|review) \/ 变体 \/ /, '$1：')} 顶端 ${tl[1]}${d ? '' : '（无右栏）'}`).join('；'))
log('三栏对齐：' + cols.map(([n, , tl, list, d]) => `${n} 顶端 ${tl[1]}/${list[1]}/${d[1]}，x ${tl[0]}/${list[0]}/${d[0]}，宽 ${tl[2]}/${list[2]}/${d[2]}`).join('；'))

// 悬停说明：不与时间轴卡片（刻度、当前时刻线、任务块）及被悬停的列表行相交，高度与定位所用的 TOOLTIP_H 一致
const tips = evalJs(work, `figma.root.children.filter(p => p.name === "day-plan").flatMap(p => p.children).filter(ab => ab.type === "FRAME").flatMap(ab => {
  const tip = ab.findOne(n => n.type === "INSTANCE" && n.name === "Tooltip");
  if (!tip) return [];
  const hit = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
  const t = tip.absoluteBoundingBox;
  const row = ab.findAll(n => n.name.startsWith("Plan item/") && n.strokes && n.strokes.length && !n.findOne(k => k.name === "Selection" && k.fills && k.fills.length))[0];
  return [[ab.name, Math.round(t.height), hit(t, ab.findOne(n => n.name === "Timeline").absoluteBoundingBox), row ? row.name : null, row ? hit(t, row.absoluteBoundingBox) : null]];
})`)
for (const [name, h, onTimeline, rowName, onRow] of tips) {
  if (h !== TOOLTIP_H || onTimeline || !rowName || onRow) throw new Error(`${name}：悬停说明高 ${h}（TOOLTIP_H=${TOOLTIP_H}），压时间轴 ${onTimeline}，悬停行 ${rowName} 被遮挡 ${onRow}`)
}
log('悬停说明定位：' + tips.map(([n, h, , r]) => `${n} 高 ${h}，不压时间轴与 ${r}`).join('；'))

// 8. 实测（ticket 30）：Components 页根框、分区、Body 与其中的组件集等容器包住全部可见子项，组件集内变体互不重叠，分区之间不重叠
const compBad = evalJs(work, `(() => {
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
})()`)
if (compBad.length) throw new Error(`Components 页布局：\n${compBad.join('\n')}`)
log('Components 页：容器包住全部子项，分区与组件集变体互不重叠')

copyFileSync(work, OUT)
log(`已写入 ${OUT}`)
