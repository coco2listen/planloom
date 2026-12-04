import type { HistoryFieldValue, HistoryReference } from '../../../../../local/src/protocol/field-value.js';

export type { HistoryFieldValue, HistoryReference } from '../../../../../local/src/protocol/field-value.js';

export type HistoryEntityType = 'GOAL' | 'TASK' | 'RULE' | 'REVIEW_SEQUENCE' | 'ITEM_COLLECTION' | 'COLLECTION_ITEM';

type Channel = 'WEB' | 'MCP' | 'SYSTEM';

export interface HistoryEntry {
  operationId: string;
  operationType: string;
  occurredAt: string;
  channel: Channel;
  clientLabel: string | null;
  subject: HistoryReference;
  changes: {
    subject: HistoryReference;
    field: string;
    round?: number;
    oldValue: HistoryFieldValue | null;
    newValue: HistoryFieldValue | null;
    contentDeleted: boolean;
  }[];
  proposal: { pendingChangeId: string; changeType: string; status: string; resolvedAt: string | null } | null;
  viaPendingChange: { pendingChangeId: string; changeType: string; proposedAt: string; proposedChannel: Channel; proposedClientLabel: string | null } | null;
  deletion: 'PERMANENT' | null;
  contentVersion: 'CURRENT' | 'SUPERSEDED' | null;
  planItemCompletion?: { planItemId: string; stoppedSegmentId?: string; reviewSequenceId?: string };
}

export interface HistoryPage {
  items: HistoryEntry[];
  total: number;
  nextCursor: string | null;
}
