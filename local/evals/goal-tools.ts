import { mkdir, mkdtemp } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CodexSession } from './codex.ts'
import { absoluteSetting, anchorTime, IsolatedInstance, isolatedRoot, setupTime } from './instance.ts'
import { compareSnapshot } from './snapshots.ts'

const evals = fileURLToPath(new URL('.', import.meta.url))
const scenario = 'MCP-directed-goal-tools'
const output = absoluteSetting('PLANLOOM_EVAL_OUTPUT', join(evals, '.runs'))
await mkdir(output, { mode: 0o700, recursive: true })
const evidence = await mkdtemp(join(output, scenario + '-'))
console.log('评估证据 ' + evidence)

type JsonObject = Record<string, unknown>
type Ref = { id: string }
type Goal = {
  goal: { goalId: string; version: number; name: string; description: string; status: string }
  phases: { phaseId: string; version: number; name: string; status: string; predecessorPhaseIds: string[]
    exitConditions: { referencedMilestone: Ref }[]; milestoneIds: string[] }[]
  milestones: { milestoneId: string; version: number; name: string; phaseId: string; status: string; expectedDate: string }[]
  progress: { tasks: { total: number } }
  pendingChanges: { changeType: string; status: string }[]
}
type Created = { goal: Goal; idMappings: { clientRef: string; type: string; id: string }[] }
type Task = {
  attributions: { goal: Ref; phase: Ref; milestone: Ref }[]
  subtasks: { task: Ref }[]
  predecessors: { task: Ref }[]
}
type Proposal = { pendingChange: { pendingChangeId: string; changeType: string; status: string; webPath: string } }

await isolatedRoot(async root => {
  const service = new IsolatedInstance(root, join(evidence, 'server.log'))
  const directory = join(root, 'conversation')
  await mkdir(directory, { mode: 0o700 })
  await service.prepare(setupTime)
  try {
    await service.start(absoluteSetting('PLANLOOM_TEST_JAR', resolve(evals, '../../server/target/planloom-0.0.1.jar')))
    await service.configureBusinessDay()
    await service.setClock(anchorTime)
    const codex = new CodexSession(service, directory, process.env.PLANLOOM_EVAL_CODEX)
    await codex.prepare({
      authFile: absoluteSetting('PLANLOOM_EVAL_AUTH_FILE', join(process.env.CODEX_HOME ?? process.env.HOME! + '/.codex', 'auth.json')),
      mcpEntry: absoluteSetting('PLANLOOM_EVAL_MCP', resolve(evals, '../dist/planloom-mcp.js')),
    })

    const calls: { tool: string; status?: string; outcome?: unknown; changeType?: string; review?: string }[] = []
    let trace = 0
    let goalId: string
    async function turn(instructions: string) {
      const result = await codex.turn(
        '这是隔离 Planloom 的定向评估。仅调用 planloom MCP 工具，依次执行指定操作，每项一次。遇到失败停止，并报告原始问题码。完成时简短回复。\n' + instructions,
        join(evidence, `turn-${++trace}.jsonl`),
      )
      for (const call of result.calls) {
        if (call.server !== 'planloom' || call.error || call.status !== 'completed') {
          throw new Error('Codex MCP 调用未完成 ' + JSON.stringify(call))
        }
        const payload = call.result as (JsonObject & Partial<Proposal>) | undefined
        if (!payload || typeof payload !== 'object' || payload.code) {
          throw new Error('Planloom 拒绝调用 ' + JSON.stringify(call))
        }
        calls.push({
          tool: call.tool!,
          status: call.status,
          outcome: payload.outcome,
          changeType: payload.pendingChange?.changeType,
          review: payload.pendingChange?.webPath === `/goals/${goalId}` ? '/goals/<goal>' : payload.pendingChange?.webPath,
        })
      }
      return result.calls
    }

    const invocation = (tool: string, args: JsonObject) => tool + ' ' + JSON.stringify(args)
    const creation = {
      name: '路线工具验收',
      phases: [
        { clientRef: 'phase.next', name: '提交', predecessorRefs: ['phase.first'] },
        { clientRef: 'phase.first', name: '准备', exitConditions: [
          { content: '完成资料包', referencedMilestoneRef: 'milestone.first' },
        ] },
      ],
      milestones: [{ clientRef: 'milestone.first', name: '资料包', phaseRef: 'phase.first' }],
      tasks: [
        { clientRef: 'task.root', name: '整理资料', attribution: { phaseRef: 'phase.first', milestoneRef: 'milestone.first' },
          dependencies: [{ taskRef: 'task.dependency' }] },
        { clientRef: 'task.child', name: '索引素材', parentRef: 'task.root' },
        { clientRef: 'task.dependency', name: '收集素材' },
      ],
    }
    const initial = await turn([
      invocation('create_goal', creation),
      invocation('list_goals', { q: '路线工具验收', status: ['ACTIVE', 'PAUSED'] }),
      '用 create_goal 返回的正式 goalId 调用 get_goal_detail。',
    ].join('\n'))
    const created = (initial[0]?.result as { data: Created }).data
    goalId = created.goal.goal.goalId
    const listed = initial[1]?.result as { items: { goalId: string; name: string; status: string }[]; total: number }
    const readBack = initial[2]?.result as Goal
    const ids = new Map(created.idMappings.map(item => [item.clientRef, item.id]))
    const aliases = new Map(created.idMappings.map(item => [item.id, item.clientRef]))
    aliases.set(goalId, '<goal>')
    const phaseFirst = readBack.phases.find(phase => phase.phaseId === ids.get('phase.first'))!
    const phaseNext = readBack.phases.find(phase => phase.phaseId === ids.get('phase.next'))!
    const rootTask = await service.data<Task>('/api/tasks/' + ids.get('task.root'))
    const structure = {
      mappings: Object.fromEntries(created.idMappings.map(({ clientRef, type }) => [clientRef, type])),
      list: { total: listed.total, items: listed.items.map(item => [aliases.get(item.goalId), item.name, item.status]) },
      phases: {
        first: phaseFirst.name,
        next: phaseNext.name,
        predecessor: phaseNext.predecessorPhaseIds.map(key => aliases.get(key)),
        requiredMilestone: phaseFirst.exitConditions.map(item => aliases.get(item.referencedMilestone.id)),
        linkedMilestones: phaseFirst.milestoneIds.map(key => aliases.get(key)),
      },
      milestonePhase: aliases.get(readBack.milestones[0]?.phaseId),
      taskCount: readBack.progress.tasks.total,
      taskAttribution: rootTask.attributions.map(item => [item.goal, item.phase, item.milestone].map(ref => aliases.get(ref.id))),
      taskChildren: rootTask.subtasks.map(item => aliases.get(item.task.id)),
      taskDependencies: rootTask.predecessors.map(item => aliases.get(item.task.id)),
    }

    const goalPath = `/api/goals/${goalId}`
    const current = () => service.data<Goal>(goalPath, { channel: 'MCP' })
    const ordinary = await turn([
      invocation('update_goal', { goalId, baseVersion: readBack.goal.version, description: '整理验收步骤' }),
      '调用 create_phase：goalId 同上，baseVersion 用 update_goal 返回的最新目标版本，name 为「复核」，不传前驱。',
      '调用 update_phase：phaseId 和 baseVersion 用新建阶段返回值，name 改为「交叉复核」。',
      invocation('create_milestone', { goalId, phaseId: phaseNext.phaseId, name: '完成清单', expectedDate: '2026-03-22' }),
      '调用 update_milestone：milestoneId 和 baseVersion 用刚新建的里程碑返回值，name 改为「完成审核清单」。',
    ].join('\n'))
    const adjusted = await current()
    const reviewPhase = adjusted.phases.find(phase => phase.name === '交叉复核')!
    const checklist = adjusted.milestones.find(item => item.name === '完成审核清单')!
    const proposals = await turn([
      invocation('change_goal_route', { goalId, baseVersion: adjusted.goal.version, edits: [
        { kind: 'ADD_PRECEDENCE', addPrecedence: {
          predecessor: { phaseId: reviewPhase.phaseId }, successor: { phaseId: phaseNext.phaseId },
        } },
      ], aiNote: '先交叉复核再提交' }),
      invocation('switch_phase', { goalId, baseVersion: adjusted.goal.version, completePhaseIds: [],
        startPhaseIds: [reviewPhase.phaseId], aiNote: '启动独立复核阶段' }) +
        '，另将 change_goal_route 返回的 pendingChangeId 用作 supersedesPendingChangeId。',
      invocation('update_milestone', { milestoneId: checklist.milestoneId, baseVersion: checklist.version,
        expectedDate: '2026-03-25', aiNote: '为审核补充时间' }),
      invocation('pause_goal', { goalId, baseVersion: adjusted.goal.version, aiNote: '等待评审' }) +
        '，另将 switch_phase 返回的 pendingChangeId 用作 supersedesPendingChangeId。',
      invocation('pause_milestone', { milestoneId: checklist.milestoneId, baseVersion: checklist.version, aiNote: '等待清单评审' }) +
        '，另将本轮 update_milestone 返回的 pendingChangeId 用作 supersedesPendingChangeId。',
    ].join('\n'))

    async function confirm(result: unknown) {
      const { pendingChange } = result as Proposal
      const received = await service.data<{ status: string; changeType: string }>(
        `/api/pending-changes/${pendingChange.pendingChangeId}/confirm`, { method: 'POST' },
      )
      return { changeType: received.changeType, status: received.status }
    }

    const superseded = await Promise.all(proposals.slice(0, 3).map(async ({ result }) => {
      const id = (result as Proposal).pendingChange.pendingChangeId
      const { changeType, status } = await service.data<{ changeType: string; status: string }>(`/api/pending-changes/${id}`)
      return { changeType, status }
    }))
    const overlay = [await confirm(proposals[3]?.result), await confirm(proposals[4]?.result)]
    const paused = await current()
    const pausedMilestone = paused.milestones.find(item => item.milestoneId === checklist.milestoneId)!
    const resumedCalls = await turn([
      invocation('resume_goal', { goalId, baseVersion: paused.goal.version, aiNote: '已完成评审' }),
      invocation('resume_milestone', { milestoneId: pausedMilestone.milestoneId, baseVersion: pausedMilestone.version,
        aiNote: '已完成清单评审' }),
    ].join('\n'))
    overlay.push(await confirm(resumedCalls[0]?.result), await confirm(resumedCalls[1]?.result))
    const resumed = await current()
    const resumedMilestone = resumed.milestones.find(item => item.milestoneId === checklist.milestoneId)!
    const finalRead = await turn([
      invocation('cancel_goal', { goalId, baseVersion: resumed.goal.version, aiNote: '评估取消提议' }),
      invocation('cancel_milestone', { milestoneId: resumedMilestone.milestoneId, baseVersion: resumedMilestone.version,
        aiNote: '评估取消清单提议' }),
      invocation('get_goal_detail', { goalId }),
    ].join('\n'))

    const persisted = finalRead[2]?.result as Goal
    const persistedPhase = persisted.phases.find(phase => phase.phaseId === reviewPhase.phaseId)
    const persistedMilestone = persisted.milestones.find(item => item.milestoneId === checklist.milestoneId)
    const projection = {
      calls,
      structure,
      ordinaryWriteCount: ordinary.length,
      edits: {
        goalDescription: persisted.goal.description,
        phase: [persistedPhase?.name, persistedPhase?.status],
        milestone: [persistedMilestone?.name, persistedMilestone?.expectedDate],
      },
      superseded,
      overlay,
      lifecycle: {
        paused: [paused.goal.status, pausedMilestone.status],
        resumed: [resumed.goal.status, resumedMilestone.status],
        final: [persisted.goal.status, persisted.milestones.find(item => item.milestoneId === checklist.milestoneId)?.status],
        pending: persisted.pendingChanges.map(item => [item.changeType, item.status]).sort(),
      },
    }
    await compareSnapshot(join(evals, 'expected', scenario + '.snap'), evidence, projection)
    console.log('Verified ' + scenario)
  } finally {
    await service.stop()
  }
})
