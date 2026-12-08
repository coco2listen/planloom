import type { SchedulingConflictVO } from '../features/dayplan/types/dayplan';
import type { DependencyLock, TaskPredecessor } from '../features/task/types/task';

export interface Result<T> {
  code: 'SUCCESS';
  message: string;
  data: T;
}

export interface ApiResponse<T> {
  data: Result<T>;
  status: number;
  headers: Headers;
}

export type LastChange = { clientLabel?: string | null; channel: 'WEB' | 'MCP' | 'SYSTEM'; changedAt: string };

export interface Problem {
  type: string;
  title: string;
  status: number;
  code: string;
  detail?: string;
  affectedDates?: string[];
  fieldErrors?: { field: string; message: string }[];
  schedulingConflicts?: SchedulingConflictVO[];
  executionDependencies?: TaskPredecessor[]; dependencyLock?: DependencyLock;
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
    templateSlotCount: number;
    exceptionDates: string[];
  };
}

export interface CoverageIssueVO {
  kind: 'GAP' | 'OVERLAP' | 'ZERO_LENGTH' | 'OUTSIDE_DAY';
  businessDate?: string;
  start: string;
  end: string;
}
