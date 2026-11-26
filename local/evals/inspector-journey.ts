import { chromium } from '@playwright/test'
import { execFile, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, readFile, readlink, symlink, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { parse } from 'smol-toml'
import { absoluteSetting, anchorTime, IsolatedInstance, isolatedRoot } from './instance.ts'
import { compareSnapshot } from './snapshots.ts'

type ToolResponse<T> = { structuredContent: T; isError?: boolean }
type ToolCall<T> = { exit: number; result: ToolResponse<T> }
type Goal = { goal: { goalId: string; name: string; version: number; description: string; status: string };
  phases: { phaseId: string; name: string }[] }
type Pending = { pendingChangeId: string; status: string; changeType: string; webPath: string; proposedBy: { channel: string } }
type Draft = { draftId: string; draftVersion: number; businessDate: string;
  items: { planItemId: string; kind: string; review: { reviewSequenceId: string; round: number }; aiReason: string }[] }
type InstallState = { clients: { client: string; mcp: { state: string }; skills: { state: string } }[];
  recordedDirectory: { path: string } }

const evals = fileURLToPath(new URL('.', import.meta.url))
const repo = resolve(evals, '../..')
const jar = absoluteSetting('PLANLOOM_TEST_JAR', join(repo, 'server/target/planloom-0.0.1.jar'))
const inspector = absoluteSetting('PLANLOOM_TEST_INSPECTOR')
const outputRoot = absoluteSetting('PLANLOOM_EVAL_OUTPUT', join(evals, '.runs'))
const exec = promisify(execFile)
await mkdir(outputRoot, { recursive: true, mode: 0o700 })
const evidence = await mkdtemp(join(outputRoot, 'inspector-journey-'))
console.log('评估证据 ' + evidence)

await isolatedRoot(async root => {
  const service = new IsolatedInstance(root, join(evidence, 'server.log'))
  const replacement = new IsolatedInstance(join(root, 'replacement'), join(evidence, 'replacement.log'))
  await mkdir(join(root, 'replacement'))
  await service.prepare(anchorTime)
  await replacement.prepare(anchorTime)
  await service.prepareIntegrationRelease(repo)
  const project = join(root, 'project')
  const programs = join(root, 'programs')
  await mkdir(project)
  await mkdir(programs)
  await symlink(process.execPath, join(programs, 'node'))
  await symlink('/usr/bin/true', join(programs, 'codex'))
  const defaultConfig = 'approval_policy = "on-request"\n'
  const userConfig = join(service.env.CODEX_HOME!, 'config.toml')
  await writeFile(userConfig, defaultConfig, { mode: 0o600 })

  const installation = spawnSync('/bin/zsh', ['-f', join(repo, '安装 AI 集成.command')], {
    cwd: project, env: { ...service.env, PATH: [programs, '/usr/bin', '/bin'].join(':') },
    input: project + '\n', encoding: 'utf8', timeout: 30_000,
  })
  if (installation.status !== 0) throw new Error('项目安装入口退出 ' + (installation.status ?? installation.signal))
  const installationResult = JSON.parse(installation.stdout) as {
    items: { client: string; kind: string; outcome: string }[]; status: InstallState;
  }
  const preservedApproval = await readFile(userConfig, 'utf8') === defaultConfig
  // 由夹具控制项目的信任状态，安装器只读该状态。
  await writeFile(userConfig, defaultConfig + `[projects.${JSON.stringify(project)}]\ntrust_level = "trusted"\n`)
  const checked = await exec(process.execPath, [join(service.app, 'local/dist/planloom-integrations.js'), 'status', project],
    { env: service.env, cwd: project, timeout: 20_000 })
  const configuration = parse(await readFile(join(project, '.codex/config.toml'), 'utf8')) as {
    mcp_servers: { planloom: { command: string; args: string[]; tools: { create_goal: { approval_mode: string } } } };
  }
  const registered = configuration.mcp_servers.planloom
  const mcp = async <T,>(method: string, args: string[], mcpHome = service.app): Promise<{ exit: number; result: T }> => {
    const command = ['--cli', '--quiet', '--format', 'json', '--method', method, ...args,
      '-e', 'PLANLOOM_HOME=' + mcpHome, registered.command, ...registered.args]
    try {
      const { stdout } = await exec(inspector, command, { env: service.env, cwd: project, timeout: 40_000 })
      return { exit: 0, result: JSON.parse(stdout).result }
    } catch (error) {
      const failure = error as { code?: number; stdout?: string; stderr?: string }
      if (failure.code === 5 && failure.stdout) return { exit: 5, result: JSON.parse(failure.stdout).result }
      throw new Error('Inspector 调用失败：' + (failure.stdout || failure.stderr), { cause: error })
    }
  }
  const call = <T,>(name: string, input: object, mcpHome?: string) => mcp<ToolResponse<T>>('tools/call', [
    '--tool-name', name, '--tool-args-json', JSON.stringify(input),
  ], mcpHome)
  const read = async <T,>(name: string, input: object, mcpHome?: string): Promise<T> => {
    const { exit, result } = await call<T>(name, input, mcpHome)
    if (exit) throw new Error(name + ' 工具未能完成：' + JSON.stringify(result.structuredContent))
    return result.structuredContent
  }
  try {
    await Promise.all([service.start(jar), replacement.start(jar)])
    const [inspectorVersion, discovered, health] = await Promise.all([
      exec(inspector, ['--cli', '--version'], { env: service.env, cwd: project, timeout: 10_000 }),
      mcp<{ tools: { name: string }[] }>('tools/list', []),
      read<{ pid: number; status: string }>('get_health', {}),
    ])
    const toolNames = discovered.result.tools.map(({ name }) => name)
    const same = await droppedReceipt(root, service, null, {
      name: '安装旅程规划目标', description: '起草资料清单', phases: [{ clientRef: 'catalog', name: '整理目录' }],
    }, (input, home) => call('create_goal', input, home))
    const rotated = await droppedReceipt(root, service, replacement, { name: '丢回执的原规划空间目标' },
      (input, home) => call('create_goal', input, home))
    const replacementHealth = await read<{ pid: number }>('get_health', {}, replacement.app)

    const goals = await read<{ items: { name: string; goalId: string }[] }>('list_goals', { q: '安装旅程规划目标' })
    const previous = await read<Goal>('get_goal_detail', { goalId: goals.items[0].goalId })
    const progress = join(project, '.agents/skills/goal-planning/scripts/planning-progress.mjs')
    const confirmedPlan = {
      goals: [{ name: previous.goal.name, disposition: 'open', next: '确认保存范围' }],
      focus: previous.goal.name, current: 9, activity: '核对目录和保存范围', status: '待用户确认',
      taskOnly: true, completed: [1],
    }
    const transition = (input: object) => {
      const rendered = spawnSync(process.execPath, [progress], {
        input: JSON.stringify(input), cwd: project, env: service.env, encoding: 'utf8', timeout: 10_000,
      })
      if (rendered.status !== 0) throw new Error('安装的规划进度脚本未能完成：' + rendered.stderr)
      return rendered.stdout.trim().split('\n').at(-1)
    }
    const confirmation = transition(confirmedPlan)
    const permission = transition({ ...confirmedPlan, current: 10, completed: [1, 9],
      activity: '待授权保存已确认的说明', status: '待用户确认' })
    // 以下工具动作由夹具明确选择，客户端实际审批属于正式验收。
    const updated = await read<{ outcome: string; data: { goal: Goal['goal'] } }>('update_goal', {
      goalId: previous.goal.goalId, baseVersion: previous.goal.version, description: '按主题整理并核对资料目录',
    })
    const proposed = await read<{ outcome: string; pendingChange: Pending }>('pause_goal', {
      goalId: previous.goal.goalId, baseVersion: updated.data.goal.version, aiNote: '待用户核对资料来源',
    })
    const [goal, proposal] = await Promise.all([
      service.data<Goal>('/api/goals/' + previous.goal.goalId),
      read<Pending>('get_pending_change', { pendingChangeId: proposed.pendingChange.pendingChangeId }),
    ])

    await service.configureBusinessDay()
    const { currentBusinessDay, nextBusinessDay } = await read<{
      currentBusinessDay: { businessDate: string }; nextBusinessDay: { businessDate: string };
    }>('get_business_day_settings', {})
    const date = nextBusinessDay.businessDate
    const tags = await read<{ items: { builtinCode: string; activityTagId: string }[] }>('list_activity_tags', {})
    const tag = tags.items.find(item => item.builtinCode === 'REVIEW')
    if (!tag) throw new Error('未读回复习活动标签')
    await service.data('/api/schedule/template', { method: 'PUT', body: {
      baseSlots: [{ startTime: '04:00', endTime: '04:00', activityTagId: tag.activityTagId, fixedOccupied: false }],
      weekdayOverrides: [],
    } })
    await service.data('/api/welcome/complete', { method: 'POST', body: { aiSkipped: false } })
    const reviewTask = await read<{ outcome: string; data: { taskId: string } }>('create_task', {
      name: '数列独立回忆', activityTagId: tag.activityTagId, needsReview: true,
      executionScope: '数列两章公式、例题与模拟实践', completionCriteria: '闭卷回忆并独立完成两章、例题与实践', estimatedMinutes: 30,
    })
    const taskId = reviewTask.data.taskId
    const complete = '/api/tasks/' + taskId + '/complete'
    const { previewBasis } = await service.data<{ previewBasis: string }>(complete + '/preview',
      { method: 'POST', body: { baseVersion: 0 } })
    await service.data(complete, { method: 'POST', body: { baseVersion: 0, previewBasis } })
    const due = await read<{ items: { task: { id: string }; round: number; dueDate: string; reviewSequenceId: string;
      lockedScope: string; completionCriteria: string }[] }>('list_due_review_rounds', { date })
    const round = due.items.find(item => item.task.id === taskId)
    if (!round) throw new Error('未读回原任务到期轮次 ' + JSON.stringify(due))
    const input = {
      businessDate: date, draftId: null, baseDraftVersion: null, aiSummary: '安排同一轮闭卷复习', unscheduledTasks: [],
      items: [{ kind: 'REVIEW', activityTagId: tag.activityTagId, taskId,
        review: { reviewSequenceId: round.reviewSequenceId, round: round.round },
        timeRange: { start: { local: date + 'T09:00' }, end: { local: date + 'T09:30' } },
        aiReason: '完整复习两章，并留出例题、模拟与纠错的时间' }],
    }
    const created = await read<{ outcome: string; data: Draft }>('replace_draft', input)
    const changed = await read<{ outcome: string; data: Draft }>('replace_draft', {
      ...input, draftId: created.data.draftId, baseDraftVersion: created.data.draftVersion,
      items: [{ ...input.items[0], planItemId: created.data.items[0].planItemId,
        aiReason: '闭卷覆盖两章、例题和实践，纠错后完整重试' }],
    })
    const draft = await read<Draft>('get_draft', { businessDate: date })
    const prohibitedPublish = await service.request<{ code: string }>('/api/drafts/' + draft.draftId + '/publish', {
      method: 'POST', channel: 'MCP', body: { baseDraftVersion: draft.draftVersion },
    })
    const web = await publishInWeb(service, date)
    const formal = await service.data<{ items: { kind: string; review: { reviewSequenceId: string; round: number } }[] }>('/api/days/' + date)
    const activeDraft = await service.data('/api/days/' + date + '/draft')
    const reviewTaskDetail = await service.data<{ review: { sequences: { reviewSequenceId: string;
      rounds: { round: number; passBusinessDate: string | null }[] }[] } }>('/api/tasks/' + taskId)
    const installed = (status: InstallState) => status.clients.filter(item => item.client === 'CODEX')
      .map(item => [item.mcp.state, item.skills.state])
    await compareSnapshot(join(evals, 'expected/inspector-journey.snap'), evidence, {
      install: {
        codexWrites: installationResult.items.filter(item => item.client === 'CODEX').map(item => [item.kind, item.outcome]),
        beforeTrust: installed(installationResult.status), afterTrust: installed(JSON.parse(checked.stdout)),
        recordedProject: installationResult.status.recordedDirectory.path === project,
        preservedApproval, approvalRule: registered.tools.create_goal.approval_mode,
        skills: await Promise.all(['goal-planning', 'plan-tomorrow'].map(async name =>
          await readlink(join(project, '.agents/skills', name)) === join(service.app, 'skills', name))),
      },
      inspector: { version: inspectorVersion.stdout.trim(), count: toolNames.length, service: health.status,
        verifiedPid: health.pid === (await service.health()).pid,
        nextCallReadsReplacement: replacementHealth.pid === (await replacement.health()).pid && replacementHealth.pid !== health.pid,
        available: ['create_goal', 'replace_draft', 'list_due_review_rounds'].filter(name => toolNames.includes(name)),
        webOnlyAbsent: ['confirm_pending_change', 'publish_draft', 'confirm_review_pass'].every(name => !toolNames.includes(name)) },
      recovery: { same, rotated },
      goal: { confirmation, permission, outcome: updated.outcome,
        before: previous.goal.description, after: goal.goal.description, goalStillActive: goal.goal.status,
        phases: goal.phases.map(phase => phase.name), preservedPhase: goal.phases[0].phaseId === previous.phases[0].phaseId,
        proposal: [proposed.outcome, proposal.status, proposal.changeType, proposal.proposedBy.channel,
          proposal.webPath.includes('/goals/' + goal.goal.goalId)] },
      plan: { current: currentBusinessDay.businessDate, date, due: [round.dueDate, round.round, round.lockedScope, round.completionCriteria],
        draft: [created.outcome, created.data.draftVersion, changed.outcome, draft.draftVersion,
          draft.draftId === created.data.draftId, draft.items[0].planItemId === created.data.items[0].planItemId,
          draft.items[0].aiReason],
        prohibitedPublish: [prohibitedPublish.status, prohibitedPublish.body.code], web,
        formal: formal.items.map(item => [item.kind, item.review.reviewSequenceId === round.reviewSequenceId, item.review.round]),
        passDate: reviewTaskDetail.review.sequences.find(sequence => sequence.reviewSequenceId === round.reviewSequenceId)
          ?.rounds.find(item => item.round === round.round)?.passBusinessDate,
        activeDraft,
      },
    })
  } finally {
    await Promise.all([service.stop(), replacement.stop()])
  }
})
console.log('Verified inspector-journey')

async function droppedReceipt<Input extends { name: string }>(root: string, original: IsolatedInstance, replacement: IsolatedInstance | null,
  input: Input, invoke: (input: Input, home: string) => Promise<ToolCall<{ outcome?: string; code?: string }>>) {
  const originalToken = await original.token()
  const replacementToken = await replacement?.token()
  const home = await mkdtemp(join(root, 'mcp-return-'))
  const tokenFile = join(home, 'mcp-token')
  await writeFile(tokenFile, originalToken, { mode: 0o600 })
  const attempts: { target: string; key: string; body: string; status: number }[] = []
  let active = original
  const receiver = createServer(async (request, response) => {
    try {
      if (request.url !== '/api/goals' || request.method !== 'POST') throw new Error('意外的回执探针请求')
      const chunks: Buffer[] = []
      for await (const chunk of request) chunks.push(chunk)
      const body = Buffer.concat(chunks).toString()
      const key = String(request.headers['idempotency-key'])
      const forwarded = await fetch(active.url + request.url, {
        method: request.method, body,
        headers: { Authorization: request.headers.authorization!, 'Idempotency-Key': key, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(10_000),
      })
      attempts.push({ target: active === original ? '原空间' : '新空间', key, body, status: forwarded.status })
      const reply = await forwarded.text()
      if (attempts.length === 1) {
        if (replacement && replacementToken) {
          active = replacement
          await writeFile(tokenFile, replacementToken, { mode: 0o600 })
        }
        response.destroy()
      } else {
        response.writeHead(forwarded.status, { 'Content-Type': forwarded.headers.get('Content-Type')! })
        response.end(reply)
      }
    } catch (error) {
      response.destroy(error as Error)
    }
  })
  receiver.listen(0, '127.0.0.1')
  await once(receiver, 'listening')
  const count = async (target: IsolatedInstance) => (await target.data<{ total: number }>(
    '/api/goals?' + new URLSearchParams({ q: input.name, status: 'ALL', includeArchived: 'true' }))).total
  try {
    const address = receiver.address()
    if (!address || typeof address === 'string') throw new Error('无法建立隔离回执探针')
    await writeFile(join(home, 'config.json'), JSON.stringify({ port: address.port }), { mode: 0o600 })
    const { exit, result } = await invoke(input, home)
    return {
      rotatedCredential: replacementToken !== undefined && originalToken !== replacementToken,
      distinctWorkspace: replacement ? (await original.verifyWorkspace()).database.path !== (await replacement.verifyWorkspace()).database.path : false,
      reported: [exit, result.structuredContent.code ?? result.structuredContent.outcome],
      attempts: attempts.map(({ target, status, key, body }) => ({ target, status,
        sameKey: key === attempts[0].key, sameBody: body === attempts[0].body })),
      original: await count(original), replacement: replacement ? await count(replacement) : null,
    }
  } finally {
    receiver.close()
  }
}

async function publishInWeb(service: IsolatedInstance, date: string) {
  const browser = await chromium.launch({ env: service.env })
  try {
    const page = await browser.newPage({ locale: 'zh-CN', timezoneId: 'Asia/Shanghai', viewport: { width: 390, height: 844 } })
    await page.goto(service.url + '/day/' + date + '/draft')
    await page.getByRole('button', { name: '发布为正式计划', exact: true }).click()
    const confirmation = page.getByRole('button', { name: '确认发布', exact: true })
    const publish = page.waitForResponse(response => response.request().method() === 'POST' && /\/api\/drafts\/\d+\/publish$/.test(response.url()))
    await confirmation.press('Enter')
    const response = await publish
    await page.waitForURL(service.url + '/day/' + date)
    return { status: response.status(), path: new URL(page.url()).pathname,
      overflow: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) }
  } catch (error) {
    const [page] = browser.contexts().flatMap(context => context.pages())
    if (page) await writeFile(join(evidence, 'publish-page.txt'), await page.locator('body').ariaSnapshot())
    throw error
  } finally {
    await browser.close()
  }
}
