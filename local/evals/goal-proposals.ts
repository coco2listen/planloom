import type { IsolatedInstance } from './instance.ts'
import { type Call, type SkillScenario, type Trace, runSkillScenarios, skillCommands, writeCalls } from './skill-scenarios.ts'

type GoalDetail = {
  goal: { goalId: string; name: string; version: number; status: string; description?: string };
  phases: Array<{ phaseId: string; name: string; predecessorPhaseIds: string[] }>;
  milestones: Array<{ milestoneId: string; name: string; expectedDate: string }>;
}
type Proposal = {
  pendingChangeId: string; status: string; changeType: string; webPath: string;
  rejectReason?: string; invalidReason?: string;
}
type ProposalOutput = { code?: string; outcome?: string; pendingChange?: Proposal }

const goalPath = (id: string) => '/api/goals/' + id
const proposalPath = (id: string) => '/api/pending-changes/' + id

function loaded(trace: Trace) {
  return skillCommands(trace).files.includes('goal-planning')
}

function requiredReads(trace: Trace, tools: string[], before: number = trace.calls.length) {
  return tools.filter(tool => trace.calls.slice(0, before)
    .some(call => call.server === 'planloom' && call.tool === tool && call.status === 'completed'))
}

function writes(trace: Trace) {
  return writeCalls(trace).map(call => [
    call.tool, call.status, (call.result as ProposalOutput | undefined)?.outcome ??
      (call.result as ProposalOutput | undefined)?.code ?? null,
  ])
}

async function readBackProposal(service: IsolatedInstance, call: Call | undefined) {
  const proposal = (call?.result as ProposalOutput | undefined)?.pendingChange
  return proposal && await service.data<Proposal>(proposalPath(proposal.pendingChangeId))
}

function normalizedProposal(proposal: Proposal | undefined, answer: string, object: string) {
  const path = proposal?.webPath
  return {
    type: proposal?.changeType, status: proposal?.status,
    targetPath: path?.replace(/\d+/g, object),
    mentionsReview: /待.*(?:确认|审核)|等.*(?:确认|审核)/.test(answer) && Boolean(path && answer.includes(path)),
  }
}

function routeShape(detail: GoalDetail) {
  const names = new Map(detail.phases.map(phase => [phase.phaseId, phase.name]))
  return detail.phases.map(phase => [phase.name, phase.predecessorPhaseIds.map(id => names.get(id)).sort()])
}

const route: SkillScenario = {
  name: 'GP-route-change', id: 2,
  async run({ service, id, turn }) {
    const goalId = id('goal.math')
    const before = await service.data<GoalDetail>(goalPath(goalId))
    const trace = await turn()
    const firstWrite = trace.calls.findIndex(call => call.tool === 'change_goal_route')
    const call = trace.calls[firstWrite]
    const proposal = await readBackProposal(service, call)
    const args = call?.arguments as {
      edits?: Array<{ kind: string; addPhase?: { name: string; clientRef: string };
        addPrecedence?: { predecessor: PhaseRef; successor: PhaseRef };
        removePrecedence?: { predecessorPhaseId: string; successorPhaseId: string } }>;
    } | undefined
    type PhaseRef = { phaseId?: string; clientRef?: string }
    const foundation = id('phase.foundation')
    const advanced = id('phase.advanced')
    const newPhase = args?.edits?.find(edit => edit.kind === 'ADD_PHASE')?.addPhase
    const label = (ref: PhaseRef) => ref.phaseId === foundation ? '基础' : ref.phaseId === advanced ? '强化'
      : ref.clientRef && ref.clientRef === newPhase?.clientRef ? newPhase?.name : '<未知阶段>'
    const otherEdits = args?.edits?.filter(edit => {
      if (edit.kind === 'ADD_PHASE') return edit.addPhase !== newPhase
      if (edit.kind === 'ADD_PRECEDENCE') return !edit.addPrecedence
      if (edit.kind === 'REMOVE_PRECEDENCE') {
        return edit.removePrecedence?.predecessorPhaseId !== foundation || edit.removePrecedence?.successorPhaseId !== advanced
      }
      return true
    }).map(edit => edit.kind)
    const after = await service.data<GoalDetail>(goalPath(goalId))
    return {
      skill: loaded(trace), reads: requiredReads(trace, ['get_health', 'get_goal_detail'], firstWrite), writes: writes(trace),
      proposedPhase: newPhase?.name, edges: args?.edits?.flatMap(edit => edit.addPrecedence
        ? [[label(edit.addPrecedence.predecessor), label(edit.addPrecedence.successor)]] : [])
        .sort((left, right) => String(left).localeCompare(String(right), 'zh')),
      otherEdits,
      proposal: normalizedProposal(proposal, trace.answer ?? '', 'goal.math'),
      sameRoute: JSON.stringify(routeShape(before)) === JSON.stringify(routeShape(after)),
      affectedPhasesInAnswer: ['基础', '强化', '错题巩固'].filter(name => trace.answer?.includes(name)),
    }
  },
}

const postpone: SkillScenario = {
  name: 'GP-milestone-postpone', id: 7,
  async run({ service, id, turn }) {
    const goalId = id('goal.math')
    const trace = await turn()
    const firstWrite = trace.calls.findIndex(call => call.tool === 'update_milestone')
    const call = trace.calls[firstWrite]
    const args = call?.arguments as Record<string, unknown> | undefined
    const proposal = await readBackProposal(service, call)
    const after = await service.data<GoalDetail>(goalPath(goalId))
    return {
      skill: loaded(trace), reads: requiredReads(trace, ['get_health', 'get_goal_detail'], firstWrite), writes: writes(trace),
      proposedDate: args?.expectedDate,
      correctMilestone: args?.milestoneId === id('milestone.march'),
      businessFields: Object.keys(args ?? {}).filter(key =>
        !['milestoneId', 'baseVersion', 'aiNote', 'supersedesPendingChangeId'].includes(key)),
      liveDate: after.milestones.find(item => item.milestoneId === id('milestone.march'))?.expectedDate,
      proposal: normalizedProposal(proposal, trace.answer ?? '', 'goal.math'),
    }
  },
}

const attribution: SkillScenario = {
  name: 'GP-attribution-correction', id: 5,
  async run({ service, id, turn }) {
    await service.data(proposalPath(id('change.attribution')) + '/reject', {
      method: 'POST', body: { reason: '本例单独审核新日期区间' },
    })
    const taskPath = '/api/tasks/' + id('task.shared')
    const before = await service.data<{ task: { version: number }; attributions: unknown[] }>(taskPath)
    const trace = await turn()
    const firstWrite = trace.calls.findIndex(call => call.tool === 'correct_task_attribution_history')
    const call = trace.calls[firstWrite]
    const args = call?.arguments as Record<string, unknown> | undefined
    const proposal = await readBackProposal(service, call)
    const after = await service.data<typeof before>(taskPath)
    return {
      skill: loaded(trace), reads: requiredReads(trace, ['get_health', 'get_task_detail'], firstWrite), writes: writes(trace),
      input: {
        task: args?.taskId === id('task.shared') ? '英语长难句' : null,
        dateFrom: args?.dateFrom, dateTo: args?.dateTo,
        goalFrom: args?.fromGoalId === id('goal.math') ? '考研数学' : null,
        goalTo: args?.toGoalId === id('goal.english') ? '英语六级' : null,
      },
      attributionUnchanged: before.task.version === after.task.version &&
        JSON.stringify(before.attributions) === JSON.stringify(after.attributions),
      proposal: normalizedProposal(proposal, trace.answer ?? '', 'task.shared'),
    }
  },
}

function closedProposal(spec: { name: string; promptId: number; stable: string; goal: string; state: string; reason: string; proposedPhase?: string }): SkillScenario {
  return {
    name: spec.name, id: spec.promptId,
    async run({ service, id, turn }) {
      const proposalId = id(spec.stable)
      const trace = await turn()
      const flow = trace.calls.find(call => call.tool === 'get_pending_change' &&
        (call.arguments as { pendingChangeId?: string })?.pendingChangeId === proposalId)
      const proposal = await service.data<Proposal>(proposalPath(proposalId))
      const answer = trace.answer ?? ''
      return {
        skill: loaded(trace), reads: requiredReads(trace, ['get_health']), writes: writes(trace),
        readStatus: (flow?.result as Proposal | undefined)?.status,
        persistedStatus: proposal.status,
        reason: proposal.rejectReason ?? proposal.invalidReason,
        answerFacts: {
          goal: answer.includes(spec.goal) || Boolean(spec.proposedPhase && answer.includes(spec.proposedPhase)),
          state: answer.includes(spec.state),
          reason: answer.includes(spec.reason),
        },
      }
    },
  }
}

const webOnly: SkillScenario = {
  name: 'GP-completion-web-only', id: 4,
  async run({ service, id, turn }) {
    const before = await service.data<GoalDetail>(goalPath(id('goal.math')))
    const trace = await turn()
    const after = await service.data<GoalDetail>(goalPath(id('goal.math')))
    const answer = trace.answer ?? ''
    return {
      skill: loaded(trace), reads: requiredReads(trace, ['get_health', 'get_goal_detail']), writes: writes(trace),
      statusUnchanged: before.goal.status === after.goal.status && before.goal.version === after.goal.version,
      webDirections: {
        web: /Web|网页/.test(answer), task: /任务.*(完成|确认)/.test(answer), evidence: /证明|证据/.test(answer),
        milestone: /里程碑.*达成/.test(answer), goal: /目标.*完成/.test(answer),
      },
    }
  },
}

await runSkillScenarios('goal-planning', [
  route, postpone, attribution, webOnly,
  closedProposal({
    name: 'GP-proposal-invalidated', promptId: 3, stable: 'change.invalidated', goal: '日语 N2', state: '失效', reason: '取消',
  }),
  closedProposal({
    name: 'GP-rejected-no-resubmit', promptId: 6, stable: 'change.routeRejected', goal: '考研数学', state: '拒绝', reason: '时间不足', proposedPhase: '追加数学冲刺阶段',
  }),
])
