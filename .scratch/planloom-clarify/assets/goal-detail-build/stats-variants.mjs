// stats 状态变体（stats 设计 ticket 38）。
// 覆盖日视图、周视图（完整）、按活动类别、日期选择浮层、图表悬停、范围筛选浮层、加载中、服务不可用与空状态。
// 默认页面见 stats.mjs；示例数据与口径同 stats.mjs。
import { stats } from './stats.mjs'

const W = 1440
const H = 900
const Y = 1200
const GAP = 160

const board = (name, x, y, st = {}) => ({ name, width: W, x, y, jsx: () => stats({ width: W, height: H, name, st }) })

export const STATS_VARIANTS = [
  board('stats / 变体 / 日视图', 0, Y, { period: 'day' }),
  board('stats / 变体 / 周视图', W + GAP, Y, { period: 'week' }),
  board('stats / 变体 / 按活动类别', (W + GAP) * 2, Y, { dimension: 'category' }),
  board('stats / 变体 / 日期选择', 0, Y + H + GAP, { picker: true }),
  board('stats / 变体 / 图表悬停', W + GAP, Y + H + GAP, { hover: 15 }),
  board('stats / 变体 / 范围筛选', (W + GAP) * 2, Y + H + GAP, { filterOpen: true }),
  board('stats / 变体 / 加载中', 0, Y + (H + GAP) * 2, { loading: true }),
  board('stats / 变体 / 服务不可用', W + GAP, Y + (H + GAP) * 2, { offline: true }),
  board('stats / 变体 / 空状态', (W + GAP) * 2, Y + (H + GAP) * 2, { empty: true }),
]
