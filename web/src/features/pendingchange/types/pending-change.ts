export type PendingChangeStatus = 'PENDING' | 'APPLIED' | 'REJECTED' | 'INVALIDATED' | 'SUPERSEDED';
export type PendingChangeAction = 'CONFIRM' | 'REJECT' | 'REVALIDATE';

export interface PendingChange {
  pendingChangeId: string;
  status: PendingChangeStatus;
  target: { type: 'GOAL' | 'MILESTONE' | 'TASK' | 'RULE'; id: string | null; name: string | null; deleted: boolean };
  goalId: string | null;
  aiNote: string | null;
  proposedBy: { channel: 'WEB' | 'MCP' | 'SYSTEM'; clientLabel: string | null; changedAt: string };
  possiblyStale: boolean;
  invalidReason: string | null;
  rejectReason: string | null;
  allowedActions: PendingChangeAction[];
  blockedActions: { action: PendingChangeAction; reason: 'GOAL_NOT_ACTIVE' | 'EVIDENCE_MISSING' }[];
}
