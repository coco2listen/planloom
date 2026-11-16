// 从零重建 docs/design/frontend/planloom.fig：种子文档 → 令牌 → Components 页 → goal-detail 画板。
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
tool(work, 'create_page', { name: 'goal-detail' })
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
for (const [i, [key, fn]] of SECTIONS.entries()) {
  tool(work, 'render', { parent_id: nodeId(work, 'Components', 'Components'), insert_index: i, jsx: fn() })
  log(`Components：${key}`)
}

// 弹窗与浮层的内容区设为插槽：实例可放自己的内容
const slotIds = evalJs(work, `figma.root.findAll(n => n.type === "FRAME" && n.name.startsWith("Slot/") && n.parent && n.parent.type === "COMPONENT" || (n.type === "FRAME" && n.name.startsWith("Slot/") && n.parent && n.parent.parent && n.parent.parent.type === "COMPONENT")).map(n => n.id)`)
for (const id of slotIds) tool(work, 'create_slot', { id })
log(`插槽：${slotIds.length} 个`)

// 4. 页面画板
const page = pageId(work, 'goal-detail')
for (const ab of [...ARTBOARDS, ...VARIANTS]) {
  tool(work, 'render', { parent_id: page, x: ab.x, y: ab.y, jsx: ab.jsx() })
  log(`画板：${ab.name}`)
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
for (const name of ['Components', 'goal-detail']) {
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
if (nav.filter(([n]) => n !== 'Components').length < ARTBOARDS.length) throw new Error(`导航实测数量不符：${JSON.stringify(nav)}`)
for (const [name, w, center, navW] of nav) {
  if (name === 'Components') continue
  if (Math.abs(center - w / 2) > 1 || ![NAV_WIDTH, NAV_WIDTH - 24].includes(navW)) throw new Error(`${name}：导航中心 ${center}，画板中心 ${w / 2}，导航宽 ${navW}（NAV_WIDTH=${NAV_WIDTH}）`)
}
log('导航居中：' + nav.filter(([n]) => n !== 'Components').map(([n, w, c]) => `${n} ${c}/${w / 2}`).join('；'))

copyFileSync(work, OUT)
log(`已写入 ${OUT}`)
