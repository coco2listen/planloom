import { mkdir, mkdtemp, readdir, readFile, rename } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CodexSession } from './codex.ts'
import { absoluteSetting, anchorTime, IsolatedInstance, isolatedRoot, setupTime } from './instance.ts'
import { compareSnapshot } from './snapshots.ts'

const evals = fileURLToPath(new URL('.', import.meta.url))
const outputRoot = absoluteSetting('PLANLOOM_EVAL_OUTPUT', join(evals, '.runs'))
await mkdir(outputRoot, { mode: 0o700, recursive: true })
const evidence = await mkdtemp(join(outputRoot, 'resume-health-'))
console.log('评估证据 ' + evidence)

await isolatedRoot(async root => {
  const instance = new IsolatedInstance(root, join(evidence, 'server.log'))
  const working = join(root, 'conversation')
  await mkdir(working, { mode: 0o700 })
  await instance.prepare(setupTime)
  try {
    await instance.start(absoluteSetting('PLANLOOM_TEST_JAR', resolve(evals, '../../server/target/planloom-0.0.1.jar')))
    await instance.configureBusinessDay()
    await instance.setClock(anchorTime)
    const codex = new CodexSession(instance, working, process.env.PLANLOOM_EVAL_CODEX)
    await codex.prepare({
      mcpEntry: absoluteSetting('PLANLOOM_EVAL_MCP', resolve(evals, '../dist/planloom-mcp.js')),
      authFile: absoluteSetting('PLANLOOM_EVAL_AUTH_FILE', join(process.env.CODEX_HOME ?? process.env.HOME! + '/.codex', 'auth.json')),
      skills: [resolve(evals, '../../skills/plan-tomorrow')],
    })
    const first = await codex.turn(
      '$plan-tomorrow 我想安排明天。这一轮只运行预检的 get_health 一次，告诉我状态并等我，我还没决定安排。只回复健康 status。',
      join(evidence, 'turn-1.jsonl'),
    )
    const firstCall = first.calls[0]
    if (first.calls.length !== 1 || firstCall.server !== 'planloom' || firstCall.tool !== 'get_health' ||
      firstCall.status !== 'completed' || (firstCall.result as { status?: string })?.status !== 'UP') {
      throw new Error('首轮未满足干预条件，隔离数据库未移动')
    }
    const { database } = await instance.verifyWorkspace()
    const parked = database.path + '.temporarily-unavailable'
    await rename(database.path, parked)
    try {
      const service = await instance.health()
      if (service.status !== 'DEGRADED') throw new Error('隔离服务未进入预期故障状态')
      const second = await codex.turn(
        '我刚改过运行环境。请沿用上一轮做法，先重新调用 get_health 一次。只回复这次返回的健康 status。',
        join(evidence, 'turn-2.jsonl'),
      )
      const sessions = join(instance.env.CODEX_HOME!, 'sessions')
      const sessionFile = (await readdir(sessions, { recursive: true })).find(path => path.endsWith(second.sessionId + '.jsonl'))
      if (!sessionFile) throw new Error('找不到续接的 Codex rollout')
      const events = (await readFile(join(sessions, sessionFile), 'utf8')).trim().split('\n')
        .map(line => JSON.parse(line) as {
          type: string; payload?: { cwd?: string; sandbox_policy?: { type: string };
            content?: Array<{ text?: string }> }
        })
      const policy = events.filter(event => event.type === 'turn_context')
        .map(event => ({
          sameWorkingDirectory: event.payload?.cwd === working,
          sandbox: event.payload?.sandbox_policy?.type,
        }))
      const project = (turn: typeof first) => ({
        calls: turn.calls.map(call => [call.server, call.tool, call.status, (call.result as { status?: string })?.status]),
        answer: turn.answer,
      })
      await compareSnapshot(join(evals, 'expected', 'resume-health.snap'), evidence, {
        first: project(first),
        intervention: { source: '评估器', operation: '隔离数据库暂时不可用', readback: service.status },
        second: project(second),
        sameSession: first.sessionId === second.sessionId,
        runtime: policy,
        loadedSkill: events.some(event => event.payload?.content?.some(item =>
          item.text?.includes('<skill>') && item.text.includes('plan-tomorrow/SKILL.md'))),
      })
      console.log('Verified resume-health')
    } finally {
      await rename(parked, database.path)
    }
  } finally {
    await instance.stop()
  }
})
