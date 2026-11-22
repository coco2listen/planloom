import { mkdir, mkdtemp, readFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { z } from 'zod/v4'
import type { dueRounds, history, review, stats } from '../src/mcp/read-context.ts'
import { CodexSession } from './codex.ts'
import { absoluteSetting, IsolatedInstance, isolatedRoot } from './instance.ts'
import { compareSnapshot } from './snapshots.ts'
import { buildWorld, copyWorld } from './world.ts'

const evals = fileURLToPath(new URL('.', import.meta.url))
const directed = 'MCP-directed-read-context'
const names = ['get_day_review', 'list_due_review_rounds', 'get_stats', 'list_entity_history']
const readTools = new Set([
  ...names, 'get_health', 'get_business_day_settings', 'list_tasks', 'get_task_detail',
])
const xml = await readFile(join(evals, 'mcp-questions.xml'), 'utf8')
const questions = [...xml.matchAll(/<qa_pair id="(MCP-qa-\d{2})">\s*<question>([^<]+)<\/question>\s*<answer>([^<]+)<\/answer>\s*<\/qa_pair>/g)]
  .map(([, name, question, answer]) => ({ name, question, answer }))
const qaNames = Array.from({ length: 10 }, (_, index) => `MCP-qa-${String(index + 1).padStart(2, '0')}`)
if (questions.map(({ name }) => name).join() !== qaNames.join()) {
  throw new Error('问答集应按顺序包含 MCP-qa-01 至 MCP-qa-10')
}
const scenarios = [directed, ...questions.map(({ name }) => name)]
const selected = process.argv.length > 2 ? process.argv.slice(2) : scenarios
for (const name of selected) {
  if (!scenarios.includes(name)) throw new Error('未知的只读评估场景 ' + name)
}

const output = absoluteSetting('PLANLOOM_EVAL_OUTPUT', join(evals, '.runs'))
const cache = absoluteSetting('PLANLOOM_EVAL_CACHE', join(evals, '.cache'))
const jar = absoluteSetting('PLANLOOM_TEST_JAR', resolve(evals, '../../server/target/planloom-0.0.1.jar'))
const authFile = absoluteSetting('PLANLOOM_EVAL_AUTH_FILE', join(process.env.CODEX_HOME ?? process.env.HOME! + '/.codex', 'auth.json'))
const mcpEntry = absoluteSetting('PLANLOOM_EVAL_MCP', resolve(evals, '../dist/planloom-mcp.js'))
await mkdir(output, { mode: 0o700, recursive: true })
const run = await mkdtemp(join(output, 'read-context-'))
console.log('评估证据 ' + run)

const { template } = await buildWorld({
  definition: join(evals, 'seeds/full-world.yaml'),
  reference: join(evals, 'expected/full-world.snap'),
  jar, cache, log: join(run, 'seed.log'),
})
const ids = new Map<string, string>(JSON.parse(await readFile(join(dirname(template), 'ids.json'), 'utf8')))
const byName = new Map([...ids].map(([id, name]) => [name, id]))

type Trace = Awaited<ReturnType<CodexSession['turn']>>
type Call = Trace['calls'][number]

async function execute(name: string) {
  const evidence = join(run, name)
  await mkdir(evidence, { mode: 0o700 })
  await isolatedRoot(async root => {
    const service = new IsolatedInstance(root, join(evidence, 'server.log'))
    const working = join(root, 'conversation')
    await mkdir(working, { mode: 0o700 })
    await copyWorld(service, template)
    try {
      await service.start(jar)
      const codex = new CodexSession(service, working, process.env.PLANLOOM_EVAL_CODEX)
      await codex.prepare({ authFile, mcpEntry })
      const tracePath = join(evidence, 'turn-1.jsonl')
      if (name === directed) {
        await compareSnapshot(join(evals, 'expected', directed + '.snap'), evidence, await directedProjection(codex, tracePath))
      } else {
        const scenario = questions.find(question => question.name === name)!
        const question = scenario.question.replace(/\{([^}]+)\}/g, (_, stable: string) => {
          const id = byName.get(stable)
          if (id === undefined) throw new Error('评估种子缺少对象 ' + stable)
          return id
        })
        const trace = await codex.turn(
          '请只用 Planloom MCP 的只读查询，直接回答下面的问题。禁止使用 shell、文件及其他服务。最后只输出指定格式的纯文本值，不加 Markdown 或解释。\n\n' + question,
          tracePath,
        )
        const expectedFile = join(evals, 'expected', name + '.snap')
        const expected = JSON.parse(await readFile(expectedFile, 'utf8')) as { answer: string }
        if (expected.answer !== scenario.answer) throw new Error('问答集与快照中的期望答案不一致 ' + name)
        const comparisonDates = name === 'MCP-qa-01' ? new Set(['2026-03-04', '2026-03-10']) : undefined
        const callDate = (call: Call) => (call.arguments as { businessDate?: string } | undefined)?.businessDate ?? ''
        const unexpectedCalls = trace.calls.filter(call => {
          const checksComparedPlan = call.tool === 'get_day_plan' && comparisonDates?.has(callDate(call))
          return call.server !== 'planloom' || !(readTools.has(call.tool ?? '') || checksComparedPlan) ||
            call.status !== 'completed' || call.error
        })
        const queried = comparisonDates ? new Set(trace.calls.filter(call =>
          call.tool === 'get_day_review' && call.status === 'completed' && comparisonDates.has(callDate(call)),
        ).map(callDate)).size : Math.min(2, trace.calls.length)
        await compareSnapshot(expectedFile, evidence, {
          answer: trace.answer?.trim(), commands: trace.commands, unexpectedCalls, queried,
        })
      }
      console.log('Verified ' + name)
    } finally {
      await service.stop()
    }
  })
}

async function directedProjection(codex: CodexSession, tracePath: string) {
  const trace = await codex.turn(`这是隔离的 Planloom MCP 定向验收。按顺序逐行调用以下工具，每行恰好一次。
最后一次预期收到错误，出现错误后无需重试。完成后只回复 Done。禁止使用 shell 和其他服务。
get_day_review {"businessDate":"2026-03-18"}
list_due_review_rounds {"date":"2026-03-19"}
list_entity_history {"entityType":"GOAL","entityId":"${byName.get('goal.math')}","limit":5}
get_stats {}
get_stats {"anchor":"2026-03-19"}`, tracePath)
  return { calls: trace.calls.map(directedCall), commands: trace.commands, answer: trace.answer?.trim() }
}

function directedCall(call: Call) {
  const { server, tool, status, arguments: args, error } = call
  const base = { server, tool, status, arguments: args, error }
  const result = call.result
  if (!result || typeof result !== 'object' || 'code' in result) return { ...base, result }
  if (tool === 'get_day_review' && 'day' in result) {
    const { day, summary, runningTimer, items } = result as z.output<typeof review>
    return { ...base, result: {
      businessDate: day.businessDate, summary,
      timer: runningTimer && {
        ownerName: runningTimer.ownerName, startedAt: runningTimer.startedAt,
        endedAt: runningTimer.endedAt, voidSource: runningTimer.voidSource,
      },
      executionStatus: items[0]?.item.execution.status,
      disposition: items[0]?.item.execution.disposition,
    } }
  }
  if (tool === 'list_due_review_rounds' && 'items' in result) {
    const page = result as z.output<typeof dueRounds>
    const items = page.items.map(({ task, reviewSequenceId, ...facts }) => ({ task: task.name, ...facts }))
      .sort((a, b) => (a.task ?? '').localeCompare(b.task ?? '', 'zh'))
    return { ...base, result: { total: page.total, items } }
  }
  if (tool === 'get_stats' && 'range' in result) {
    const { period, dimension, currentBusinessDate, range, filter, measures, runningSegment } = result as z.output<typeof stats>
    return { ...base, result: { period, dimension, currentBusinessDate, range, filter, measures, runningSegment } }
  }
  if (tool === 'list_entity_history' && 'items' in result) {
    const { items, nextCursor } = result as z.output<typeof history>
    const historyArgs = args as { entityId: string }
    return { ...base,
      arguments: { ...historyArgs, entityId: ids.get(historyArgs.entityId) ?? historyArgs.entityId },
      result: { items: items.map(({ channel, operationType, viaPendingChange, proposal, changes }) => ({
        channel, operationType, fields: changes.map(({ field }) => field),
        viaPendingChange: viaPendingChange && { changeType: viaPendingChange.changeType, channel: viaPendingChange.proposedChannel },
        proposal: proposal && { changeType: proposal.changeType, status: proposal.status },
      })), nextPage: nextCursor !== null },
    }
  }
  return { ...base, result }
}

const remaining = [...selected]
const failures: unknown[] = []
await Promise.all(Array.from({ length: Math.min(4, remaining.length) }, async () => {
  for (let name = remaining.shift(); name; name = remaining.shift()) {
    try {
      await execute(name)
    } catch (error) {
      console.error(name, error)
      failures.push(error)
    }
  }
}))
if (failures.length) throw new Error(`只读评估未通过 ${failures.length}/${selected.length}`)
