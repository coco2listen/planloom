import type { SchedulingConflictVO } from '../features/dayplan/types/dayplan';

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
  affectedDates?: string[];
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
  schedulingConflicts?: SchedulingConflictVO[];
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
  actualLaunchMode?: 'MANUAL' | 'LOGIN' | 'UNRECOGNIZED' | 'UNKNOWN';
  launchModeFailure?: {
    reason: 'PERMISSION_DENIED' | 'WRITE_FAILED' | 'LAUNCHCTL_FAILED' | 'TIMEOUT';
    path?: { path: string; displayPath: string };
    actualMode: NonNullable<Problem['actualLaunchMode']>;
  };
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
