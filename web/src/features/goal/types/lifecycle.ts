import type { Reference } from './goal';
import type { GoalImpactBase, MilestoneImpactBase } from '../../../../../local/src/protocol/goal-proposals.js';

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

export type LifecycleImpact =
  | Omit<GoalImpactBase, 'pendingChangeInvalidations' | 'pendingChangesToInvalidate'>
  | Omit<MilestoneImpactBase, 'pendingChangeInvalidations' | 'pendingChangesToInvalidate'>;
