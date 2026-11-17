// 在一个进程中打开 .fig 并完成只读检查：按画板导出 PNG、解码为 RGBA、执行 Figma 插件 API 脚本。
// 与逐次调用 `openpencil export --node`、`openpencil eval` 相比，整个文件只加载一次。
// 用法：只在 openpencil.sh --script 下导入（需要 PingFang SC 预加载，以及与预加载相同的 @open-pencil/core 实例）。
//
// 加载、布局与导出步骤照抄 OpenPencil 0.16.0 CLI 的 `export --node` 与 `eval`（src/headless.ts、src/commands/export/index.ts），
// 依赖 @open-pencil/core 的公开子路径；升级 OpenPencil 后必须重新与 CLI 导出逐像素比对。
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

if (!process.env.OP_CLI_PKG || !process.env.OP_FONT_TTC) throw new Error('headless.mjs 只能经 openpencil.sh --script 运行')
const req = createRequire(join(process.env.OP_CLI_PKG, 'package.json'))
const load = (spec) => import(pathToFileURL(req.resolve(spec)).href)

const { BUILTIN_IO_FORMATS, IORegistry } = await load('@open-pencil/core/io')
const { populateAllFigPages } = await load('@open-pencil/core/io/formats/fig')
const { createCanvasKitRasterCodec, initCanvasKit } = await load('@open-pencil/core/io/formats/raster')
const { computeAllLayouts } = await load('@open-pencil/core/layout')
const { prepareGraphFonts } = await load('@open-pencil/core/text')
const { FigmaAPI } = await load('@open-pencil/core/figma-api')
const { compileScript } = await load('@open-pencil/core/tools')

const io = new IORegistry(BUILTIN_IO_FORMATS)
const codec = createCanvasKitRasterCodec(await initCanvasKit())

// 与 CLI 相同：读入后按文件计算布局，再展开全部页面。
// 一个进程只能打开一个文件：节点 ID 在不同文件之间重复（如 0:6），渲染缓存按 ID 命中时会把前一个文件的矢量画到后一个文件上
let opened
export async function openDocument(file) {
  if (opened) throw new Error(`一个进程只能打开一个文件：已打开 ${opened}`)
  opened = file
  const { graph } = await io.readDocument({ name: file, data: new Uint8Array(readFileSync(file)) })
  graph.applyDerivedLayoutDuring(() => computeAllLayouts(graph))
  if (populateAllFigPages(graph)) graph.applyDerivedLayoutDuring(() => computeAllLayouts(graph))
  return graph
}

// 与 `openpencil export --node <id>`（PNG、scale 1、字体策略 warn）相同；字体替换不中断，返回在 fontIssues 中
export async function exportPng(graph, nodeId) {
  const status = await prepareGraphFonts(graph, [nodeId])
  const result = await io.exportContent('png', { graph, target: { scope: 'node', nodeId }, fileName: `${nodeId}.png` }, { format: 'PNG', scale: 1, quality: undefined })
  return { png: result.data, fontIssues: status.faithful ? [] : status.issues.map((f) => `${f.family} ${f.style}`) }
}

export function decodePng(bytes) {
  const img = codec.decode(bytes)
  if (!img) throw new Error('PNG 解码失败')
  return img
}

// 与 `openpencil eval --json` 相同的返回值（只读，不写回）
export async function evalJs(graph, code) {
  const result = await compileScript(code)(new FigmaAPI(graph))
  return result === undefined ? undefined : JSON.parse(JSON.stringify(result))
}

// 各页面的顶层画板，按文件顺序
export const boardsOf = (graph) => evalJs(graph, `figma.root.children.flatMap(p => p.children.filter(n => n.type === "FRAME").map(n => ({ id: n.id, name: n.name, page: p.name })))`)
