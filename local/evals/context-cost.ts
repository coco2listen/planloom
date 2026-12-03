import { evidenceDirectory } from './evidence.ts'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CodexSession } from './codex.ts'
import { evaluationJar, absoluteSetting, IsolatedInstance, isolatedRoot } from './instance.ts'
import { compareSnapshot } from './snapshots.ts'
import { buildWorld, copyWorld } from './world.ts'

const evals = fileURLToPath(new URL('.', import.meta.url))
const jar = evaluationJar()
const name = process.argv[2] ?? 'get_task_detail'
if (name !== 'get_task_detail') throw new Error('未知上下文评估 ' + name)
const cache = absoluteSetting('PLANLOOM_EVAL_CACHE', resolve(evals, '.cache'))
const evidence = await evidenceDirectory(evals, 'context-cost-' + name)

await isolatedRoot(async root => {
  const service = new IsolatedInstance(root, join(evidence, 'server.log'))
  const working = join(root, 'conversation')
  await mkdir(working, { mode: 0o700 })
  const { template } = await buildWorld({
    cache, jar, log: join(evidence, 'seed.log'),
    definition: resolve(evals, 'seeds/full-world.yaml'),
    reference: resolve(evals, 'expected/full-world.snap'),
  })
  const seed = await copyWorld(service, template)
  try {
    await service.start(jar)
    const id = [...seed.ids.entries()].find(([, label]) => label === 'task.shared')?.[0]
    if (!id) throw new Error('共享任务缺少稳定标识')
    const args = { taskId: id }
    const codex = new CodexSession(service, working, process.env.PLANLOOM_EVAL_CODEX)
    await codex.prepare({
      mcpEntry: absoluteSetting('PLANLOOM_EVAL_MCP', resolve(evals, '../dist/planloom-mcp.js')),
      authFile: absoluteSetting('PLANLOOM_EVAL_AUTH_FILE', join(process.env.CODEX_HOME ?? process.env.HOME! + '/.codex', 'auth.json')),
    })
    const path = join(evidence, 'turn-1.jsonl')
    const turn = await codex.turn('只调用一次 Planloom 的 ' + name + '，参数 ' + JSON.stringify(args) +
      '。完成后只报告实际返回的历史行数，不要调用其他工具。', path)
    const calls = turn.calls.map(call => {
      const result = call.result as {
        code?: string; recentExecutionDays?: unknown[]; executionDayCount?: number;
      }
      return {
        name: call.tool, status: call.status, code: result.code,
        rows: result.recentExecutionDays?.length,
        availableDates: result.executionDayCount,
      }
    })
    const events = (await readFile(path, 'utf8')).trim().split('\n').map(line => JSON.parse(line))
    const result = events.find(event => event.type === 'item.completed' && event.item?.type === 'mcp_tool_call')?.item?.result
    const usage = events.find(event => event.type === 'turn.completed')?.usage
    const measurement = {
      tool: name, toolResultJsonBytes: Buffer.byteLength(JSON.stringify(result)),
      textBytes: result?.content?.reduce((total: number, item: { text?: string }) =>
        total + Buffer.byteLength(item.text ?? ''), 0),
      turnUsage: usage,
    }
    await writeFile(join(evidence, 'measurement.json'), JSON.stringify(measurement, null, 2) + '\n', { mode: 0o600 })
    await compareSnapshot(join(evals, 'expected', 'context-cost-' + name + '.snap'), evidence, calls)
    console.log(JSON.stringify(measurement))
  } finally {
    await service.stop()
  }
})
