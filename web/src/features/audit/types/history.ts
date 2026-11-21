export type HistoryEntityType = 'GOAL' | 'TASK' | 'RULE';

export interface HistoryReference {
  type: string;
  id: string;
  name: string | null;
  deleted: boolean;
}

type Channel = 'WEB' | 'MCP' | 'SYSTEM';

export type HistoryFieldValue =
  | { type: 'TEXT'; text: string }
  | { type: 'INTEGER'; integer: number }
  | { type: 'BOOLEAN'; boolean: boolean }
  | { type: 'DATE'; date: string }
  | { type: 'INSTANT'; instant: string }
  | { type: 'ENUM'; enumValue: string }
  | { type: 'TIME_RANGE'; timeRange: { start: string; end: string } }
  | { type: 'DISPOSITION'; disposition: { kind: string } }
  | { type: 'REFERENCE'; reference: HistoryReference }
  | { type: 'REFERENCE_LIST'; references: HistoryReference[] }
  | { type: 'DEPENDENCY_LIST'; dependencies: { task: HistoryReference; unmetReason: string | null }[] }
  | { type: 'ROUTE'; route: { phases: HistoryReference[]; precedences: { predecessor: HistoryReference; successor: HistoryReference }[] } }
  | { type: 'RULE_SCOPE'; ruleScope: { goals: HistoryReference[]; dateFrom: string | null; dateTo: string | null } }
  | { type: 'EVIDENCE'; evidence: { evidence: HistoryReference; content: string; linkUrl: string | null; localPath: string | null; task: HistoryReference | null } }
  | { type: 'SCHEDULE_SLOTS'; slots: { startLocal: string; endLocal: string; activityTag: HistoryReference }[] }
  | { type: 'ATTRIBUTION_CORRECTION'; attributionCorrection: { task: HistoryReference; dateFrom: string; dateTo: string; fromGoal: HistoryReference; toGoal: HistoryReference | null } }
  | { type: 'REVIEW_PASS'; reviewPass: { roundNo: number; completionBusinessDate: string; carrier: HistoryReference } };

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
    oldValue: HistoryFieldValue | null;
    newValue: HistoryFieldValue | null;
    contentDeleted: boolean;
  }[];
  proposal: { pendingChangeId: string; changeType: string; status: string; resolvedAt: string | null } | null;
  viaPendingChange: { pendingChangeId: string; changeType: string; proposedAt: string; proposedChannel: Channel; proposedClientLabel: string | null } | null;
  deletion: 'PERMANENT' | null;
  contentVersion: 'CURRENT' | 'SUPERSEDED' | null;
}

export interface HistoryPage {
  items: HistoryEntry[];
  total: number;
  nextCursor: string | null;
}
