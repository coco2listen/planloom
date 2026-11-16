// 构建辅助：调用带 PingFang SC 预加载的 OpenPencil CLI，并生成 design JSX 字符串。
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

export const HERE = dirname(fileURLToPath(import.meta.url))
export const ROOT = join(HERE, '../../../..')
export const OP = join(ROOT, 'docs/design/frontend/tools/openpencil.sh')
const TMP = mkdtempSync(join(tmpdir(), 'pl-build-'))

export function op(args) {
  return execFileSync(OP, args, { encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'pipe'] })
}

function parseJson(out) {
  const start = out.search(/^[[{]/m)
  const end = Math.max(out.lastIndexOf('}'), out.lastIndexOf(']'))
  return JSON.parse(out.slice(start, end + 1))
}

let n = 0
export function tool(file, name, args, { write = true } = {}) {
  const p = join(TMP, `args-${++n}.json`)
  writeFileSync(p, JSON.stringify(args))
  let out
  try {
    out = op(['tool', 'call', name, file, '--args-file', p, '--json', ...(write ? ['-w'] : [])])
  } catch (e) {
    const msg = `${e.stdout ?? ''}${e.stderr ?? ''}`
    throw new Error(`tool ${name} 失败：${msg.slice(0, 2000)}\n参数文件：${p}`)
  }
  if (/^✗/m.test(out)) throw new Error(`tool ${name} 失败：${out.slice(0, 2000)}\n参数文件：${p}`)
  const parsed = parseJson(out)
  if (parsed?.warnings?.length) console.warn(`  ${name} warnings:`, JSON.stringify(parsed.warnings).slice(0, 800))
  return parsed
}

export function evalJs(file, code, { write = false } = {}) {
  const out = op(['eval', file, '--json', '-c', code, ...(write ? ['-w'] : [])])
  return parseJson(out)
}

export function pageId(file, name) {
  const { pages } = tool(file, 'list_pages', {}, { write: false })
  const p = pages.find((x) => x.name === name)
  if (!p) throw new Error(`没有页面 ${name}`)
  return p.id
}

export function nodeId(file, name, page) {
  const out = op(['find', file, '--name', name, '--json', ...(page ? ['--page', page] : [])])
  const hits = parseJson(out).filter((x) => x.name === name)
  if (hits.length !== 1) throw new Error(`按名称 ${name} 找到 ${hits.length} 个节点`)
  return hits[0].id
}

// ---------- JSX 生成 ----------
const TOKENS = JSON.parse(readFileSync(join(HERE, 'tokens.tokens.json'), 'utf8'))
export const hex = (name) => {
  const t = TOKENS.color[name]
  if (!t) throw new Error(`未定义颜色令牌 ${name}`)
  return t.$value
}

export const raw = (s) => ({ raw: s })
export const dv = (name) => raw(`designVar(${JSON.stringify(name)})`)
export const col = (name) => (hex(name), dv(`color/${name}`))
export const rad = (name) => dv(`radius/${name}`)

function attrs(p) {
  return Object.entries(p)
    .filter(([, x]) => x !== undefined && x !== null)
    .map(([k, x]) => {
      if (x === true) return k
      if (x === false) return `${k}={false}`
      if (typeof x === 'number') return `${k}={${x}}`
      if (typeof x === 'string') {
        if (x.includes('"')) throw new Error(`属性 ${k} 的值含双引号：${x}`)
        return `${k}="${x}"`
      }
      if (x.raw !== undefined) return `${k}={${x.raw}}`
      return `${k}={${JSON.stringify(x)}}`
    })
    .join(' ')
}

export function el(tag, p = {}, ...kids) {
  const k = kids.flat(Infinity).filter((x) => x !== undefined && x !== null && x !== false && x !== '').join('')
  return k ? `<${tag} ${attrs(p)}>${k}</${tag}>` : `<${tag} ${attrs(p)} />`
}

export const Frame = (p, ...k) => el('Frame', p, ...k)
export const textRef = (id) => raw(`[{propertyId:${JSON.stringify(id)},field:"TEXT"}]`)
export const visRef = (id) => raw(`[{propertyId:${JSON.stringify(id)},field:"VISIBLE"}]`)

// 文字一律 PingFang SC，字号与行高绑定令牌
export function T(text, o = {}) {
  const { size = 'base', weight = 400, color = 'foreground', prop, name, ...rest } = o
  return el(
    'Text',
    {
      name: name ?? (prop ? prop : text.slice(0, 24)),
      font: 'PingFang SC',
      size: dv(`text/${size}`),
      lineHeight: dv(`leading/${size}`),
      weight,
      color: col(color),
      propertyRefs: prop ? textRef(prop) : undefined,
      ...rest,
    },
    `{${JSON.stringify(text)}}`,
  )
}

// Lucide 图标：从 icons.lucide.json 缓存生成内联 SVG（构建不联网）；颜色写入令牌对应的色值
const ICONS = JSON.parse(readFileSync(join(HERE, 'icons.lucide.json'), 'utf8')).icons
export function Icon(icon, size = 16, color = 'muted-foreground') {
  const body = ICONS[icon]
  if (!body) throw new Error(`图标 ${icon} 未缓存，先加入 fetch-icons.mjs 并运行`)
  return `<svg name="icon/${icon}" viewBox="0 0 24 24" w={${size}} h={${size}}>${body.replaceAll('currentColor', hex(color))}</svg>`
}

export const Inst = (of, p = {}) => el('Instance', { of, ...p })

export function writeJson(path, data) {
  writeFileSync(path, JSON.stringify(data, null, 2))
}

// 内联 SVG：0.16.0 的 Vector 不支持 d，开放描边路径用 <svg><path> 绘制。
// 非方形 SVG 的矢量节点会按较长边做成正方形并拉伸路径，所以一律用方形画布，再放进 w×h 的裁剪框
export function Svg(name, w, h, paths) {
  const side = Math.max(w, h)
  const svg = el('svg', { name: 'Paths', viewBox: `0 0 ${side} ${side}`, w: side, h: side }, paths.map((p) => p.fill
    ? el('path', { d: p.d, fill: p.fill })
    : el('path', { d: p.d, stroke: p.stroke, 'stroke-width': String(p.width), 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' })))
  return w === h ? svg.replace('name="Paths"', `name="${name}"`) : Frame({ name, w, h, overflow: 'hidden' }, svg)
}
