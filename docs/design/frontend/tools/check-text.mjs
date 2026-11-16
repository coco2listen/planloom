// 导出画板 PNG 并检查文字完整性（ADR 0003：缺字体或缺字形时整行不画，CLI 仍成功退出）。
// 用法：node docs/design/frontend/tools/check-text.mjs <file.fig> <输出目录> [画板名前缀...]
//   1. 每个 TEXT 节点的字体族必须是 PingFang SC，字重只能是 Regular / Medium / Semi Bold；
//   2. 逐个导出各页面的顶层画板，每个可见、未被画板边缘截去一半以上、未被 Dialog/*、Drawer/*、Popover/* 图层遮住的文字区域必须有足够的笔画像素。
// 依赖 python3 与 Pillow；任一检查失败时以非零状态退出。
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const OP = join(here, 'openpencil.sh')
const op = (args) => execFileSync(OP, args, { encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'pipe'] })
const evalJs = (file, code) => {
  const out = op(['eval', file, '--json', '-c', code])
  return JSON.parse(out.slice(out.search(/^[[{]/m)))
}

const [file, outDir, ...prefixes] = process.argv.slice(2)
if (!file || !outDir) {
  console.error('用法：node check-text.mjs <file.fig> <输出目录> [画板名前缀...]')
  process.exit(2)
}
mkdirSync(outDir, { recursive: true })

const fonts = evalJs(file, `figma.root.findAll(n => n.type === "TEXT").map(t => [t.fontName.family, t.fontName.style, t.name])`)
const badFonts = fonts.filter(([family, style]) => family !== 'PingFang SC' || !['Regular', 'Medium', 'Semi Bold'].includes(style))
console.log(`字体：${fonts.length} 个文字节点，不合规 ${badFonts.length}`)
for (const b of badFonts.slice(0, 20)) console.log('   ', JSON.stringify(b))
let failed = badFonts.length > 0

const boards = evalJs(
  file,
  `figma.root.children.flatMap(p => p.children.filter(n => n.type === "FRAME").map(n => ({ id: n.id, name: n.name, page: p.name })))`,
).filter((b) => prefixes.length === 0 || prefixes.some((p) => b.name.startsWith(p)))

for (const b of boards) {
  const slug = b.name.replace(/[\s/\\:]+/g, '_')
  const png = join(outDir, `${slug}.png`)
  op(['export', file, '--node', b.id, '-o', png])
  const texts = evalJs(
    file,
    `(() => {
      const ab = figma.getNodeById(${JSON.stringify(b.id)});
      const o = ab.absoluteBoundingBox;
      const shown = n => { for (let p = n; p && p !== ab; p = p.parent) if (p.visible === false) return false; return true };
      // 名为 Dialog/*、Drawer/*、Popover/* 的图层是遮挡层：被它们盖住的页面文字不检查
      const covers = ab.findAll(n => ["Dialog/", "Drawer/", "Popover/"].some(p => n.name.startsWith(p)) && shown(n));
      const inside = (n, c) => { for (let p = n; p; p = p.parent) if (p === c) return true; return false };
      const hidden = t => covers.some(c => { if (inside(t, c)) return false; const a = t.absoluteBoundingBox, b = c.absoluteBoundingBox;
        return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y });
      return ab.findAll(n => n.type === "TEXT" && n.characters.trim().length > 0 && shown(n) && !hidden(n)).map(t => {
        const r = t.absoluteBoundingBox;
        return { name: t.name, text: t.characters.slice(0, 30), chars: t.characters.split("").filter(c => c.trim()).length, lines: t.characters.split(String.fromCharCode(10)).length, size: typeof t.fontSize === "number" ? t.fontSize : 14, x: r.x - o.x, y: r.y - o.y, w: r.width, h: r.height };
      });
    })()`,
  )
  const boxes = join(outDir, `${slug}.texts.json`)
  writeFileSync(boxes, JSON.stringify(texts))
  const r = JSON.parse(execFileSync('python3', ['-I', join(here, 'check-text.py'), png, boxes], { encoding: 'utf8' }))
  console.log(`${b.page} / ${b.name}：${r.size.join('×')}，文字 ${r.checked} 处已检查、${r.clipped} 处在可视范围外，缺失 ${r.missing.length}`)
  for (const m of r.missing) console.log('    缺失：', JSON.stringify(m))
  if (r.missing.length) failed = true
}
process.exit(failed ? 1 : 0)
