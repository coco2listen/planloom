// 运行 openpencil analyze overlaps，并逐条识别删除线文字造成的误报（OpenPencil 0.16.0 把删除线算进文字范围）。
// 用法：node docs/design/frontend/tools/check-overlaps.mjs <file.fig> <页面名> [--boards <画板名...>] [--changed <基线快照.json> <新快照.json>]
// 范围参数取并集；--changed 沿用 jsx-diff.mjs，只选当前页面的变化画板，共享输入变化时选择该页全部画板。
// 分析始终按整页进行，再按 nodeA 所属顶层画板归组；跨画板报告只计一次，避免改变整页报告总数。
// 一条报告只有同时满足以下三条才记为删除线例外，逐条输出；其余报告原样按类别汇总，不做任何豁免：
//   1. 报告涉及的文字节点带删除线（STRIKETHROUGH）；
//   2. 节点实际边界不越界：parent-overflow 时完全在父级之内，sibling-overlap 时两节点边界不相交；
//   3. 在去掉全部删除线的副本上重新分析，这条报告消失。
// 经 openpencil.sh 运行，复用 headless.mjs 与 jsx-diff.mjs；只读，不修改输入文件（删除线去除在临时副本上进行）。
import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { jsxDiff } from './jsx-diff.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const OP = join(here, 'openpencil.sh')
const op = (args) => execFileSync(OP, args, { encoding: 'utf8', maxBuffer: 256 << 20, stdio: ['ignore', 'pipe', 'pipe'] })
const json = (out) => JSON.parse(out.slice(out.search(/^[[{]/m)))

const [file, page, ...args] = process.argv.slice(2)
const usage = (message) => {
  if (message) console.error(message)
  console.error('用法：node check-overlaps.mjs <file.fig> <页面名> [--boards <画板名...>] [--changed <基线快照.json> <新快照.json>]')
  process.exit(2)
}
if (!file || !page || file.startsWith('--') || page.startsWith('--')) usage()
const options = new Map()
for (let i = 0; i < args.length;) {
  const flag = args[i++]
  if (!['--boards', '--changed'].includes(flag) || options.has(flag)) usage(`未知或重复参数：${flag}`)
  const values = []
  while (i < args.length && !args[i].startsWith('--')) values.push(args[i++])
  if (!values.length || (flag === '--changed' && values.length !== 2)) usage(`${flag} 参数数量不正确`)
  options.set(flag, values)
}
const names = options.get('--boards') ?? []
const changed = options.get('--changed')
let diffAll = false
let diffNames = []
if (changed) {
  const [base, next] = changed.map((f) => JSON.parse(readFileSync(f, 'utf8')))
  const d = jsxDiff(base, next)
  diffAll = d.check === null
  diffNames = (d.check ?? []).filter((n) => next.boards[n].page === page)
}

// 复用 check-text 的单进程读取环境，避免大量节点归属数据经过 CLI stdout 时被截断。
if (!process.env.OP_CLI_PKG) {
  const r = spawnSync(OP, ['--script', fileURLToPath(import.meta.url), ...process.argv.slice(2)], { stdio: 'inherit' })
  process.exit(r.status ?? 1)
}
const { openDocument, evalJs } = await import('./headless.mjs')
const graph = await openDocument(file)
const boards = await evalJs(graph, `(() => {
  const p = figma.root.children.find(p => p.name === ${JSON.stringify(page)});
  if (!p) throw new Error(${JSON.stringify(`文件中没有页面：${page}`)});
  return p.children.map(n => ({ id: n.id, name: n.name }));
})()`)
const requested = new Set([...names, ...diffNames])
const missing = [...requested].filter((n) => !boards.some((b) => b.name === n))
if (missing.length) {
  for (const n of missing) console.error(`页面 ${page} 中没有画板：${n}`)
  process.exit(2)
}
const selected = boards.filter((b) => !options.size || diffAll || requested.has(b.name))
if (changed) console.log(diffAll ? '生成 JSX：Components 分区或令牌、图标输入有变化，检查该页全部画板' : `生成 JSX：该页 ${diffNames.length} 张画板有变化`)
if (!selected.length) {
  console.log(`页面 ${page}：未选择画板`)
  process.exit(0)
}

// 默认只返回前 100 条，必须放开上限才能逐条比较
const analyze = (f) => json(op(['analyze', 'overlaps', f, '--page', page, '--include-absolute', '--limit', '100000', '--json'])).overlaps
const key = (o) => [o.category, o.severity, o.nodeA.id, o.nodeB.id].join('|')

const all = analyze(file)
const work = mkdtempSync(join(tmpdir(), 'pl-ov-'))
let without
try {
  const copy = join(work, 'nostrike.fig')
  copyFileSync(file, copy)
  op(['eval', copy, '-w', '-c', 'figma.root.findAll(n => n.type === "TEXT" && n.textDecoration === "STRIKETHROUGH").forEach(n => { n.textDecoration = "NONE" }); 1'])
  without = new Set(analyze(copy).map(key))
} finally {
  rmSync(work, { recursive: true, force: true })
}

const owners = await evalJs(graph, `Object.fromEntries(${JSON.stringify([...new Set(all.map((o) => o.nodeA.id))])}.map(id => {
  let n = figma.getNodeById(id);
  while (n.parent && !["CANVAS", "PAGE", "DOCUMENT"].includes(n.parent.type)) n = n.parent;
  return [id, n.id];
}))`)
const byBoard = new Map(boards.map((b) => [b.id, []]))
for (const o of all) {
  const bucket = byBoard.get(owners[o.nodeA.id])
  if (!bucket) throw new Error(`报告无法归属到页面 ${page} 的顶层画板：${o.nodeA.id}`)
  bucket.push(o)
}

const candidates = all.filter((o) => !without.has(key(o)))
const checked = candidates.length
  ? await evalJs(graph, `(${JSON.stringify(candidates.map((o) => [o.category, o.nodeA.id, o.nodeB.id]))}).map(([cat, a, b]) => {
      const A = figma.getNodeById(a), B = figma.getNodeById(b);
      let ab = A; while (ab.parent && !["CANVAS", "PAGE", "DOCUMENT"].includes(ab.parent.type)) ab = ab.parent;
      const strike = [A, B].some(n => n.type === "TEXT" && n.textDecoration === "STRIKETHROUGH");
      const p = A.absoluteBoundingBox, q = B.absoluteBoundingBox;
      const ok = cat === "parent-overflow"
        ? p.x >= q.x && p.y >= q.y && p.x + p.width <= q.x + q.width && p.y + p.height <= q.y + q.height
        : !(p.x < q.x + q.width && p.x + p.width > q.x && p.y < q.y + q.height && p.y + p.height > q.y);
      const text = [A, B].filter(n => n.type === "TEXT").map(n => n.characters.slice(0, 20)).join("｜");
      return [strike && ok, ab.name, A.name, B.name, text];
    })`)
  : []

const exempt = new Set()
const checks = new Map(candidates.map((o, i) => [key(o), checked[i]]))
for (const o of candidates) if (checks.get(key(o))[0]) exempt.add(key(o))
const selectedReports = selected.flatMap((b) => byBoard.get(b.id))
console.log(`页面 ${page}：报告 ${selectedReports.length} 条；去掉删除线后消失 ${selectedReports.filter((o) => checks.has(key(o))).length} 条`)
for (const board of selected) {
  const reports = byBoard.get(board.id)
  console.log(`画板 ${board.name}：报告 ${reports.length} 条`)
  for (const o of reports) {
    const check = checks.get(key(o))
    if (!check) continue
    const [pass, name, a, b, text] = check
    console.log(`  ${pass ? '删除线例外' : '不予豁免'}：${name} · ${o.category} ${o.severity} · ${a} / ${b} · ${text}`)
  }
  const rest = reports.filter((o) => !exempt.has(key(o)))
  const groups = {}
  for (const o of rest) {
    const g = `${o.category} ${o.severity} · ${o.nodeA.name} / ${o.nodeB.name}`
    groups[g] = (groups[g] ?? 0) + 1
  }
  console.log(`其余 ${rest.length} 条（未豁免，按类别汇总）：`)
  for (const [g, n] of Object.entries(groups).sort((x, y) => y[1] - x[1])) console.log(`  ${n}× ${g}`)
}
