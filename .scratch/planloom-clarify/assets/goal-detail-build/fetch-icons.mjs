// 一次性缓存构建要用的 Lucide 图标（Iconify 数据），构建本身不联网。新增图标时把名字加进列表后重新运行。
import { writeFileSync } from 'node:fs'
const NAMES = [
  'arrow-right', 'ban', 'calendar', 'calendar-clock', 'chart-spline', 'check', 'chevron-down', 'chevron-right', 'chevron-up',
  'circle-alert', 'circle-check', 'circle-x', 'clock', 'cloud-off', 'ellipsis', 'file-text', 'flag-triangle-right', 'folder',
  'git-fork', 'history', 'info', 'link', 'list', 'loader-circle', 'lock', 'moon-star', 'pause', 'pencil', 'play', 'plus',
  'refresh-cw', 'rotate-ccw', 'sliders-horizontal', 'trash-2', 'triangle-alert', 'undo-2', 'wifi-off', 'x',
]
const res = await fetch(`https://api.iconify.design/lucide.json?icons=${NAMES.join(',')}`, { signal: AbortSignal.timeout(30000) })
const j = await res.json()
const out = {}
for (const n of NAMES) {
  const target = j.icons[n] ? n : j.aliases?.[n]?.parent
  if (!target || !j.icons[target]) throw new Error(`缺少图标 ${n}`)
  out[n] = j.icons[target].body
}
writeFileSync(new URL('./icons.lucide.json', import.meta.url), JSON.stringify({ source: 'https://api.iconify.design/lucide.json', width: 24, height: 24, icons: out }, null, 1))
console.log(`已缓存 ${Object.keys(out).length} 个图标`)
