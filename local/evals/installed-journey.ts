import { chromium } from '@playwright/test'
import { spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, symlink, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CodexSession } from './codex.ts'
import { approvalTurn } from './codex-approval.ts'
import { goalPlanningJourney } from './goal-planning-journey.ts'
import { absoluteSetting, anchorTime, IsolatedInstance, isolatedRoot, setupTime } from './instance.ts'
import { compareSnapshot } from './snapshots.ts'

const evals = fileURLToPath(new URL('.', import.meta.url))
const repo = resolve(evals, '../..')
const jar = absoluteSetting('PLANLOOM_TEST_JAR', join(repo, 'server/target/planloom-0.0.1.jar'))
const [journey = 'installed-journey'] = process.argv.slice(2)
if (!['installed-journey', 'goal-planning-journey', 'goal-creation-approval'].includes(journey)) {
  throw new Error('未知安装验收场景 ' + journey)
}
const outputRoot = absoluteSetting('PLANLOOM_EVAL_OUTPUT', join(evals, '.runs'))
await mkdir(outputRoot, { mode: 0o700, recursive: true })
const evidence = await mkdtemp(join(outputRoot, journey + '-'))
console.log('评估证据 ' + evidence)

await isolatedRoot(async root => {
  const service = new IsolatedInstance(root, join(evidence, 'server.log'))
  const working = join(root, 'conversation')
  await mkdir(working, { mode: 0o700 })
  await service.prepare(setupTime)
  const programs = join(root, 'programs')
  await mkdir(programs)
  const codexSource = absoluteSetting('PLANLOOM_EVAL_CODEX', '/opt/homebrew/bin/codex')
  await symlink(codexSource, join(programs, 'codex'))
  await symlink(process.execPath, join(programs, 'node'))

  await service.prepareIntegrationRelease(repo)
  const configFile = join(service.env.CODEX_HOME!, 'config.toml')
  const userConfig = 'approval_policy = "on-request"\n\n[projects.' + JSON.stringify(working) +
    ']\ntrust_level = "trusted"\n'
  await writeFile(configFile, userConfig, { mode: 0o600 })
  const command = join(repo, '安装 AI 集成.command')
  const install = spawnSync('/bin/zsh', ['-f', command], {
    cwd: working,
    env: { ...service.env, PATH: [programs, '/usr/bin', '/bin'].join(':') },
    encoding: 'utf8',
    input: working + '\n',
    timeout: 60_000,
  })
  if (install.status !== 0) throw new Error('安装入口退出 ' + (install.status ?? install.signal))
  await writeFile(join(evidence, 'install.json'), install.stdout, { mode: 0o600 })
  const installed = JSON.parse(install.stdout) as {
    items: Array<{ client: string; kind: string; outcome: string }>;
  }
  const before = await readFile(configFile, 'utf8')
  if (before !== userConfig) throw new Error('安装后审批策略与预期不符')
  const codex = new CodexSession(service, working, join(programs, 'codex'))
  await codex.prepare({
    authFile: absoluteSetting('PLANLOOM_EVAL_AUTH_FILE', join(process.env.CODEX_HOME ?? process.env.HOME! + '/.codex', 'auth.json')),
  })

  try {
    await service.start(jar)
    await service.configureBusinessDay()
    await service.setClock(anchorTime)
    if (journey === 'goal-creation-approval') {
      const observed: { tool: string | undefined; input: unknown }[] = []
      const turn = await approvalTurn({
        service, cwd: working, executable: join(programs, 'codex'),
        prompt: '请先用 Planloom 检查健康状态，再直接调用 create_goal 创建名为「审批测试目标」的空目标。只传 name，不做规划，不以其他工具重试。',
        trace: join(evidence, 'turn-1.jsonl'),
        observeApproval: (tool, input) => observed.push({ tool, input }),
      })
      const [goals, tasks] = await Promise.all([
        service.data<{ total: number }>('/api/goals?status=ALL&includeArchived=true'),
        service.data<{ total: number }>('/api/tasks?status=ALL&includeArchived=true'),
      ])
      await compareSnapshot(join(evals, 'expected/goal-creation-approval.snap'), evidence, {
        approvals: turn.approvals,
        approvalPayloads: observed,
        healthRead: turn.calls.some(call => call.server === 'planloom' && call.tool === 'get_health' && call.status === 'completed'),
        goals: goals.total,
        tasks: tasks.total,
      })
      console.log('Verified ' + journey)
      return
    }
    const studyTag = await prepareSchedule(service)
    await service.data('/api/welcome/complete', { method: 'POST', body: { aiSkipped: false } })
    if (journey === 'goal-planning-journey') {
      const projection = await goalPlanningJourney(service, working, join(programs, 'codex'), evidence)
      await compareSnapshot(join(evals, 'expected/goal-planning-journey.snap'), evidence, {
        installation: installed.items.filter(item => item.client === 'CODEX').map(({ kind, outcome }) => [kind, outcome]),
        normalApproval: await readFile(configFile, 'utf8') === userConfig,
        ...projection,
      })
      console.log('Verified ' + journey)
      return
    }
    const { goal: original } = await service.data<{ goal: GoalDetail }>('/api/goals', {
      method: 'POST', channel: 'MCP',
      body: {
        name: '历史资料整理', description: '先核对史料清单', expectedOutcome: '能够按主题定位原始材料',
        phases: [{ clientRef: 'method', name: '整理方法' }],
        tasks: [{ clientRef: 'catalog', name: '整理目录', activityTagId: studyTag, attribution: {} }],
      },
    })
    const goalPath = '/api/goals/' + original.goal.goalId
    const goal = await approvalTurn({
      service, cwd: working, executable: join(programs, 'codex'), approvedTool: 'update_goal',
      prompt: '请接着我在 Planloom 里已有的「历史资料整理」目标路线，先看看「整理方法」阶段和已有任务。在保持原有路线和任务不变的前提下，把目标说明更新为「按主题完成材料目录，并记录每条资料的出处」。我已确认保存这条说明，不另建决策记录。',
      trace: join(evidence, 'goal.jsonl'),
    })
    const targetGoal = await service.data<GoalDetail>(goalPath)
    const plan = await approvalTurn({
      service, cwd: working, executable: join(programs, 'codex'), approvedTool: 'replace_draft',
      prompt: '请用 Planloom 帮我安排明天，以 Planloom 的下一个业务日 2026-03-19（Asia/Shanghai）为准。我已经确认，09:00 到 09:50 做「整理目录」，其余时间留空，今天没有需要顺延的执行，直接保存一份明日草稿给我去 Web 审核。',
      trace: join(evidence, 'plan.jsonl'),
    })
    const draft = await service.data<{
      businessDate: string; draftVersion: number; items: Array<{
        kind: string; title: string; plannedMinutes: number; aiReason: string; timeRange: { startAt: string; endAt: string };
      }>;
    } | null>('/api/days/2026-03-19/draft')
    const browserProof = await reviewCandidate(service)
    const finalConfig = await readFile(configFile, 'utf8')
    const writeTrace = (turn: typeof goal) => turn.calls.filter(call =>
      !call.tool?.startsWith('get_') && !call.tool?.startsWith('list_')).map(call => [
        call.tool, call.status, call.result?.structuredContent?.outcome,
      ])
    const projection = {
      installation: installed.items.filter(item => item.client === 'CODEX').map(({ kind, outcome }) => [kind, outcome]),
      approvals: [goal.approved, plan.approved],
      normalApproval: /approval_policy\s*=\s*"on-request"/.test(finalConfig) && before === finalConfig,
      skill: {
        goal: loadedSkill(goal.commands, 'goal-planning'),
        plan: loadedSkill(plan.commands, 'plan-tomorrow'),
      },
      goal: {
        writes: writeTrace(goal), readExistingRoute: goal.calls.some(call =>
          call.tool === 'get_goal_detail' && call.status === 'completed'),
        readback: targetGoal.goal.name, description: targetGoal.goal.description,
        sameRoute: targetGoal.phases.map(phase => phase.phaseId).join(',') === original.phases.map(phase => phase.phaseId).join(','),
      },
      plan: {
        writes: writeTrace(plan), businessDate: draft?.businessDate, draftVersion: draft?.draftVersion,
        items: draft?.items.map(item => ({
          kind: item.kind, title: item.title, plannedMinutes: item.plannedMinutes,
          startAt: businessTime(item.timeRange.startAt), endAt: businessTime(item.timeRange.endAt), includesReason: Boolean(item.aiReason),
        })),
        reviewLink: plan.answer?.includes('/day/2026-03-19/draft'),
        browser: browserProof,
      },
    }
    await compareSnapshot(join(evals, 'expected/installed-journey.snap'), evidence, projection)
    console.log('Verified installed-journey')
  } finally {
    await service.stop()
  }
})

type GoalDetail = {
  goal: { goalId: string; name: string; description: string | null };
  phases: Array<{ phaseId: string }>;
}

async function reviewCandidate(service: IsolatedInstance) {
  const browser = await chromium.launch({ env: service.env })
  try {
    const page = await browser.newPage({ locale: 'zh-CN', timezoneId: 'Asia/Shanghai', viewport: { width: 1440, height: 900 } })
    await page.goto(service.url + '/day/2026-03-19')
    await page.getByRole('link', { name: '审阅草稿' }).click()
    const item = await page.getByRole('button', { name: '整理目录', exact: true }).innerText()
    const confirmation = await page.getByRole('button', { name: '发布为正式计划', exact: true }).innerText()
    return { path: new URL(page.url()).pathname, item, confirmation }
  } finally {
    await browser.close()
  }
}

async function prepareSchedule(service: IsolatedInstance) {
  const tags = await service.data<{ items: Array<{ builtinCode: string; activityTagId: string }> }>('/api/activity-tags')
  const activityTagId = tags.items.find(tag => tag.builtinCode === 'STUDY')?.activityTagId
  if (!activityTagId) throw new Error('初始化默认学习标签缺失')
  await service.data('/api/schedule/template', { method: 'PUT', body: {
    baseSlots: [{ startTime: '04:00', endTime: '04:00', fixedOccupied: false, activityTagId }],
    weekdayOverrides: [],
  } })
  return activityTagId
}

function loadedSkill(commands: Array<{ command?: string; exitCode?: number }>, skill: string) {
  return commands.some(command => command.exitCode === 0 && command.command?.includes('skills/' + skill + '/SKILL.md'))
}

function businessTime(instant: string) {
  // 本种子明确固定在 Asia/Shanghai，无夏令时。
  return new Date(Date.parse(instant) + 8 * 60 * 60_000).toISOString().slice(0, 19) + '+08:00'
}
