import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const keys = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])]
const changedKeys = (a, b, val = (x) => x) => keys(a, b).filter((k) => !Object.hasOwn(a, k) || !Object.hasOwn(b, k) || val(a[k]) !== val(b[k]))

export function jsxDiff(base, next) {
  const inputs = changedKeys(base.inputs, next.inputs)
  const sections = changedKeys(base.sections, next.sections)
  const boards = changedKeys(base.boards, next.boards, (b) => JSON.stringify(b))
  const all = inputs.length > 0 || sections.length > 0
  return {
    inputs,
    sections,
    boards,
    check: all ? null : boards.filter((n) => Object.hasOwn(next.boards, n)),
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [a, b] = process.argv.slice(2)
  if (!a || !b) {
    console.error('用法：node jsx-diff.mjs <基线.json> <新.json>')
    process.exit(2)
  }
  const [base, next] = [a, b].map((f) => JSON.parse(readFileSync(f, 'utf8')))
  const d = jsxDiff(base, next)
  const tag = (src, k) => (!Object.hasOwn(src.base, k) ? '新增' : !Object.hasOwn(src.next, k) ? '删除' : '变化')
  const show = (title, k, base_, next_) => d[k].length && console.log(`${title}：\n${d[k].map((n) => `  ${tag({ base: base_, next: next_ }, n)} ${n}`).join('\n')}`)
  console.log(`基线 ${Object.keys(base.sections).length} 个分区、${Object.keys(base.boards).length} 张画板；新快照 ${Object.keys(next.sections).length} 个分区、${Object.keys(next.boards).length} 张画板`)
  show('输入', 'inputs', base.inputs, next.inputs)
  show('Components 分区', 'sections', base.sections, next.sections)
  show('画板', 'boards', base.boards, next.boards)
  const same = !d.inputs.length && !d.sections.length && !d.boards.length
  console.log(same ? '比较范围内的快照一致（inputs、sections、boards）' : d.check ? `需要检查 ${d.check.length} 张画板` : '需要检查全部画板（Components 分区或令牌、图标输入有变化）')
  process.exit(same ? 0 : 1)
}
