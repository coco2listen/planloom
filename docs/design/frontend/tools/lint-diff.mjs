// 逐项比较两个 .fig 的 `openpencil lint` 结果：按规则、级别、消息与节点路径（不含节点 ID，两次构建之间不同）作多重集比较。
// 用法：node docs/design/frontend/tools/lint-diff.mjs <基线.fig> <新.fig>
// 输出两边各级别的数量与新增、消失的条目；逐项相同时以 0 退出，否则以 1 退出。
import { spawnSync } from 'node:child_process'
import { closeSync, mkdtempSync, openSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const [a, b] = process.argv.slice(2)
if (!a || !b) {
  console.error('用法：node lint-diff.mjs <基线.fig> <新.fig>')
  process.exit(2)
}
// 输出直接写入文件：经管道读取时，CLI 退出前只来得及写出前 64 KiB。lint 发现问题时以非零状态退出，输出照常可用
const tmp = mkdtempSync(join(tmpdir(), 'pl-lint-'))
const lint = (file, i) => {
  const out = join(tmp, `${i}.json`)
  const fd = openSync(out, 'w')
  spawnSync(join(here, 'openpencil.sh'), ['lint', file, '--json'], { stdio: ['ignore', fd, 'ignore'] })
  closeSync(fd)
  const text = readFileSync(out, 'utf8')
  return JSON.parse(text.slice(text.search(/^[[{]/m))).messages
}
const key = (m) => [m.ruleId, m.severity, m.message, (m.nodePath ?? []).join(' / ')].join(' | ')
const count = (ms) => ms.reduce((c, m) => c.set(key(m), (c.get(key(m)) ?? 0) + 1), new Map())
const bySeverity = (ms) => JSON.stringify(ms.reduce((o, m) => ({ ...o, [m.severity]: (o[m.severity] ?? 0) + 1 }), {}))

const [ma, mb] = [lint(a, 0), lint(b, 1)]
const [ca, cb] = [count(ma), count(mb)]
console.log(`基线 ${ma.length} 条 ${bySeverity(ma)}；新 ${mb.length} 条 ${bySeverity(mb)}`)
let diff = 0
for (const k of new Set([...ca.keys(), ...cb.keys()])) {
  const [x, y] = [ca.get(k) ?? 0, cb.get(k) ?? 0]
  if (x === y) continue
  diff++
  console.log(`  ${x} → ${y}  ${k}`)
}
console.log(diff ? `不同 ${diff} 项` : '逐项相同')
process.exit(diff ? 1 : 0)
