import { mkdir, mkdtemp, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CodexSession } from './codex.ts'
import { absoluteSetting, IsolatedInstance, isolatedRoot } from './instance.ts'
import { compareSnapshot } from './snapshots.ts'
import { buildWorld, copyWorld } from './world.ts'

const evals = fileURLToPath(new URL('.', import.meta.url))
export type Trace = Awaited<ReturnType<CodexSession['turn']>>
export type Call = Trace['calls'][number]
type Prompt = { id: number; scenario?: string; prompt: string; turns?: string[]; expected_skills: string[] }
type Context = {
  service: IsolatedInstance; id: (name: string) => string; evidence: string; prompt: Prompt;
  turn: (suffix?: string) => Promise<Trace>;
}
export type SkillScenario = {
  name: string; id: number; alternatives?: string[]; world?: 'blank-world' | 'full-world'; instant?: string;
  run: (context: Context) => Promise<unknown>;
}

export function skillCommands(trace: Trace) {
  const files = [...new Set(trace.commands.flatMap(({ command, exitCode }) =>
    exitCode === 0 ? [...(command ?? '').matchAll(/(?:^|\/|\s)skills\/(goal-planning|plan-tomorrow)(\/references\/review-scheduler)?\/SKILL\.md/g)]
      .map(([, skill, internal]) => internal ? 'review-scheduler' : skill) : []))].sort()
  return {
    files,
    otherCommands: trace.commands.filter(({ command }) =>
      !/(?:^|\/|\s)skills\/(?:(?:goal-planning|plan-tomorrow)(?:\/references\/review-scheduler)?\/SKILL\.md|goal-planning\/references\/planloom\.md)(?![\w./-])/.test(command ?? '')),
  }
}

export function writeCalls(trace: Trace) {
  return trace.calls.filter(call => call.server !== 'planloom' || !/^(get|list)_/.test(call.tool ?? ''))
}

export async function runSkillScenarios(name: string, scenarios: SkillScenario[]) {
  const selected = process.argv.length > 2 ? process.argv.slice(2).map(key => {
    const scenario = scenarios.find(candidate => candidate.name === key)
    if (!scenario) throw new Error('未知的 Skill 场景 ' + key)
    return scenario
  }) : scenarios
  const output = absoluteSetting('PLANLOOM_EVAL_OUTPUT', join(evals, '.runs'))
  const jar = absoluteSetting('PLANLOOM_TEST_JAR', resolve(evals, '../../server/target/planloom-0.0.1.jar'))
  const authFile = absoluteSetting('PLANLOOM_EVAL_AUTH_FILE', join(process.env.CODEX_HOME ?? process.env.HOME! + '/.codex', 'auth.json'))
  const mcpEntry = absoluteSetting('PLANLOOM_EVAL_MCP', resolve(evals, '../dist/planloom-mcp.js'))
  const cache = absoluteSetting('PLANLOOM_EVAL_CACHE', join(evals, '.cache'))
  const skills = ['goal-planning', 'plan-tomorrow'].map(skill => resolve(evals, '../../skills', skill))
  const { evals: prompts } = JSON.parse(await readFile(join(resolve(evals, '../../skills', name), 'evals/evals.json'), 'utf8')) as { evals: Prompt[] }
  await mkdir(output, { mode: 0o700, recursive: true })
  const run = await mkdtemp(join(output, name + '-'))
  console.log('评估证据 ' + run)
  const templates = new Map(await Promise.all([...new Set(selected.map(scenario => scenario.world ?? 'full-world'))].map(async world => {
    const built = await buildWorld({
      definition: join(evals, 'seeds', world + '.yaml'), jar, cache,
      reference: join(evals, 'expected', world + '.snap'), log: join(run, world + '.log'),
    })
    return [world, built.template] as const
  })))

  async function execute(scenario: SkillScenario) {
    const evidence = join(run, scenario.name)
    await mkdir(evidence, { mode: 0o700 })
    await isolatedRoot(async root => {
      const service = new IsolatedInstance(root, join(evidence, 'server.log'))
      const directory = join(root, 'conversation')
      await mkdir(directory, { mode: 0o700 })
      const state = await copyWorld(service, templates.get(scenario.world ?? 'full-world')!, scenario.instant)
      const ids = new Map([...state.ids].map(([id, label]) => [label, id]))
      const id = (label: string) => {
        const value = ids.get(label)
        if (!value) throw new Error('评估种子缺少对象 ' + label)
        return value
      }
      const prompt = prompts.find(candidate => candidate.id === scenario.id)
      if (!prompt || (prompt.scenario && prompt.scenario !== scenario.name)) throw new Error('用例与提示词不一致 ' + scenario.name)
      try {
        await service.start(jar)
        const codex = new CodexSession(service, directory, process.env.PLANLOOM_EVAL_CODEX)
        await codex.prepare({ authFile, mcpEntry, skills })
        let index = 0
        const projection = await scenario.run({
          service, id, evidence, prompt,
          turn: async (suffix = '') => {
            const base = [prompt.prompt, ...(prompt.turns ?? [])][index]
            if (!base) throw new Error('超出预定用户轮次 ' + scenario.name)
            return codex.turn(base + suffix, join(evidence, 'turn-' + ++index + '.jsonl'))
          },
        })
        const snapshots = [scenario.name, ...(scenario.alternatives ?? [])]
          .map(name => join(evals, 'expected', name + '.snap'))
        await compareSnapshot(snapshots, evidence, projection)
        console.log('Verified ' + scenario.name)
      } finally {
        await service.stop()
      }
    })
  }

  const pending = [...selected]
  const failures: string[] = []
  await Promise.all(Array.from({ length: Math.min(4, pending.length) }, async () => {
    for (let scenario = pending.shift(); scenario; scenario = pending.shift()) {
      try {
        await execute(scenario)
      } catch (error) {
        console.error(scenario.name, error)
        failures.push(scenario.name)
      }
    }
  }))
  if (failures.length) throw new Error('未通过 ' + failures.join('、'))
}
