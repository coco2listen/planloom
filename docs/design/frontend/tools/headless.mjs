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

const { BUILTIN_IO_FORMATS, IORegistry, extractExportGraph, findPageId } = await load('@open-pencil/core/io')
const { populateAllFigPages } = await load('@open-pencil/core/io/formats/fig')
const { computeContentBounds, createCanvasKitRasterCodec, initCanvasKit } = await load('@open-pencil/core/io/formats/raster')
const { SkiaRenderer } = await load('@open-pencil/core/canvas')
const { computeAllLayouts } = await load('@open-pencil/core/layout')
const { prepareGraphFonts } = await load('@open-pencil/core/text')
const { FigmaAPI } = await load('@open-pencil/core/figma-api')
const { compileScript } = await load('@open-pencil/core/tools')

const io = new IORegistry(BUILTIN_IO_FORMATS)
const ck = await initCanvasKit()
const codec = createCanvasKitRasterCodec(ck)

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

// 与 `openpencil export --node <id>`（PNG、scale 1、字体策略 warn）相同；字体替换不中断，返回在 fontIssues 中。
// 高于 TALL_HEIGHT 的画板改走 exportTall，解码后的 RGBA 与 CLI 整张导出逐字节相同
export async function exportPng(graph, nodeId) {
  const status = await prepareGraphFonts(graph, [nodeId])
  const bounds = computeContentBounds(graph, [nodeId])
  const png = bounds && bounds.maxY - bounds.minY > TALL_HEIGHT
    ? await exportTall(graph, nodeId, bounds)
    : (await io.exportContent('png', { graph, target: { scope: 'node', nodeId }, fileName: `${nodeId}.png` }, { format: 'PNG', scale: 1, quality: undefined })).data
  return { png, fontIssues: status.faithful ? [] : status.issues.map((f) => `${f.family} ${f.style}`) }
}

// CLI 先按 2 倍分辨率画到整张表面，再对表面截图后缩小；3424×14906 能导出，3424×15132 时 canvaskit Aborted()
// （推断为截图又复制一份 2 倍像素，wasm 堆分配失败）。exportTall 同样画到整张 2 倍表面（矩阵与 CLI 相同），但不截图，按条缩小后拼成整张 PNG。
// 不能改为平移画布、按段渲染：坐标变小后 float32 舍入不同，字形抗锯齿最多相差 42/255（3424×14402 实测）。
// 2 倍表面需要一整块连续内存，上限按画板面积设定：宽 3424 时高 20000–32000 在新进程中、先导出其他画板之后、同一画板连续导出两次都实测通过；
// 上限取 3424×26000，低于 Pillow 的 MAX_IMAGE_PIXELS（89478485，check-text.py 超过时告警）。
export const TALL_HEIGHT = 12000
export const MAX_TALL_PIXELS = 3424 * 26000
const STRIP = 512

async function exportTall(graph, nodeId, bounds) {
  const width = Math.ceil(bounds.maxX - bounds.minX)
  const height = Math.ceil(bounds.maxY - bounds.minY)
  if (width * height > MAX_TALL_PIXELS) throw new Error(`画板 ${nodeId}（${width}×${height}）超过已验证的导出面积 3424×26000：先压缩画板，或重新实测 exportTall 的内存上限后调整 MAX_TALL_PIXELS`)
  const pageId = findPageId(graph, nodeId)
  // 只支持顶层画板（各检查工具都按 boardsOf 导出），省去 CLI 对非顶层节点的世界坐标换算
  if (graph.getNode(nodeId).parentId !== pageId) throw new Error(`exportTall 只支持顶层画板：${nodeId}`)
  // 以下照抄 headlessRenderNodes、renderNodesToImage 与 renderToSurface（src/io/formats/raster/headless.ts、render.ts）
  const renderer = await tallRenderer()
  renderer.invalidateAllPictures()
  await renderer.prepareForExport(graph, pageId, [nodeId])
  const extracted = extractExportGraph(graph, { scope: 'selection', nodeIds: [nodeId] })
  const renderGraph = needsSceneBackdrop(graph, nodeId) ? graph : extracted.graph
  const renderPageId = renderGraph === graph ? pageId : extracted.pageId
  if (renderGraph !== graph) {
    renderGraph.getNode(renderPageId).childIds = [nodeId]
    renderGraph.clearAbsPosCache()
  }
  const info = (w, h) => ({ alphaType: ck.AlphaType.Premul, colorType: ck.ColorType.RGBA_8888, colorSpace: ck.ColorSpace.SRGB, width: w, height: h })
  const out = new Uint8Array(width * height * 4)
  // 条带缓冲先分配，缩小时不必再扩堆
  const stripPixels = ck.Malloc(Uint8Array, width * STRIP * 4)
  const pixels = ck.Malloc(Uint8Array, width * 2 * height * 2 * 4)
  const surface = ck.MakeRasterDirectSurface(info(width * 2, height * 2), pixels, width * 8)
  try {
    if (!surface) throw new Error(`无法创建 ${width * 2}×${height * 2} 的渲染表面`)
    const canvas = surface.getCanvas()
    canvas.scale(2, 2)
    canvas.clear(ck.TRANSPARENT)
    canvas.scale(1, 1)
    canvas.translate(-bounds.minX, -bounds.minY)
    renderer.renderSceneToCanvas(canvas, renderGraph, renderPageId)
    surface.flush()
    // CLI 对整张截图按线性插值缩小一半，每个像素只取对应的 2×2 个像素，按条缩小结果相同
    for (let y = 0; y < height; y += STRIP) {
      const h = Math.min(STRIP, height - y)
      // 先复制到 JS：MakeImage 自己分配内存时堆可能扩张，指向 wasm 堆的旧视图会失效
      const strip = ck.MakeImage(info(width * 2, h * 2), pixels.toTypedArray().slice(y * 2 * width * 8, (y + h) * 2 * width * 8), width * 8)
      const small = ck.MakeRasterDirectSurface(info(width, h), stripPixels, width * 4)
      try {
        const sc = small.getCanvas()
        sc.clear(ck.TRANSPARENT)
        sc.drawImageRectOptions(strip, ck.LTRBRect(0, 0, width * 2, h * 2), ck.LTRBRect(0, 0, width, h), ck.FilterMode.Linear, ck.MipmapMode.None, null)
        small.flush()
        out.set(stripPixels.toTypedArray().subarray(0, width * h * 4), y * width * 4)
      } finally {
        small.delete()
        strip.delete()
      }
    }
  } finally {
    surface?.delete()
    ck.Free(pixels)
    ck.Free(stripPixels)
  }
  // 与 CLI 相同，以预乘像素按 PNG（quality 100）编码
  const image = ck.MakeImage(info(width, height), out, width * 4)
  try {
    const encoded = image?.encodeToBytes(ck.ImageFormat.PNG, 100)
    if (!encoded) throw new Error(`PNG 编码失败：${nodeId}`)
    return new Uint8Array(encoded)
  } finally {
    image?.delete()
  }
}

let renderer
async function tallRenderer() {
  if (renderer) return renderer
  const surface = ck.MakeSurface(1, 1)
  if (!surface) throw new Error('无法创建 CanvasKit 表面')
  renderer = new SkiaRenderer(ck, surface)
  renderer.viewportWidth = 1
  renderer.viewportHeight = 1
  renderer.dpr = 1
  await renderer.loadFonts()
  return renderer
}

function needsSceneBackdrop(graph, nodeId) {
  const node = graph.getNode(nodeId)
  if (!node) return false
  if (node.blendMode !== 'NORMAL' && node.blendMode !== 'PASS_THROUGH') return true
  if (node.effects.some((e) => e.visible && e.type === 'BACKGROUND_BLUR')) return true
  return node.childIds.some((id) => needsSceneBackdrop(graph, id))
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
