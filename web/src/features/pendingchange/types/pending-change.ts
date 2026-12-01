import type { PendingChangeBase } from '../../../../../local/src/protocol/pending-change.js';

export type PendingChangeStatus = PendingChangeBase['status'];
export type PendingChangeAction = PendingChangeBase['allowedActions'][number];

export type PendingChange = Omit<PendingChangeBase,
  'changeType' | 'resolvedAt' | 'resolvedBy' | 'supersededById' | 'supersedesId' | 'webPath'>;
