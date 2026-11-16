// 运行 openpencil analyze overlaps，并逐条识别删除线文字造成的误报（OpenPencil 0.16.0 把删除线算进文字范围）。
// 用法：node docs/design/frontend/tools/check-overlaps.mjs <file.fig> <页面名>
// 一条报告只有同时满足以下三条才记为删除线例外，逐条输出；其余报告原样按类别汇总，不做任何豁免：
//   1. 报告涉及的文字节点带删除线（STRIKETHROUGH）；
//   2. 节点实际边界不越界：parent-overflow 时完全在父级之内，sibling-overlap 时两节点边界不相交；
//   3. 在去掉全部删除线的副本上重新分析，这条报告消失。
// 只依赖 openpencil.sh；只读，不修改输入文件（删除线去除在临时副本上进行）。
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const OP = join(here, 'openpencil.sh')
const op = (args) => execFileSync(OP, args, { encoding: 'utf8', maxBuffer: 256 << 20, stdio: ['ignore', 'pipe', 'pipe'] })
const json = (out) => JSON.parse(out.slice(out.search(/^[[{]/m)))

const [file, page] = process.argv.slice(2)
if (!file || !page) {
  console.error('用法：node check-overlaps.mjs <file.fig> <页面名>')
  process.exit(2)
}

// 默认只返回前 100 条，必须放开上限才能逐条比较
const analyze = (f) => json(op(['analyze', 'overlaps', f, '--page', page, '--include-absolute', '--limit', '100000', '--json'])).overlaps
const key = (o) => [o.category, o.severity, o.nodeA.id, o.nodeB.id].join('|')

const all = analyze(file)
const copy = join(mkdtempSync(join(tmpdir(), 'pl-ov-')), 'nostrike.fig')
copyFileSync(file, copy)
op(['eval', copy, '-w', '-c', 'figma.root.findAll(n => n.type === "TEXT" && n.textDecoration === "STRIKETHROUGH").forEach(n => { n.textDecoration = "NONE" }); 1'])
const without = new Set(analyze(copy).map(key))

const candidates = all.filter((o) => !without.has(key(o)))
const checked = candidates.length
  ? json(op(['eval', file, '--json', '-c', `(${JSON.stringify(candidates.map((o) => [o.category, o.nodeA.id, o.nodeB.id]))}).map(([cat, a, b]) => {
      const A = figma.getNodeById(a), B = figma.getNodeById(b);
      let ab = A; while (ab.parent && !["CANVAS", "PAGE", "DOCUMENT"].includes(ab.parent.type)) ab = ab.parent;
      const strike = [A, B].some(n => n.type === "TEXT" && n.textDecoration === "STRIKETHROUGH");
      const p = A.absoluteBoundingBox, q = B.absoluteBoundingBox;
      const ok = cat === "parent-overflow"
        ? p.x >= q.x && p.y >= q.y && p.x + p.width <= q.x + q.width && p.y + p.height <= q.y + q.height
        : !(p.x < q.x + q.width && p.x + p.width > q.x && p.y < q.y + q.height && p.y + p.height > q.y);
      const text = [A, B].filter(n => n.type === "TEXT").map(n => n.characters.slice(0, 20)).join("｜");
      return [strike && ok, ab.name, A.name, B.name, text];
    })`]))
  : []

const exempt = new Set()
console.log(`页面 ${page}：报告 ${all.length} 条；去掉删除线后消失 ${candidates.length} 条`)
candidates.forEach((o, i) => {
  const [pass, board, a, b, text] = checked[i]
  if (pass) exempt.add(key(o))
  console.log(`  ${pass ? '删除线例外' : '不予豁免'}：${board} · ${o.category} ${o.severity} · ${a} / ${b} · ${text}`)
})
const rest = all.filter((o) => !exempt.has(key(o)))
const groups = {}
for (const o of rest) {
  const g = `${o.category} ${o.severity} · ${o.nodeA.name} / ${o.nodeB.name}`
  groups[g] = (groups[g] ?? 0) + 1
}
console.log(`其余 ${rest.length} 条（未豁免，按类别汇总）：`)
for (const [g, n] of Object.entries(groups).sort((x, y) => y[1] - x[1])) console.log(`  ${n}× ${g}`)
