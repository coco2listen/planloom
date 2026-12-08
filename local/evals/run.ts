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
  expected_goal?: { name: string; phases: [string, string]; first_phase_task: string }
  expected_schedule_days?: 1 | 2
  fixture?: 'goal-precedence' | 'scheduling-lock'
  expected_precedence?: { predecessor: string; successor: string }
}

type Event = {
  type: string
  item?: { type: string; server?: string; tool?: string; status?: string; error?: unknown; arguments?: unknown }
}

async function request<T>(url: string, path: string, body?: object): Promise<T> {
  const response = await fetch(url + path, {
    headers: { 'X-Planloom-Request': '1', 'Content-Type': 'application/json' },
    ...(body && { method: 'POST', body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(5000),
  })
  assert(response.ok, path + ' 返回 HTTP ' + response.status)
  const result = await response.json()
  assert.equal(result.code, 'SUCCESS')
  return result.data
}

type GoalHeader = { goalId: string; name: string; predecessorGoalIds: string[]; successorGoalIds: string[] }

async function seedPrecedence(url: string, fixture: NonNullable<Scenario['fixture']>) {
  const upstream = await request<{ goal: { goal: GoalHeader } }>(url, '/api/goals', {
    name: '合成数据准备',
    phases: [{ clientRef: 'source', name: '整理数据' }],
    tasks: [{ clientRef: 'check', name: '核对测试数据', phaseRef: 'source' }],
  })
  const scheduling = fixture === 'scheduling-lock'
  await request(url, '/api/goals', {
    name: '合成报告制作',
    ...(scheduling && { predecessorGoalIds: [upstream.goal.goal.goalId] }),
    phases: [{ clientRef: 'draft', name: '草拟报告' }],
    tasks: [{ clientRef: 'write', name: '撰写测试报告', phaseRef: 'draft' }],
  })
}

async function verifyPrecedence(url: string, expected: NonNullable<Scenario['expected_precedence']>) {
  const { items } = await request<{ items: GoalHeader[] }>(url, '/api/goals')
  const predecessor = items.find(goal => goal.name === expected.predecessor)
  const successor = items.find(goal => goal.name === expected.successor)
  assert(predecessor && successor, '未找到预期的前置与后续目标')
  assert.deepEqual(successor.predecessorGoalIds, [predecessor.goalId])
  assert(predecessor.successorGoalIds.includes(successor.goalId), '缺少反向读回的后续关系')
}

async function verifySavedGoal(url: string, expected: NonNullable<Scenario['expected_goal']>) {
  const { items: goals } = await request<{ items: { goalId: string; name: string }[] }>(url, '/api/goals')
  assert.deepEqual(goals.map(goal => goal.name), [expected.name])
  const { phases } = await request<{ phases: { phaseId: string; name: string; predecessorPhaseIds: string[] }[] }>(
    url, '/api/goals/' + goals[0].goalId,
  )
  assert.deepEqual(phases.map(phase => phase.name), expected.phases)
  assert.deepEqual(phases[1].predecessorPhaseIds, [phases[0].phaseId])
  const { items: tasks } = await request<{ items: { taskId: string; name: string }[] }>(url, '/api/tasks')
  assert.deepEqual(tasks.map(task => task.name), [expected.first_phase_task])
  const { task } = await request<{ task: { phaseId: string } }>(url, '/api/tasks/' + tasks[0].taskId)
  assert.equal(task.phaseId, phases[0].phaseId)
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
    if (scenario.fixture) await seedPrecedence(url, scenario.fixture)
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
    try {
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
        await stderr.close()
      }
    } finally {
      await stdout.close()
    }

    const events: Event[] = (await readFile(trace, 'utf8')).trim().split('\n').map(line => JSON.parse(line))
    assert(events.some(event => event.type === 'turn.completed'), 'Codex 轮次未完成')
    const calls = events.filter(event => event.type === 'item.completed' && event.item?.type === 'mcp_tool_call')
      .flatMap(({ item }) => item?.server === 'planloom' && item.tool ? [item] : [])
    const successful = calls.filter(call => call.status === 'completed' && !call.error)
    const tools = successful.map(call => call.tool)
    for (const name of scenario.required_reads) assert(tools.includes(name), '缺少成功读取 ' + name)
    assert.deepEqual(calls.map(call => call.tool).filter(tool => tool && !/^(get|list|preview)_/.test(tool)),
      scenario.expected_writes)
    for (const name of scenario.expected_writes) assert(tools.includes(name), '写入失败 ' + name)

    if (scenario.expected_precedence) await verifyPrecedence(url, scenario.expected_precedence)
    if (scenario.expected_goal) await verifySavedGoal(url, scenario.expected_goal)
    if (scenario.expected_schedule_days) {
      const { nextBusinessDay } = await request<{ nextBusinessDay: { businessDate: string } }>(
        url, '/api/settings/business-day',
      )
      const tomorrow = nextBusinessDay.businessDate
      const ranges = successful.filter(call => call.tool === 'get_effective_schedule')
        .map(call => call.arguments as { from: string; to: string })
      for (let offset = 0; offset < scenario.expected_schedule_days; offset++) {
        const date = new Date(Date.parse(tomorrow) + offset * 86_400_000).toISOString().slice(0, 10)
        assert(ranges.some(({ from, to }) => from <= date && date <= to), '未读取作息 ' + date)
      }
    }
    console.log('评估检查通过。回答验收：' + scenario.expected_output)
  })
}
