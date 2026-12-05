import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { chmod, copyFile, cp, mkdir, mkdtemp, open, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { testJar, withIsolatedService } from '../test/isolated-service.ts'

type Scenario = {
  id: number
  prompt: string
  expected_output: string
  required_reads: string[]
  expected_writes: string[]
}

type Event = {
  type: string
  item?: { type: string; server?: string; tool?: string; status?: string; error?: unknown }
}

const [skill, id, ...extra] = process.argv.slice(2)
if (!['goal-planning', 'plan-tomorrow', 'routine-setup'].includes(skill) || extra.length) {
  throw new Error('用法：node local/evals/run.ts <goal-planning|plan-tomorrow|routine-setup> [用例编号]')
}

const root = fileURLToPath(new URL('../../', import.meta.url))
const skillDirectory = join(root, 'skills', skill)
const { evals } = JSON.parse(await readFile(join(skillDirectory, 'evals/evals.json'), 'utf8')) as { evals: Scenario[] }
const selected = evals.filter(scenario => id === undefined || String(scenario.id) === id)
if (!selected.length) throw new Error('未找到用例 ' + id)

const jar = await testJar()
const evidence = join(root, 'local/evals/.runs')
await mkdir(evidence, { recursive: true, mode: 0o700 })
for (const scenario of selected) {
  const output = await mkdtemp(join(evidence, skill + '-' + scenario.id + '-'))
  console.log('评估轨迹 ' + output)
  await withIsolatedService(jar, join(output, 'server.log'), async ({ url, directory }) => {
    const codexHome = join(directory, 'codex')
    const project = join(directory, 'project')
    await mkdir(codexHome, { mode: 0o700 })
    await mkdir(project, { mode: 0o700 })
    await cp(skillDirectory, join(project, '.agents/skills', skill), {
      recursive: true, filter: source => basename(source) !== 'evals',
    })
    const auth = process.env.PLANLOOM_EVAL_AUTH_FILE ?? join(process.env.CODEX_HOME ?? join(homedir(), '.codex'), 'auth.json')
    const isolatedAuth = join(codexHome, 'auth.json')
    await copyFile(auth, isolatedAuth)
    await chmod(isolatedAuth, 0o600)
    await writeFile(join(codexHome, 'config.toml'), [
      'web_search = "disabled"',
      'approval_policy = "never"',
      '[features]',
      'apps = false',
      '[mcp_servers.planloom]',
      'command = ' + JSON.stringify(process.execPath),
      'args = ' + JSON.stringify([join(root, 'local/dist/planloom-mcp.js')]),
      ...(scenario.expected_writes.length ? ['default_tools_approval_mode = "approve"'] : []),
      '[mcp_servers.planloom.env]',
      'SERVER_PORT = ' + JSON.stringify(new URL(url).port),
      '',
    ].join('\n'), { mode: 0o600 })

    const trace = join(output, 'turn.jsonl')
    const stdout = await open(trace, 'wx', 0o600)
    const stderr = await open(join(output, 'codex.log'), 'wx', 0o600)
    try {
      const child = spawn(process.env.PLANLOOM_EVAL_CODEX ?? 'codex', [
        'exec', '--json', '--skip-git-repo-check', '--sandbox', 'read-only', scenario.prompt,
      ], {
        cwd: project, env: { PATH: process.env.PATH, HOME: directory, CODEX_HOME: codexHome },
        stdio: ['ignore', stdout.fd, stderr.fd],
      })
      const timer = setTimeout(() => child.kill('SIGKILL'), 180_000)
      try {
        const [code, signal] = await once(child, 'exit')
        assert.equal(code, 0, 'Codex 执行失败 ' + (code ?? signal) + '，日志在 ' + output)
      } finally {
        clearTimeout(timer)
      }
    } finally {
      await Promise.all([stdout.close(), stderr.close()])
    }

    const events: Event[] = (await readFile(trace, 'utf8')).trim().split('\n').map(line => JSON.parse(line))
    assert(events.some(event => event.type === 'turn.completed'), 'Codex 轮次未完成')
    const calls = events.filter(event => event.type === 'item.completed' && event.item?.type === 'mcp_tool_call')
      .flatMap(({ item }) => item?.server === 'planloom' && item.tool ? [item] : [])
    const successful = calls.filter(call => call.status === 'completed' && !call.error).map(call => call.tool)
    for (const read of scenario.required_reads) assert(successful.includes(read), '缺少成功读取 ' + read)
    assert.deepEqual(calls.map(call => call.tool).filter(tool => tool && !/^(get|list|preview)_/.test(tool)),
      scenario.expected_writes)
    for (const write of scenario.expected_writes) assert(successful.includes(write), '写入失败 ' + write)
    console.log('工具轨迹通过。回答验收：' + scenario.expected_output)
  })
}
