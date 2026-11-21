import type { GoalStatus, Reference, milestoneStatuses } from './goal';

export const lifecycleActions = { PAUSE: '暂停', RESUME: '恢复', CANCEL: '取消' } as const;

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

interface StatusImpact {
  previewBasis: string;
  tasksLosingSchedulability: Reference[];
  tasksRegainingSchedulability: Reference[];
  pendingChangesToInvalidate: Reference[];
}

export interface GoalStatusImpact extends StatusImpact {
  goal: Reference;
  fromStatus: GoalStatus;
  toStatus: GoalStatus;
  activePhases: Reference[];
  openMilestones: Reference[];
  sharedTasksStillSchedulableCount: number;
}

export interface MilestoneStatusImpact extends StatusImpact {
  milestone: Reference;
  fromStatus: keyof typeof milestoneStatuses;
  toStatus: keyof typeof milestoneStatuses;
  exitConditionsReferencing: Reference[];
}

export type LifecycleImpact = GoalStatusImpact | MilestoneStatusImpact;

export type LifecycleProposal =
  | { changeType: 'GOAL_PAUSE'; goalPause: GoalStatusImpact }
  | { changeType: 'GOAL_RESUME'; goalResume: GoalStatusImpact }
  | { changeType: 'GOAL_CANCEL'; goalCancel: GoalStatusImpact }
  | { changeType: 'MILESTONE_PAUSE'; milestonePause: MilestoneStatusImpact }
  | { changeType: 'MILESTONE_RESUME'; milestoneResume: MilestoneStatusImpact }
  | { changeType: 'MILESTONE_CANCEL'; milestoneCancel: MilestoneStatusImpact };
