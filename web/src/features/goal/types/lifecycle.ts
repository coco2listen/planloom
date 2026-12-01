import type { Reference } from './goal';
import type { GoalImpactBase, MilestoneImpactBase } from '../../../../../local/src/protocol/goal-proposals.js';

export const lifecycleActions = { PAUSE: '暂停', RESUME: '恢复', CANCEL: '取消' } as const;

export const goalPendingChangeLabels = {
  MILESTONE_POSTPONE: '里程碑延期', ROUTE_CHANGE: '重大路线变更', PHASE_SWITCH: '阶段切换',
  GOAL_PAUSE: '暂停目标', GOAL_RESUME: '恢复目标', GOAL_CANCEL: '取消目标',
  MILESTONE_PAUSE: '暂停里程碑', MILESTONE_RESUME: '恢复里程碑', MILESTONE_CANCEL: '取消里程碑',
} as const;

export type LifecycleAction = keyof typeof lifecycleActions;
export type ArchiveAction = 'ARCHIVE' | 'UNARCHIVE';
export type CompletionAction = 'COMPLETE' | 'UNDO_COMPLETION';

export interface GoalCompletionPreview {
  previewBasis: string;
  openMilestones: Reference[];
  activePhases: Reference[];
  todoTasks: Reference[];
}

export interface LifecycleTarget {
  kind: 'goal' | 'milestone';
  id: string;
  name: string;
  version: number;
}

type Invalidation = NonNullable<GoalImpactBase['pendingChangeInvalidations']>[number];
type PendingChangeInvalidation = Omit<Invalidation, 'changeType'> & { changeType: keyof typeof goalPendingChangeLabels };

export interface GoalStatusImpact extends Omit<GoalImpactBase, 'pendingChangeInvalidations'> {
  pendingChangeInvalidations?: PendingChangeInvalidation[];
}

export interface MilestoneStatusImpact extends Omit<MilestoneImpactBase, 'pendingChangeInvalidations'> {
  pendingChangeInvalidations?: PendingChangeInvalidation[];
}

export type LifecycleImpact = GoalStatusImpact | MilestoneStatusImpact;

export type LifecycleProposal =
  | { changeType: 'GOAL_PAUSE'; goalPause: GoalStatusImpact }
  | { changeType: 'GOAL_RESUME'; goalResume: GoalStatusImpact }
  | { changeType: 'GOAL_CANCEL'; goalCancel: GoalStatusImpact }
  | { changeType: 'MILESTONE_PAUSE'; milestonePause: MilestoneStatusImpact }
  | { changeType: 'MILESTONE_RESUME'; milestoneResume: MilestoneStatusImpact }
  | { changeType: 'MILESTONE_CANCEL'; milestoneCancel: MilestoneStatusImpact };
