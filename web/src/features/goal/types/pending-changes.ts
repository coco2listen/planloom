import type { PendingChange } from '../../pendingchange/types/pending-change';
import type { Reference } from './goal';
import type { LifecycleProposal } from './lifecycle';

interface ConditionPair { content: string; referencedMilestone: Reference | null }

export interface RouteEditPreview {
  kind: 'ADD_PHASE' | 'CANCEL_PHASE' | 'ADD_PRECEDENCE' | 'REMOVE_PRECEDENCE'
    | 'REPLACE_PHASE_EXIT_CONDITIONS' | 'REPLACE_MILESTONE_CONDITIONS' | 'MOVE_MILESTONE';
  phase: Reference | null;
  milestone: Reference | null;
  predecessor: Reference | null;
  successor: Reference | null;
  newPhaseName: string | null;
  fromPhase: Reference | null;
  toPhase: Reference | null;
  conditionsBefore: ConditionPair[];
  conditionsAfter: ConditionPair[];
}

export type GoalPendingChange = PendingChange & (
  | LifecycleProposal
  | { changeType: 'MILESTONE_POSTPONE'; milestonePostpone: {
    previewBasis: string; milestone: Reference; fromDate: string; toDate: string | null; linkedTaskCount: number;
  } }
  | { changeType: 'PHASE_SWITCH'; phaseSwitch: {
    previewBasis: string;
    complete: { phase: Reference; missingCount: number; exitConditions: { condition: Reference; valid: boolean }[] }[];
    start: Reference[];
  } }
  | { changeType: 'ROUTE_CHANGE'; routeChange: {
    previewBasis: string;
    edits: RouteEditPreview[];
    successorImpacts: { phase: Reference; unblockedBy: Reference[]; stillWaitingFor: Reference[] }[];
    resultingRoute: { phase: Reference; predecessors: Reference[] }[];
    affectedTaskCount: number;
  } }
);
