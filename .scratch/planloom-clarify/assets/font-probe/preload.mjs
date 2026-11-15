// 探针记录：用 node --import 预加载，经内部 API fontManager.markLoaded 注册本地字体（OpenPencil 0.16.0）。
// OP_CORE_TEXT：@open-pencil/core 的 dist/text/index.js 路径，运行时解析，例如
//   "$(dirname "$(readlink -f "$(which openpencil)")")/../node_modules/@open-pencil/core/dist/text/index.js"
// OP_FONTS："family|style|path;..."，字体文件由 ttc-extract.mjs 从系统 TTC 拆出，不入库。
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const { fontManager } = await import(pathToFileURL(process.env.OP_CORE_TEXT).href)
for (const spec of (process.env.OP_FONTS || '').split(';').filter(Boolean)) {
  const [family, style, path] = spec.split('|')
  const buf = readFileSync(path)
  fontManager.markLoaded(family, style, buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), 'local')
}
