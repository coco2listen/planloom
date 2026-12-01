import type { PendingChange } from '../../pendingchange/types/pending-change';
import type { MilestonePostpone, PhaseSwitchBase, RouteChangeBase } from '../../../../../local/src/protocol/goal-proposals.js';
import type { LifecycleProposal } from './lifecycle';

type RouteEdit = RouteChangeBase['edits'][number];
export interface RouteEditPreview extends Omit<RouteEdit, 'kind'> {
  kind: 'ADD_PHASE' | 'CANCEL_PHASE' | 'ADD_PRECEDENCE' | 'REMOVE_PRECEDENCE'
    | 'REPLACE_PHASE_EXIT_CONDITIONS' | 'REPLACE_MILESTONE_CONDITIONS' | 'MOVE_MILESTONE';
}

type RouteChange = Omit<RouteChangeBase, 'edits' | 'resultingRoute'> & {
  edits: RouteEditPreview[];
  resultingRoute: Omit<RouteChangeBase['resultingRoute'][number], 'status'>[];
};

type CompletedPhase = PhaseSwitchBase['complete'][number];
type PhaseSwitch = Pick<PhaseSwitchBase, 'previewBasis' | 'start'> & {
  complete: (Omit<CompletedPhase, 'exitConditions'> & {
    exitConditions: Omit<CompletedPhase['exitConditions'][number], 'hasEvidence'>[];
  })[];
};

export type GoalPendingChange = PendingChange & (
  | LifecycleProposal
  | { changeType: 'MILESTONE_POSTPONE'; milestonePostpone: MilestonePostpone }
  | { changeType: 'PHASE_SWITCH'; phaseSwitch: PhaseSwitch }
  | { changeType: 'ROUTE_CHANGE'; routeChange: RouteChange }
);
