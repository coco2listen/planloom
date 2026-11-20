// 导出画板 PNG 并检查文字完整性（ADR 0003：缺字体或缺字形时整行不画，CLI 仍成功退出）。
// 用法：node docs/design/frontend/tools/check-text.mjs <file.fig> <输出目录> [画板名前缀...] [--boards <画板名...>] [--changed <基线快照.json> <新快照.json>]
//   不给画板范围时检查全部画板；前缀、--boards（完整名称）与 --changed 可以同时给出，取并集。
//   --changed：只检查生成 JSX 相对基线有变化的画板（快照由 goal-detail-build/build.mjs --snapshot 生成，判定规则见 jsx-diff.mjs）；
//     Components 分区、令牌或图标输入有变化时检查全部画板。
//   1. 每个 TEXT 节点的字体族必须是 PingFang SC，字重只能是 Regular / Medium / Semi Bold（始终检查整个文件）；
//   2. 逐个导出所选的顶层画板，每个可见、未被画板边缘或画板内裁切内容的框（如浮层的滚动区）截去一半以上、未被 Dialog/*、Drawer/*、Popover/* 图层（及「悬停」状态画板中的 Tooltip 实例）遮住的文字区域必须有足够的笔画像素。
// 整个文件只加载一次（经 openpencil.sh --script 运行 headless.mjs），文字区域一次取回全部所选画板。
// 依赖 python3 与 Pillow；任一检查失败时以非零状态退出。
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { jsxDiff } from './jsx-diff.mjs'

const here = dirname(fileURLToPath(import.meta.url))
if (!process.env.OP_CLI_PKG) {
  const r = spawnSync(join(here, 'openpencil.sh'), ['--script', fileURLToPath(import.meta.url), ...process.argv.slice(2)], { stdio: 'inherit' })
  process.exit(r.status ?? 1)
}
const { openDocument, exportPng, evalJs, boardsOf } = await import('./headless.mjs')

const args = process.argv.slice(2)
const flagAt = args.findIndex((a) => a.startsWith('--'))
const [file, outDir, ...prefixes] = flagAt < 0 ? args : args.slice(0, flagAt)
const listOf = (flag) => {
  if (!args.includes(flag)) return undefined
  const rest = args.slice(args.indexOf(flag) + 1)
  const end = rest.findIndex((a) => a.startsWith('--'))
  return end < 0 ? rest : rest.slice(0, end)
}
const names = listOf('--boards')
const changed = listOf('--changed')
if (!file || !outDir || (changed && changed.length !== 2)) {
  console.error('用法：node check-text.mjs <file.fig> <输出目录> [画板名前缀...] [--boards <画板名...>] [--changed <基线快照.json> <新快照.json>]')
  process.exit(2)
}
mkdirSync(outDir, { recursive: true })
const t0 = Date.now()
const graph = await openDocument(file)

const fonts = await evalJs(graph, `figma.root.findAll(n => n.type === "TEXT").map(t => [t.fontName.family, t.fontName.style, t.name])`)
const badFonts = fonts.filter(([family, style]) => family !== 'PingFang SC' || !['Regular', 'Medium', 'Semi Bold'].includes(style))
console.log(`字体：${fonts.length} 个文字节点，不合规 ${badFonts.length}`)
for (const b of badFonts.slice(0, 20)) console.log('   ', JSON.stringify(b))
let failed = badFonts.length > 0

// 画板范围：没有任何范围参数时为全部画板
let diffAll = false
let diffNames = []
if (changed) {
  const d = jsxDiff(...changed.map((f) => JSON.parse(readFileSync(f, 'utf8'))))
  diffAll = d.check === null
  diffNames = d.check ?? []
  console.log(diffAll ? '生成 JSX：Components 分区或令牌、图标输入有变化，检查全部画板' : `生成 JSX：${diffNames.length} 张画板有变化${diffNames.length ? `（${diffNames.join('、')}）` : ''}`)
}
const all = await boardsOf(graph)
const scoped = prefixes.length > 0 || names !== undefined || changed !== undefined
const boards = all.filter((b) => !scoped || diffAll || prefixes.some((p) => b.name.startsWith(p)) || names?.includes(b.name) || diffNames.includes(b.name))
const missingNames = [...(names ?? []), ...diffNames].filter((n) => !all.some((b) => b.name === n))
for (const n of missingNames) console.log(`文件中没有画板：${n}`)
if (missingNames.length) failed = true

const regions = boards.length
  ? await evalJs(
      graph,
      `Object.fromEntries(${JSON.stringify(boards.map((b) => b.id))}.map(id => {
      const ab = figma.getNodeById(id);
      const o = ab.absoluteBoundingBox;
      const shown = n => { for (let p = n; p && p !== ab; p = p.parent) if (p.visible === false) return false; return true };
      // 遮挡层：名为 Dialog/*、Drawer/*、Popover/* 的图层；悬停说明只在名称含「悬停」的状态画板中、且必须是 Tooltip 组件的实例才算，
      // 普通画板里的任何重叠仍按缺失报告。被遮挡而跳过的文字逐条列出，便于核对
      const isTooltip = n => n.type === "INSTANCE" && ab.name.includes("悬停") && n.mainComponent && n.mainComponent.parent && n.mainComponent.parent.name === "Tooltip";
      const covers = ab.findAll(n => (["Dialog/", "Drawer/", "Popover/"].some(p => n.name.startsWith(p)) || isTooltip(n)) && shown(n));
      const inside = (n, c) => { for (let p = n; p; p = p.parent) if (p === c) return true; return false };
      const hidden = t => covers.some(c => { if (inside(t, c)) return false; const a = t.absoluteBoundingBox, b = c.absoluteBoundingBox;
        return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y });
      // 画板内裁切内容的框（clipsContent）截去一半以上面积的文字与画板边缘外的文字同样算在可视范围外，不检查
      const cut = t => { const a = t.absoluteBoundingBox; let x1 = a.x, y1 = a.y, x2 = a.x + a.width, y2 = a.y + a.height;
        for (let p = t.parent; p && p !== ab; p = p.parent) if (p.type === "FRAME" && p.clipsContent === true) { const b = p.absoluteBoundingBox;
          x1 = Math.max(x1, b.x); y1 = Math.max(y1, b.y); x2 = Math.min(x2, b.x + b.width); y2 = Math.min(y2, b.y + b.height) }
        return Math.max(0, x2 - x1) * Math.max(0, y2 - y1) < 0.5 * a.width * a.height };
      const all = ab.findAll(n => n.type === "TEXT" && n.characters.trim().length > 0 && shown(n));
      return [id, {
        skipped: all.filter(hidden).map(t => t.characters.slice(0, 20)),
        cut: all.filter(t => !hidden(t) && cut(t)).length,
        texts: all.filter(t => !hidden(t) && !cut(t)).map(t => {
          const r = t.absoluteBoundingBox;
          return { name: t.name, text: t.characters.slice(0, 30), chars: t.characters.split("").filter(c => c.trim()).length, lines: t.characters.split(String.fromCharCode(10)).length, size: typeof t.fontSize === "number" ? t.fontSize : 14, x: r.x - o.x, y: r.y - o.y, w: r.width, h: r.height };
        }),
      }];
    }))`,
    )
  : {}

let missing = 0
for (const b of boards) {
  const slug = b.name.replace(/[\s/\\:]+/g, '_')
  const png = join(outDir, `${slug}.png`)
  const { png: data, fontIssues } = await exportPng(graph, b.id)
  writeFileSync(png, data)
  const { texts, skipped, cut } = regions[b.id]
  const boxes = join(outDir, `${slug}.texts.json`)
  writeFileSync(boxes, JSON.stringify(texts))
  const r = JSON.parse(execFileSync('python3', ['-I', join(here, 'check-text.py'), png, boxes], { encoding: 'utf8' }))
  console.log(`${b.page} / ${b.name}：${r.size.join('×')}，文字 ${r.checked} 处已检查、${r.clipped + cut} 处在可视范围外，缺失 ${r.missing.length}`)
  if (fontIssues.length) console.log(`    字体替换：${fontIssues.join(', ')}`)
  for (const m of r.missing) console.log('    缺失：', JSON.stringify(m))
  if (skipped.length) console.log(`    被遮挡层盖住、未检查 ${skipped.length} 处：${skipped.join('｜')}`)
  if (r.missing.length) failed = true
  missing += r.missing.length
}
console.log(`共检查 ${boards.length}/${all.length} 张画板，文字缺失 ${missing}；用时 ${((Date.now() - t0) / 1000).toFixed(1)}s`)
process.exit(failed ? 1 : 0)
