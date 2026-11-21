import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CodexSession } from './codex.ts'
import { absoluteSetting, anchorTime, IsolatedInstance, isolatedRoot, setupTime } from './instance.ts'

const evals = fileURLToPath(new URL('.', import.meta.url))
const scenarioName = process.argv[2] ?? 'MCP-directed-get_health'
if (scenarioName !== 'MCP-directed-get_health') throw new Error('未知评估场景 ' + scenarioName)
const outputRoot = absoluteSetting('PLANLOOM_EVAL_OUTPUT', join(evals, '.runs'))
await mkdir(outputRoot, { mode: 0o700, recursive: true })
const evidence = await mkdtemp(join(outputRoot, scenarioName + '-'))
console.log('评估证据 ' + evidence)

await isolatedRoot(async root => {
  const service = new IsolatedInstance(root, join(evidence, 'server.log'))
  const working = join(root, 'conversation')
  await mkdir(working, { mode: 0o700 })
  await service.prepare(setupTime)
  try {
    await service.start(absoluteSetting('PLANLOOM_TEST_JAR', resolve(evals, '../../server/target/planloom-0.0.1.jar')))
    await service.initialize()
    await service.setClock(anchorTime)
    const codex = new CodexSession(service, working, process.env.PLANLOOM_EVAL_CODEX)
    await codex.prepare({
      authFile: absoluteSetting('PLANLOOM_EVAL_AUTH_FILE', join(process.env.CODEX_HOME ?? process.env.HOME! + '/.codex', 'auth.json')),
      mcpEntry: absoluteSetting('PLANLOOM_EVAL_MCP', resolve(evals, '../dist/planloom-mcp.js')),
    })
    const trace = await codex.turn(
      '只调用一次 planloom MCP 的 get_health。调用后只回复工具返回的 status、一个空格、initialized 小写布尔值。不要使用其他工具。',
      join(evidence, 'turn-1.jsonl'),
    )
    const { pid, ...health } = await service.health()
    const calls = trace.calls.map(call => {
      if (call.tool !== 'get_health' || typeof call.result !== 'object' || call.result === null) return call
      const { pid: toolPid, ...result } = call.result as Record<string, unknown>
      return { ...call, error: call.error ?? undefined, result: { ...result, sameProcess: toolPid === pid } }
    })
    const projection = JSON.stringify({ service: health, calls, answer: trace.answer }, null, 2) + '\n'
    const normalized = (data: string) => JSON.stringify(JSON.parse(data), (_, value: unknown) =>
      value && typeof value === 'object' && !Array.isArray(value)
        ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))) : value)
    await writeFile(join(evidence, 'projection.json'), projection, { mode: 0o600 })
    if (normalized(projection) !== normalized(await readFile(join(evals, 'expected', scenarioName + '.snap'), 'utf8'))) {
      throw new Error('投影与已审阅快照不同 ' + join(evidence, 'projection.json'))
    }
    console.log('Verified ' + scenarioName)
  } finally {
    await service.stop()
  }
})
