// OpenPencil CLI 的 PingFang SC 预加载脚本（ADR 0003）。
// 用法：经同目录 openpencil.sh 调用，不单独运行。
//
// 兼容性风险：依赖 OpenPencil 0.16.0 未公开的内部 API `fontManager.markLoaded`
// 与 `@open-pencil/core/dist/text/index.js` 的目录结构，升级 OpenPencil 后必须重新验证字体加载。
//
// 环境变量（由 openpencil.sh 在运行时解析，不写死个人电脑路径）：
//   OP_CORE_TEXT  @open-pencil/core 的 dist/text/index.js
//   OP_FONT_TTC   系统 PingFang.ttc
// 字体在内存中从 TTC 拆出，不落盘、不入库（PingFang 不可再分发）。
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const FAMILY = 'PingFang SC'
// OpenPencil 按 weightToStyle 请求样式名：400 Regular、500 Medium、600 SemiBold
const STYLES = { Regular: ['Regular'], Medium: ['Medium'], Semibold: ['SemiBold', 'Semi Bold'] }

const ttc = readFileSync(process.env.OP_FONT_TTC)
if (ttc.toString('ascii', 0, 4) !== 'ttcf') throw new Error(`不是 TTC 文件：${process.env.OP_FONT_TTC}`)

function tables(off) {
  const n = ttc.readUInt16BE(off + 4)
  return Array.from({ length: n }, (_, i) => {
    const r = off + 12 + 16 * i
    return { r, tag: ttc.toString('ascii', r, r + 4), offset: ttc.readUInt32BE(r + 8), length: ttc.readUInt32BE(r + 12) }
  })
}

// 读取 name 表中的英文名称（nameID 1/2 为家族与子家族，16/17 为排版家族与子家族）
function names(off) {
  const name = tables(off).find((t) => t.tag === 'name')
  const base = name.offset
  const count = ttc.readUInt16BE(base + 2)
  const strings = base + ttc.readUInt16BE(base + 4)
  const out = {}
  for (let i = 0; i < count; i++) {
    const r = base + 6 + 12 * i
    const [platform, , lang, id, len, o] = [0, 2, 4, 6, 8, 10].map((d) => ttc.readUInt16BE(r + d))
    if (platform !== 3 || lang !== 0x409 || out[id]) continue
    const buf = Buffer.from(ttc.subarray(strings + o, strings + o + len))
    out[id] = buf.swap16().toString('utf16le')
  }
  return out
}

// 把 TTC 中的一个字形重组为独立 TTF
function extract(off) {
  const ts = tables(off)
  const headerLen = 12 + 16 * ts.length
  const head = Buffer.alloc(headerLen)
  ttc.copy(head, 0, off, off + 12)
  const chunks = []
  let pos = headerLen
  ts.forEach((t, i) => {
    ttc.copy(head, 12 + 16 * i, t.r, t.r + 8)
    head.writeUInt32BE(pos, 12 + 16 * i + 8)
    head.writeUInt32BE(t.length, 12 + 16 * i + 12)
    const pad = (4 - (t.length % 4)) % 4
    chunks.push(ttc.subarray(t.offset, t.offset + t.length), Buffer.alloc(pad))
    pos += t.length + pad
  })
  const out = Buffer.concat([head, ...chunks])
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength)
}

const { fontManager } = await import(pathToFileURL(process.env.OP_CORE_TEXT).href)
const count = ttc.readUInt32BE(8)
const found = new Set()
for (let i = 0; i < count; i++) {
  const off = ttc.readUInt32BE(12 + 4 * i)
  const n = names(off)
  const family = n[16] ?? n[1]
  const sub = n[17] ?? n[2]
  if (family !== FAMILY || !STYLES[sub]) continue
  const data = extract(off)
  for (const style of STYLES[sub]) fontManager.markLoaded(FAMILY, style, data, 'local')
  found.add(sub)
}
const missing = Object.keys(STYLES).filter((s) => !found.has(s))
if (missing.length) throw new Error(`${process.env.OP_FONT_TTC} 中缺少 ${FAMILY} 字重：${missing.join(', ')}`)
