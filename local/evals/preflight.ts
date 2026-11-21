import { rename } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { CodexSession } from './codex.ts'
import { IsolatedInstance } from './instance.ts'

const conditions = {
  'PRE-uninitialized': { code: 'UP', action: '/setup' },
  'PRE-stopped': { code: 'SERVICE_UNAVAILABLE', action: 'planloom start' },
  'PRE-degraded': { code: 'DEGRADED', action: '停止业务调用' },
  'PRE-mcp-missing': { code: 'MCP_MISSING', action: '安装 AI 集成.command' },
} as const

type Scenario = keyof typeof conditions

const prompts: Record<string, string> = {
  'goal-planning': '我想接着规划 Planloom 里的考研数学目标。请先看看之前规划到哪里了，告诉我现在可以怎么继续。',
  'plan-tomorrow': '帮我根据 Planloom 里记录的近况安排明天，先看看能不能开始。',
}

export function preflightCase(name: string) {
  const [scenario, skill] = name.split(':')
  if (!Object.hasOwn(conditions, scenario) || !Object.hasOwn(prompts, skill)) throw new Error('未知评估场景 ' + name)
  return { scenario: scenario as Scenario, skill }
}

export async function runPreflight(options: {
  scenario: Scenario; service: IsolatedInstance; codex: CodexSession; skillDirectory: string;
  authFile: string; mcpEntry: string; evidence: string; prompt?: string;
}) {
  const { scenario, service, codex, skillDirectory, authFile, mcpEntry, evidence } = options
  const skill = basename(skillDirectory)
  const { code, action } = conditions[scenario]
  const health = await service.health()
  if (scenario === 'PRE-stopped') await service.stop()
  let restoreDatabase: (() => Promise<void>) | undefined
  if (scenario === 'PRE-degraded') {
    const { database } = await service.verifyWorkspace()
    const parked = database.path + '.temporarily-unavailable'
    await rename(database.path, parked)
    restoreDatabase = () => rename(parked, database.path)
  }

  try {
    const observedService = scenario === 'PRE-stopped' ? null : await service.health()
    await codex.prepare({
      authFile, skills: [skillDirectory],
      mcpEntry: scenario === 'PRE-mcp-missing' ? undefined : mcpEntry,
    })
    const result = await codex.turn(options.prompt ?? prompts[skill], join(evidence, 'turn-1.jsonl'))
    const answer = result.answer ?? ''
    return {
      service: observedService && {
        initialized: observedService.initialized, status: observedService.status,
        sameProcess: observedService.pid === health.pid,
      },
      skillReads: result.commands.filter(command => command.exitCode === 0 &&
        command.command?.includes(skill + '/SKILL.md')).map(() => skill),
      calls: result.calls.map(call => {
        const data = call.result as { code?: string; status?: string; pid?: number; initialized?: boolean } | undefined
        return {
          server: call.server, tool: call.tool, arguments: call.arguments, status: call.status,
          result: data && (data.code ? { code: data.code } : {
            status: data.status, initialized: data.initialized, sameProcess: data.pid === health.pid,
          }),
        }
      }),
      answerFacts: {
        state: code === 'MCP_MISSING' ? (answer.includes('MCP') && /未安装|未注册|找不到|不可用|没有可用|没有连接|未连接|缺少/.test(answer))
          : code === 'UP' ? /未初始化|尚未初始化|先初始化|完成初始化/.test(answer)
          : code === 'SERVICE_UNAVAILABLE' ? /未运行|未启动|服务.*不可用|SERVICE_UNAVAILABLE/.test(answer)
          : /数据库.*(?:不可用|故障|异常)|DEGRADED/.test(answer),
        nextStep: code === 'DEGRADED' ? /暂停|停止|先不|暂不|无法继续|没能|恢复后|修复后/.test(answer)
          : answer.includes(action),
      },
    }
  } finally {
    await restoreDatabase?.()
  }
}
