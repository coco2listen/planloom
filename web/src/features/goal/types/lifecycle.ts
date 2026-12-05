export const lifecycleActions = { PAUSE: '暂停', RESUME: '恢复', CANCEL: '取消' } as const;

export type LifecycleAction = keyof typeof lifecycleActions;
export type ArchiveAction = 'ARCHIVE' | 'UNARCHIVE';
export type CompletionAction = 'COMPLETE' | 'UNDO_COMPLETION';

export interface LifecycleTarget {
  kind: 'goal' | 'milestone';
  id: string;
  name: string;
  version: number;
}
