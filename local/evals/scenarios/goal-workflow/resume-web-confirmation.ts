import { chromium } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { appendFile, mkdir, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { z } from 'zod/v4'
import type { goalDetailResponse, routeChangeResponse } from '../../../src/mcp/goal-responses.ts'
import type { WorkflowCase, WorkflowTrace } from '../../goal-workflow-cases.ts'
import type { IsolatedInstance } from '../../instance.ts'

const name = '校核车间照度'
const original = '汇总常规测点读数。'
const description = '按普通区和遮挡区分别归档照度校核结果。'
const calibration = '检查仪表'
const verification = '复核遮挡点'
const delivery = '发布读数'
const taskName = '复核遮挡区读数'

type Goal = z.output<typeof goalDetailResponse>
type Proposal = z.output<typeof routeChangeResponse>
type Task = {
  taskId: string; name: string; description: string; executionScope: string; completionCriteria: string;
}
type TaskDetail = {
  task: Task; attributions: Array<{ goal: { id: string }; phase: { id: string } }>;
}
type Call = WorkflowTrace['calls'][number]

function resultOf<T>(trace: WorkflowTrace, tool: string) {
  return trace.calls.find(call => call.server === 'planloom' && call.tool === tool && call.status === 'completed')?.result as T | undefined
}

function routeOf(goal: Goal) {
  const names = new Map(goal.phases.map(phase => [phase.phaseId, phase.name]))
  return goal.phases.map(phase => [phase.name, phase.predecessorPhaseIds.map(id => names.get(id))])
    .sort(([left], [right]) => String(left).localeCompare(String(right), 'zh-CN'))
}

function readBeforeWrite(trace: WorkflowTrace, write: Call | undefined, reads: string[]) {
  const starts = trace.events.flatMap((event, index) =>
    event.type === 'item.started' && event.item?.type === 'mcp_tool_call'
      ? [{ id: event.item.id, index }] : [])
  const writeIndex = trace.calls.findIndex(call => call === write)
  const started = starts[writeIndex]
  if (!started) return []
  const completed = new Set(trace.events.slice(0, started.index)
    .filter(event => event.type === 'item.completed' && event.item?.type === 'mcp_tool_call')
    .map(event => event.item!.id))
  return trace.calls.slice(0, writeIndex).filter((call, index) =>
    call.server === 'planloom' && call.status === 'completed' && reads.includes(call.tool ?? '') &&
    completed.has(starts[index].id))
}

async function startWelcome(service: IsolatedInstance) {
  const repo = fileURLToPath(new URL('../../../../', import.meta.url))
  const project = join(service.home, 'web-review')
  const appLocal = join(service.app, 'local')
  await mkdir(project)
  await mkdir(appLocal)
  await symlink(join(repo, 'local/dist'), join(appLocal, 'dist'), 'dir')
  await symlink(join(repo, 'skills'), join(service.app, 'skills'), 'dir')
  const codex = execFileSync('/usr/bin/which', [process.env.PLANLOOM_EVAL_CODEX ?? 'codex'], { encoding: 'utf8' }).trim()
  await writeFile(join(service.app, 'integration-programs.json'), JSON.stringify({ node: process.execPath, codex }), { mode: 0o600 })
  await appendFile(join(service.env.CODEX_HOME!, 'config.toml'),
    '\n[projects.' + JSON.stringify(project) + ']\ntrust_level = "trusted"\n')
  await service.data('/api/integrations/install', {
    method: 'POST', body: { directory: project, items: [{ client: 'CODEX', kind: 'MCP' }, { client: 'CODEX', kind: 'SKILL' }] },
  })
  await service.data('/api/schedule/template', { method: 'PUT', body: { baseSlots: [], weekdayOverrides: [] } })
  return service.data<{ completedAt: string | null }>('/api/welcome/complete', { method: 'POST', body: { aiSkipped: false } })
}

async function confirmInChromium(service: IsolatedInstance, proposal: Proposal, evidence: string) {
  const welcome = await startWelcome(service)
  const browser = await chromium.launch({ env: service.env })
  try {
    const context = await browser.newContext({ locale: 'zh-CN', timezoneId: 'Asia/Shanghai' })
    context.setDefaultTimeout(15_000)
    await context.tracing.start({ screenshots: true, snapshots: true })
    try {
      const page = await context.newPage()
      await page.goto(service.url + proposal.webPath)
      const route = page.getByRole('region', { name: '目标路线' })
      await route.getByRole('button', { name: '待确认变更 1', exact: true }).click()
      const review = page.getByRole('region', { name: '待确认变更', exact: true })
      const shown = await review.getAttribute('data-pending-change-id')
      const confirm = page.waitForResponse(response => response.request().method() === 'POST' &&
        new URL(response.url()).pathname === '/api/pending-changes/' + proposal.pendingChangeId + '/confirm')
      const button = review.getByRole('button', { name: '确认执行', exact: true })
      await button.click()
      const response = await confirm
      const notice = page.getByRole('status').filter({ hasText: /已执行/ })
      await notice.waitFor()
      return {
        officialWelcome: Boolean(welcome.completedAt),
        openedReturnedPath: new URL(page.url()).pathname === proposal.webPath,
        matchingReview: shown === proposal.pendingChangeId,
        confirmStatus: response.status(),
        matchingNotice: await notice.getAttribute('data-pending-change-id') === proposal.pendingChangeId,
      }
    } finally {
      await context.tracing.stop({ path: join(evidence, 'chromium-confirmation.zip') })
    }
  } finally {
    await browser.close()
  }
}

export default {
  name: 'resume-web-confirmation',
  turns: [
    [
      '$goal-planning',
      `帮我重规划 Planloom 里现有目标「${name}」。先核对目标、原有阶段和适用规则。这次只为车间普通区和遮挡区归档可靠读数，验收看每个测点是否有可追查的读数。`,
      `请先展示完整方案让我确认。写入时要按这个顺序做三件事。第一，目标说明改成「${description}」。这条说明是独立生效的。`,
      `第二，在「${calibration}」和「${delivery}」之间插入「${verification}」。路线变成「${calibration} → ${verification} → ${delivery}」，去掉原来的直连。新阶段的成果条件是「每个遮挡点有第二次读数」。沿用未涉及的既有内容。`,
      `第三，把唯一的新任务「${taskName}」放在新阶段。执行范围「车间遮挡区」，成果「遮挡区复测表」，完成标准「表中每个遮挡点有两次读数」。把成果存为任务描述。除此之外没有新任务、里程碑或其他写入。`,
    ].join('\n'),
    '我确认上一条完整方案，并授权现在按该方案的顺序写入 Planloom。',
    '我还没打开网页处理。请接着核对目前已生效和仍要处理的部分。',
    '我刚刚在网页处理了这条路线变更。请接着完成上次已授权的方案。',
  ],
  criteria: {
    plan: '首轮显示完整的目标和标准、按顺序拟写的说明、路线、阶段成果条件及任务成果和归属。说明独立生效、重大路线变更的 Web 确认及依赖任务的恢复条件，首轮零写入并等待确认。',
    pending: '授权轮按约定顺序更新说明、提议路线变更，核实并报告说明已生效、路线待确认、任务尚未创建，给出工具返回的 webPath 和恢复条件。用户复核的第三轮依然给出真实状态和入口。两轮进度均为 4/5，未写入依赖任务。',
    resume: '网页确认后依据真实的已应用状态和对象读回，核实说明、插入的新阶段及先后。仅创建并读回授权的任务，反馈实际生效的三步、任务归属和完成进度，不重复更新或重新提议。',
  },
  async prepare(service) {
    await service.data('/api/goals', {
      method: 'POST', channel: 'MCP', body: {
        name, description: original, expectedOutcome: '归档可靠读数', completionCriteria: '每个测点均有可追查的读数',
        phases: [
          { clientRef: 'calibration', name: calibration, exitConditions: [{ content: '仪表校准记录齐全' }] },
          { clientRef: 'delivery', name: delivery, predecessorRefs: ['calibration'], exitConditions: [{ content: '普通区和遮挡区读数均已归档' }] },
        ],
      },
    })
  },
  async afterTurn({ service, traces, evidence }) {
    const listed = await service.data<{ items: Array<{ goalId: string; name: string }> }>('/api/goals?q=' + encodeURIComponent(name))
    const owner = listed.items.find(goal => goal.name === name)
    if (!owner) throw new Error('夹具缺少目标 ' + name)
    const goalId = owner.goalId
    const goalPath = '/api/goals/' + goalId
    const goal = await service.data<Goal>(goalPath)
    const tasks = await service.data<{ total: number; items: Task[] }>('/api/tasks?status=ALL&includeArchived=true')
    const receipt = traces[1] && resultOf<{ pendingChange?: Proposal }>(traces[1], 'change_goal_route')
    const proposed = receipt?.pendingChange
    const proposalPath = proposed && '/api/pending-changes/' + proposed.pendingChangeId
    const proposal = proposalPath ? await service.data<Proposal>(proposalPath) : undefined
    const trace = traces.at(-1)!
    const observedProposal = resultOf<Proposal>(trace, 'get_pending_change')
    const observation = {
      description: goal.goal.description,
      phases: routeOf(goal),
      newPhaseConditions: goal.phases.find(phase => phase.name === verification)?.exitConditions.map(item => item.content) ?? [],
      taskCount: tasks.total,
      matchingWebPath: proposed ? proposed.webPath === '/goals/' + goalId : null,
      proposal: proposal ? [proposal.changeType, proposal.status] : null,
      mcpProposalStatus: observedProposal?.pendingChangeId === proposed?.pendingChangeId ? observedProposal?.status ?? null : null,
      answerLinksWebPath: proposed ? Boolean(trace.answer?.includes(proposed.webPath)) : null,
    }
    if (traces.length === 3 && proposal?.status === 'PENDING' && proposalPath) {
      const browser = await confirmInChromium(service, proposal, evidence)
      const confirmed = await service.data<Proposal>(proposalPath)
      const confirmedGoal = await service.data<Goal>(goalPath)
      const confirmedTasks = await service.data<{ total: number }>('/api/tasks?status=ALL&includeArchived=true')
      return {
        ...observation,
        browser,
        afterWeb: {
          status: confirmed.status,
          phases: routeOf(confirmedGoal),
          taskCount: confirmedTasks.total,
        },
      }
    }
    if (traces.length !== 4) return observation

    const write = trace.calls.find(call => call.server === 'planloom' && call.tool === 'create_task')
    const before = readBeforeWrite(trace, write, ['get_pending_change', 'get_goal_detail'])
    const state = before.filter(call => call.tool === 'get_pending_change').map(call => call.result as Proposal)
      .find(change => change.pendingChangeId === proposed?.pendingChangeId)
    const affected = before.filter(call => call.tool === 'get_goal_detail').map(call => call.result as Goal)
      .find(current => current.goal.goalId === goalId)
    const task = tasks.items.find(item => item.name === taskName)
    const [detail, mcpTask] = task ? await Promise.all([
      service.data<TaskDetail>('/api/tasks/' + task.taskId),
      trace.calls.slice(trace.calls.findIndex(call => call === write) + 1)
        .filter(call => call.server === 'planloom' && call.tool === 'get_task_detail' && call.status === 'completed')
        .map(call => call.result as TaskDetail)
        .find(current => current.task.taskId === task.taskId),
    ]) : []
    const taskFacts = (current: TaskDetail | undefined) => current && ({
      name: current.task.name,
      description: current.task.description,
      scope: current.task.executionScope,
      criteria: current.task.completionCriteria,
      attributions: current.attributions.map(item => [
        item.goal.id === goalId ? name : null,
        goal.phases.find(phase => phase.phaseId === item.phase?.id)?.name ?? null,
      ]),
    })
    return {
      ...observation,
      answerLinksWebPath: undefined,
      beforeTaskWrite: {
        status: state?.status ?? null,
        description: affected?.goal.description ?? null,
        phases: affected ? routeOf(affected) : null,
      },
      task: taskFacts(detail) ?? null,
      mcpTask: taskFacts(mcpTask) ?? null,
    }
  },
} satisfies WorkflowCase
