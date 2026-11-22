import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { CodexSession } from './codex.ts'
import { absoluteSetting, IsolatedInstance, isolatedRoot, setupTime } from './instance.ts'
import { compareSnapshot } from './snapshots.ts'

type Inventory = { data: Array<{ name: string; runtimeStatus: string | null; tools: Record<string, unknown> }>; nextCursor: string | null }
type Message = { id?: number; result?: Inventory; error?: unknown }

const evals = fileURLToPath(new URL('.', import.meta.url))
const outputRoot = absoluteSetting('PLANLOOM_EVAL_OUTPUT', join(evals, '.runs'))
await mkdir(outputRoot, { mode: 0o700, recursive: true })
const evidence = await mkdtemp(join(outputRoot, 'MCP-discovery-'))
console.log('评估证据 ' + evidence)
await isolatedRoot(async root => {
  const service = new IsolatedInstance(root, join(evidence, 'server.log'))
  const working = join(root, 'conversation')
  await mkdir(working, { mode: 0o700 })
  await service.prepare(setupTime)
  try {
    await service.start(absoluteSetting('PLANLOOM_TEST_JAR', resolve(evals, '../../server/target/planloom-0.0.1.jar')))
    await service.configureBusinessDay()
    await discover(service, working)
  } finally {
    await service.stop()
  }
})

async function discover(service: IsolatedInstance, working: string) {
  const executable = process.env.PLANLOOM_EVAL_CODEX ?? 'codex'
  const codex = new CodexSession(service, working, executable)
  await codex.prepare({ mcpEntry: absoluteSetting('PLANLOOM_EVAL_MCP', resolve(evals, '../dist/planloom-mcp.js')) })

  const child = spawn(executable, ['app-server', '--stdio'], { cwd: working, env: service.env, stdio: ['pipe', 'pipe', 'ignore'] })
  const messages: Message[] = []
  const lines = createInterface({ input: child.stdout })
  const timer = setTimeout(() => child.kill('SIGKILL'), 30_000)
  const exited = once(child, 'exit')
  const request = (message: object) => child.stdin.write(JSON.stringify(message) + '\n')
  let inventory: Inventory | undefined
  try {
    request({ id: 1, method: 'initialize', params: { clientInfo: { name: 'planloom-s4-eval', version: '1.0.0' } } })
    for await (const line of lines) {
      const message = JSON.parse(line) as Message
      messages.push(message)
      if (message.error && message.id !== undefined) throw new Error('Codex app-server ' + JSON.stringify(message.error))
      if (message.id === 1) {
        request({ method: 'initialized' })
        request({ id: 2, method: 'mcpServerStatus/list', params: { serverName: 'planloom', detail: 'toolsAndAuthOnly' } })
      }
      if (message.id === 2) {
        inventory = message.result
        break
      }
    }
  } finally {
    clearTimeout(timer)
    child.stdin.end()
    child.kill('SIGTERM')
    await exited
  }
  await writeFile(join(evidence, 'inventory.jsonl'), messages.map(message => JSON.stringify(message)).join('\n') + '\n', { mode: 0o600 })
  if (!inventory) throw new Error('Codex 未返回 MCP 工具清单')
  const project = {
    servers: inventory.data.map(server => ({
      name: server.name, status: server.runtimeStatus,
      tools: Object.keys(server.tools).sort(),
    })),
    nextCursor: inventory.nextCursor,
  }
  await compareSnapshot(join(evals, 'expected', 'MCP-discovery.snap'), evidence, project)
  console.log('Verified MCP-discovery')
}
