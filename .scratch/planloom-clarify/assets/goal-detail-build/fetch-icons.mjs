// 一次性缓存构建要用的 Lucide 图标（Iconify 数据），构建本身不联网。新增图标时把名字加进列表后重新运行。
// 已缓存的图标不重新获取：上游图标改版不会改变已确认画板的像素。
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
const NAMES = [
  'arrow-left-right', 'arrow-right', 'ban', 'calendar', 'calendar-clock', 'calendar-days', 'chart-spline', 'check', 'chevron-down', 'chevron-left', 'chevron-right', 'chevron-up',
  'circle-alert', 'circle-check', 'circle-x', 'clock', 'cloud-off', 'ellipsis', 'file-text', 'flag-triangle-right', 'folder',
  'git-fork', 'history', 'info', 'link', 'list', 'loader-circle', 'lock', 'minus', 'moon-star', 'pause', 'pencil', 'play', 'plus',
  'refresh-cw', 'rotate-ccw', 'search', 'sliders-horizontal', 'square', 'trash-2', 'triangle-alert', 'undo-2', 'wifi-off', 'x',
]
const file = new URL('./icons.lucide.json', import.meta.url)
const out = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).icons : {}
const missing = NAMES.filter((n) => !out[n])
if (missing.length) {
  const res = await fetch(`https://api.iconify.design/lucide.json?icons=${missing.join(',')}`, { signal: AbortSignal.timeout(30000) })
  const j = await res.json()
  for (const n of missing) {
    const target = j.icons[n] ? n : j.aliases?.[n]?.parent
    if (!target || !j.icons[target]) throw new Error(`缺少图标 ${n}`)
    out[n] = j.icons[target].body
  }
}
const icons = Object.fromEntries(NAMES.map((n) => [n, out[n]]))
writeFileSync(file, JSON.stringify({ source: 'https://api.iconify.design/lucide.json', width: 24, height: 24, icons }, null, 1))
console.log(`已缓存 ${NAMES.length} 个图标，本次新增 ${missing.join('、') || '无'}`)
