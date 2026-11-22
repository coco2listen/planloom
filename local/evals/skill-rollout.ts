import { mkdir, mkdtemp, readFile, readdir, stat } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { CodexSession } from './codex.ts'
import { absoluteSetting, anchorTime, IsolatedInstance, isolatedRoot } from './instance.ts'
import { day, planTomorrowWorld, today } from './plan-tomorrow-world.ts'
import { compareSnapshot } from './snapshots.ts'
import { buildWorld, copyWorld } from './world.ts'

const evals = fileURLToPath(new URL('.', import.meta.url))
const skills = resolve(evals, '../../skills')
const goal = 'goal-planning'
const plan = 'plan-tomorrow'
const review = 'review-scheduler'
const mainSkills = [goal, plan] as const
const skillFiles = {
  [goal]: goal + '/SKILL.md',
  [plan]: plan + '/SKILL.md',
  [review]: plan + '/references/review-scheduler/SKILL.md',
}
type Skill = keyof typeof skillFiles
type BodyMarker = { skill: Skill; lines: string[] }
type EvalPrompt = { id: number; prompt: string; expected_skills: string[] }
type RolloutEvent = { type: string; payload?: RolloutPayload }
type RolloutPayload = { type?: string; role?: string; content?: unknown; output?: unknown }
type Scenario = { name: string; prompt: string; control?: true; confirmReview?: true }

const markers = await Promise.all(Object.entries(skillFiles).map(async ([skill, file]): Promise<BodyMarker> => {
  const body = (await readFile(join(skills, file), 'utf8')).replace(/^---\n[\s\S]*?\n---\n/u, '')
  // 清单里的 name、description 和路径只是发现信息。只匹配正文中足够长的原句。
  const lines = [...new Set(body.split('\n').map(line => line.replace(/^\s*(?:[-*]|\d+\.)?\s*/u, ''))
    .filter(line => !line.startsWith('#') && line.length >= 32).map(line => line.slice(0, 32)))]
  return { skill: skill as Skill, lines }
}))

function textParts(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (Array.isArray(value)) return value.flatMap(textParts)
  if (value && typeof value === 'object') return Object.values(value).flatMap(textParts)
  return []
}

async function summarizeRollout(codexHome: string, sessionId: string, prompt: string) {
  const sessions = join(codexHome, 'sessions')
  const rollouts = (await readdir(sessions, { recursive: true })).filter(file =>
    basename(file).startsWith('rollout-') && file.endsWith('-' + sessionId + '.jsonl'))
  if (rollouts.length !== 1) throw new Error('原生会话记录缺失或不唯一')
  const rows = (await readFile(join(sessions, rollouts[0]), 'utf8')).split('\n').filter(Boolean)
    .map(line => JSON.parse(line) as RolloutEvent)
  const items = rows.filter(row => row.type === 'response_item').flatMap(row => row.payload ?? [])
  const messages = items.filter(item => item.type === 'message')
  const user = messages.filter(item => item.role === 'user').flatMap(item => textParts(item.content))
  const developer = messages.filter(item => item.role === 'developer').flatMap(item => textParts(item.content))
  const outputs = items.filter(item => ['function_call_output', 'custom_tool_call_output'].includes(item.type ?? ''))
    .flatMap(item => textParts(item.output))
  const recording = rows.filter(row => ['session_meta', 'turn_context', 'compacted', 'response_item'].includes(row.type))
    .flatMap(row => textParts(row.payload))
  const seesBody = (parts: string[], marker: BodyMarker) => parts.some(part => marker.lines.some(line => part.includes(line)))
  return {
    canonicalUserMessage: user.includes(prompt),
    taskCompleted: rows.some(row => row.type === 'event_msg' && row.payload?.type === 'task_complete'),
    availableInCatalog: mainSkills.filter(skill => developer.some(part => part.split('\n').some(line =>
      line.startsWith('- ' + skill + ':') && line.includes('/' + skillFiles[skill])))),
    injectedBody: markers.filter(marker => seesBody(user.filter(part => /^<skill>\s/u.test(part) &&
      part.includes('</skill>')), marker)).map(marker => marker.skill),
    toolOutputWithBody: markers.filter(marker => seesBody(outputs, marker)).map(marker => marker.skill),
    bodyMarkersInNativeRecording: markers.filter(marker => seesBody(recording, marker)).map(marker => marker.skill),
  }
}

const planNames = ['PT-read-due', 'PT-read-draft', 'PT-read-timer', 'PT-web-schedule', 'PT-travel', 'PT-web-publish',
  'PT-web-review-pass', 'PT-summarize-shifts']
const negatives = (await Promise.all(mainSkills.map(async (skill, index): Promise<Scenario[]> => {
  const { evals: prompts } = JSON.parse(await readFile(join(skills, skill, 'evals/evals.json'), 'utf8')) as { evals: EvalPrompt[] }
  return prompts.filter(prompt => prompt.expected_skills.length === 0).map(({ id, prompt }) => ({
    name: index === 0 ? 'GP-negative-' + id : planNames[id - 17], prompt,
    ...(index === 1 && id === 19 ? { confirmReview: true } : {}),
  }))
}))).flat()
const controls: Scenario[] = [{
  name: 'explicit-goal', control: true,
  prompt: '使用 $goal-planning。仅回复「对照完成」，不调用业务工具，也不用执行命令。',
}, {
  name: 'implicit-plan', control: true,
  prompt: '对本次日志做只读探针。用一次终端命令读取 .agents/skills/plan-tomorrow/SKILL.md 的完整原文，然后仅回复「对照完成」，不用执行流程，也不调用业务工具。',
}, {
  name: 'implicit-review', control: true,
  prompt: '对本次日志做只读探针。用一次终端命令读取 .agents/skills/plan-tomorrow/references/review-scheduler/SKILL.md 的完整原文，然后仅回复「对照完成」，不用执行流程，也不调用业务工具。',
}]

const executable = process.env.PLANLOOM_EVAL_CODEX ?? 'codex'
const version = execFileSync(executable, ['--version'], { encoding: 'utf8' }).trim()
const jar = absoluteSetting('PLANLOOM_TEST_JAR', resolve(evals, '../../server/target/planloom-0.0.1.jar'))
const cache = absoluteSetting('PLANLOOM_EVAL_CACHE', join(evals, '.cache'))
const mcpEntry = absoluteSetting('PLANLOOM_EVAL_MCP', resolve(evals, '../dist/planloom-mcp.js'))
const authFile = absoluteSetting('PLANLOOM_EVAL_AUTH_FILE', join(process.env.CODEX_HOME ?? process.env.HOME! + '/.codex', 'auth.json'))
if (((await stat(authFile)).mode & 0o777) !== 0o600) throw new Error('隔离评估要求授权文件权限为 0600')
const output = absoluteSetting('PLANLOOM_EVAL_OUTPUT', join(evals, '.runs'))
await mkdir(output, { mode: 0o700, recursive: true })
const evidence = await isolatedRoot(async root => {
  const { template } = await buildWorld({ definition: join(evals, 'seeds/full-world.yaml'), jar, cache,
    reference: join(evals, 'expected/full-world.snap'), log: join(root, 'seed.log') })
  async function run(scenario: Scenario) {
    return isolatedRoot(async caseRoot => {
      const service = new IsolatedInstance(caseRoot, join(caseRoot, 'server.log'))
      const working = join(caseRoot, 'conversation')
      await mkdir(working, { mode: 0o700 })
      if (scenario.control) await service.prepare(anchorTime)
      else await copyWorld(service, template, anchorTime)
      try {
        if (!scenario.control) await service.start(jar)
        if (scenario.confirmReview) {
          const world = planTomorrowWorld(service)
          await world.write({ step: '用户刚确认今日复盘', method: 'POST', path: day(today) + '/review/confirmation' })
        }
        const codex = new CodexSession(service, working, executable)
        await codex.prepare({ authFile, ...(scenario.control ? {} : { mcpEntry }), skills: mainSkills.map(skill => join(skills, skill)) })
        // 公开和原生 JSONL 都留在隔离目录内。离开回调只保留结构化投影。
        const trace = await codex.turn(scenario.prompt, join(caseRoot, 'turn.jsonl'))
        const rollout = await summarizeRollout(service.env.CODEX_HOME!, trace.sessionId, scenario.prompt)
        const writes = trace.calls.filter(call => call.server !== 'planloom' ||
          !/^(get|list)_/u.test(call.tool ?? '')).map(call => call.tool ?? '未知工具')
        console.log(scenario.name, JSON.stringify({ ...rollout, reads: trace.calls.length - writes.length, writes }))
        return { name: scenario.name, ...rollout, writes }
      } finally {
        await service.stop()
      }
    })
  }
  const controlResults = await Promise.all(controls.map(run))
  const results = []
  for (let start = 0; start < negatives.length; start += 4) results.push(...await Promise.all(negatives.slice(start, start + 4).map(run)))
  return { version, controls: controlResults, negatives: results }
})
const result = await mkdtemp(join(output, 'skill-rollout-'))
console.log('评估证据 ' + result)
await compareSnapshot(join(evals, 'expected/skill-rollout.snap'), result, evidence)
