// 逐像素比较两个 .fig 中的同名画板：每个文件在各自的子进程中只加载一次并导出 PNG，再比较解码出的 RGBA 原始字节。
// 用法：node docs/design/frontend/tools/compare-boards.mjs <基线.fig> <新.fig> [--boards <画板名...>] [--out <目录>] [--base-area]
//   不带 --boards 时比较基线中的全部顶层画板（含 Components）；画板按「页面 / 名称」配对，节点 ID 在两次构建之间不同，不参与配对。
//   --base-area：新画板比基线宽或高（如 Components 新增分区）时，只比较新画板左上角与基线同尺寸的区域，相同即算一致；
//     用于证明原有区域不变，新增区域另行目视核对。新画板更小时照常报告尺寸不同。
//   --out：不一致的画板把两边的 PNG 写到该目录，便于目视核对。
// 两个文件不能在同一进程中导出（见 headless.mjs：渲染缓存按节点 ID 命中，会跨文件串用矢量）。
// 任何画板缺失、尺寸不同或像素不同时以 1 退出。
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const self = fileURLToPath(import.meta.url)
if (!process.env.OP_CLI_PKG) {
  const r = spawnSync(join(here, 'openpencil.sh'), ['--script', self, ...process.argv.slice(2)], { stdio: 'inherit' })
  process.exit(r.status ?? 1)
}
const { openDocument, exportPng, decodePng, boardsOf } = await import('./headless.mjs')

const args = process.argv.slice(2)
const listOf = (flag) => {
  if (!args.includes(flag)) return undefined
  const rest = args.slice(args.indexOf(flag) + 1)
  const end = rest.findIndex((a) => a.startsWith('--'))
  return end < 0 ? rest : rest.slice(0, end)
}
const key = (b) => `${b.page} / ${b.name}`

// 子进程：导出一个文件中的画板，写 manifest.json（「页面 / 名称」→ PNG 文件）
if (args[0] === '--export') {
  const [, file, dir] = args
  const only = listOf('--boards')
  const graph = await openDocument(file)
  const boards = (await boardsOf(graph)).filter((b) => !only || only.includes(b.name))
  const manifest = []
  for (const [i, b] of boards.entries()) {
    const { png, fontIssues } = await exportPng(graph, b.id)
    writeFileSync(join(dir, `${i}.png`), png)
    manifest.push({ key: key(b), name: b.name, png: `${i}.png`, fontIssues })
  }
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest))
  process.exit(0)
}

const flagAt = args.findIndex((a) => a.startsWith('--'))
const [baseFile, nextFile] = flagAt < 0 ? args : args.slice(0, flagAt)
const only = listOf('--boards')
const outDir = listOf('--out')?.[0]
const baseArea = args.includes('--base-area')
if (!baseFile || !nextFile) {
  console.error('用法：node compare-boards.mjs <基线.fig> <新.fig> [--boards <画板名...>] [--out <目录>] [--base-area]')
  process.exit(2)
}

const t0 = Date.now()
const exportAll = (file) => {
  const dir = mkdtempSync(join(tmpdir(), 'pl-cmp-'))
  const r = spawnSync(join(here, 'openpencil.sh'), ['--script', self, '--export', file, dir, ...(only ? ['--boards', ...only] : [])], { stdio: 'inherit' })
  if (r.status !== 0) throw new Error(`导出 ${file} 失败`)
  return JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')).map((m) => ({ ...m, png: join(dir, m.png) }))
}
const [base, next] = [exportAll(baseFile), exportAll(nextFile)]
const nextBy = new Map(next.map((b) => [b.key, b]))
const unknown = (only ?? []).filter((n) => !base.some((b) => b.name === n))

let bad = unknown.length
for (const n of unknown) console.log(`基线中没有画板：${n}`)
let same = 0
for (const b of base) {
  const n = nextBy.get(b.key)
  if (!n) {
    console.log(`新文件缺少：${b.key}`)
    bad++
    continue
  }
  for (const [side, r] of [['基线', b], ['新文件', n]]) if (r.fontIssues.length) console.log(`  ${side} ${b.key} 字体替换：${r.fontIssues.join(', ')}`)
  const [ia, ib] = [decodePng(readFileSync(b.png)), decodePng(readFileSync(n.png))]
  const sameSize = ia.width === ib.width && ia.height === ib.height
  if (sameSize && Buffer.compare(Buffer.from(ia.data), Buffer.from(ib.data)) === 0) {
    same++
    continue
  }
  // 逐像素比较基线尺寸的区域（尺寸相同时即整张画板）
  const inBase = baseArea && !sameSize && ib.width >= ia.width && ib.height >= ia.height
  let diff = 0
  if (sameSize || inBase)
    for (let y = 0; y < ia.height; y++)
      for (let x = 0; x < ia.width; x++) {
        const [i, j] = [(y * ia.width + x) * 4, (y * ib.width + x) * 4]
        if (ia.data[i] !== ib.data[j] || ia.data[i + 1] !== ib.data[j + 1] || ia.data[i + 2] !== ib.data[j + 2] || ia.data[i + 3] !== ib.data[j + 3]) diff++
      }
  if (inBase && diff === 0) {
    same++
    console.log(`基线范围内一致：${b.key}（${ia.width}×${ia.height} / ${ib.width}×${ib.height}）`)
    continue
  }
  bad++
  console.log(`不一致：${b.key}（${ia.width}×${ia.height} / ${ib.width}×${ib.height}${diff ? `，${inBase ? '基线范围内 ' : ''}${diff} 个像素不同` : ''}）`)
  if (outDir) {
    mkdirSync(outDir, { recursive: true })
    const slug = b.key.replace(/[\s/\\:]+/g, '_')
    copyFileSync(b.png, join(outDir, `${slug}.base.png`))
    copyFileSync(n.png, join(outDir, `${slug}.next.png`))
  }
}
const extra = only ? [] : next.filter((b) => !base.some((a) => a.key === b.key))
for (const b of extra) console.log(`新文件多出：${b.key}`)
console.log(`比较 ${base.length} 张画板：一致 ${same}，不一致或缺失 ${bad}${extra.length ? `，新文件多出 ${extra.length} 张（未比较）` : ''}；用时 ${((Date.now() - t0) / 1000).toFixed(1)}s`)
process.exit(bad ? 1 : 0)
