// 比较两份生成 JSX 快照（goal-detail-build/build.mjs --snapshot），找出需要重新检查的画板。
// 用法：node docs/design/frontend/tools/jsx-diff.mjs <基线.json> <新.json>
//   输出变化、新增与删除的画板及 Components 分区；inputs、sections 与 boards 的比较结果一致时以 0 退出，否则以 1 退出。
// 画板的 JSX 只按名称引用组件（如 Instance of="Button"），所以 Components 分区、令牌或图标输入有任何变化时，全部画板（含 Components 画板）都需要检查。
// 快照只覆盖生成的 JSX；改动 build.mjs 中渲染之后的处理步骤（插槽、固定尺寸、lint_fix 等）时，同样需要检查全部画板。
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
    // 需要检查的画板（新快照中的名称）；null 表示全部画板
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
