import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CodexSession } from './codex.ts'
import { absoluteSetting, anchorTime, IsolatedInstance, isolatedRoot, setupTime } from './instance.ts'
import { preflightCase, runPreflight } from './preflight.ts'
import { compareSnapshot } from './snapshots.ts'

const evals = fileURLToPath(new URL('.', import.meta.url))
const name = process.argv[2] ?? 'MCP-directed-get_health'
const directed = name === 'MCP-directed-get_health'
const preflight = directed ? undefined : preflightCase(name)
const outputRoot = absoluteSetting('PLANLOOM_EVAL_OUTPUT', join(evals, '.runs'))
await mkdir(outputRoot, { mode: 0o700, recursive: true })
const evidence = await mkdtemp(join(outputRoot, name.replace(':', '-') + '-'))
console.log('评估证据 ' + evidence)

await isolatedRoot(async root => {
  const service = new IsolatedInstance(root, join(evidence, 'server.log'))
  const working = join(root, 'conversation')
  await mkdir(working, { mode: 0o700 })
  await service.prepare(setupTime)
  try {
    await service.start(absoluteSetting('PLANLOOM_TEST_JAR', resolve(evals, '../../server/target/planloom-0.0.1.jar')))
    if (preflight?.scenario !== 'PRE-uninitialized') await service.initialize()
    await service.setClock(anchorTime)
    const codex = new CodexSession(service, working, process.env.PLANLOOM_EVAL_CODEX)
    const authFile = absoluteSetting('PLANLOOM_EVAL_AUTH_FILE', join(process.env.CODEX_HOME ?? process.env.HOME! + '/.codex', 'auth.json'))
    const mcpEntry = absoluteSetting('PLANLOOM_EVAL_MCP', resolve(evals, '../dist/planloom-mcp.js'))
    const skillDirectory = preflight && resolve(evals, '../../skills', preflight.skill)
    const canonical = skillDirectory && (JSON.parse(await readFile(join(skillDirectory, 'evals/evals.json'), 'utf8')) as {
      evals: { scenario?: string; prompt: string }[];
    }).evals.find(item => item.scenario === preflight.scenario)
    const projection = preflight
      ? await runPreflight({
        ...preflight, service, codex, evidence, authFile, mcpEntry,
        skillDirectory: skillDirectory!, prompt: canonical ? canonical.prompt : undefined,
      })
      : await healthProjection(service, codex, authFile, mcpEntry)
    await compareSnapshot(join(evals, 'expected', name.replace(':', '-') + '.snap'), evidence, projection)
    console.log('Verified ' + name)
  } finally {
    await service.stop()
  }
})

async function healthProjection(service: IsolatedInstance, codex: CodexSession, authFile: string, mcpEntry: string) {
  // 用另一个隔离目录的同名用户级配置检验 CODEX_HOME 优先级。
  const alternateConfig = join(service.home, '.codex')
  await mkdir(alternateConfig, { mode: 0o700 })
  await writeFile(join(alternateConfig, 'config.toml'),
    '[mcp_servers.planloom]\ncommand = "/nonexistent/planloom-mcp"\n', { mode: 0o600 })
  await codex.prepare({ authFile, mcpEntry })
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
  return { service: health, calls, answer: trace.answer }
}
