import type { z } from 'zod/v4'
import type { KnownFields } from '../src/protocol/primitives.ts'
import type { createdGoalResponse, goalDetailResponse } from '../src/mcp/goal-responses.ts'

type CurrentGoal = KnownFields<z.output<typeof goalDetailResponse>>
type CurrentCreated = KnownFields<z.output<typeof createdGoalResponse>>
type Ref = { id: string; name: string | null; type: string; deleted: boolean }
type Condition = { content: string; referencedMilestone: Ref | null }

export type LegacyGoal = Omit<CurrentGoal, 'phases'> & {
  phases: (CurrentGoal['phases'][number] & { milestoneIds: string[]; exitConditions: Condition[] })[]
  milestones: { milestoneId: string; name: string; phaseId: string | null; conditions: Condition[] }[]
  recentHistory: LegacyHistory['items']
}
export type LegacyCreatedGoal = Omit<CurrentCreated, 'goal' | 'idMappings'> & {
  goal: LegacyGoal
  idMappings: (Omit<CurrentCreated['idMappings'][number], 'type'> & { type: 'PHASE' | 'TASK' | 'MILESTONE' })[]
}
export type LegacyHistory = {
  nextCursor: string | null
  items: {
    channel: string
    operationType: string
    subject: Ref
    changes: { field: string }[]
    viaPendingChange: { changeType: string; proposedChannel: string } | null
    proposal: { changeType: string; status: string } | null
  }[]
}
export type LegacyRouteProposal = {
  webPath: string
  pendingChangeId: string
  changeType: string
  status: string
}
