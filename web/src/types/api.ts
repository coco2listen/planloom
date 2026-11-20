export interface Result<T> {
  code: 'SUCCESS' | 'PENDING_CHANGE_CREATED';
  message: string;
  data: T;
}

export interface ApiResponse<T> {
  data: Result<T>;
  status: number;
  headers: Headers;
}

export interface Problem {
  type: string;
  title: string;
  status: number;
  code: string;
  detail?: string;
  fieldErrors?: { field: string; message: string }[];
  versionConflict?: {
    currentVersion: number;
    operation: 'MODIFY' | 'DELETE';
    fields: {
      field: string;
      currentValue: unknown;
      proposedValue?: unknown;
      lastChange?: { clientLabel?: string | null; channel: 'WEB' | 'MCP' | 'SYSTEM'; changedAt: string };
    }[];
  };
  segmentConflicts?: {
    segmentId: string;
    state: 'RUNNING' | 'ENDED';
    ownerType: 'PLAN_ITEM' | 'UNPLANNED_ACTIVITY';
    ownerId: string;
    ownerName: string;
    businessDate: string;
    startedAt: string;
    endedAt?: string;
  }[];
  coverageIssues?: CoverageIssueVO[];
  activityTagReferences?: {
    weekTemplateSlotCount: number;
    pendingTemplateSlotCount: number;
    exceptionDates: string[];
  };
}

export interface CoverageIssueVO {
  kind: 'GAP' | 'OVERLAP';
  weekday?: number;
  businessDate?: string;
  start: string;
  end: string;
}
