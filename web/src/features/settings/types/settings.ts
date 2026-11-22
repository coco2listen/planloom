import type { LocalPath } from '../../setup/types/setup';

export type LaunchModeTarget = 'MANUAL' | 'LOGIN';
export type LaunchMode = LaunchModeTarget | 'UNRECOGNIZED' | 'UNKNOWN';

export interface RuntimeStatusVO {
  processKind: 'MANAGED' | 'UNMANAGED' | 'UNKNOWN';
  pid: number;
  serviceUrl: string;
  startedAt: string;
  lastNormalStopAt: string | null;
  lastExit: { kind: 'NORMAL' | 'ABNORMAL' | 'UNKNOWN'; exitCode?: number; terminatingSignal?: string } | null;
  launchMode: LaunchMode;
  launchModeIssue: { kind: 'UNPARSEABLE' | 'INCONSISTENT_WITH_LOADED'; configFile: LocalPath } | null;
  checkedAt: string;
}

export interface UpdateLaunchModeDTO {
  mode: LaunchModeTarget;
  expectedMode: Exclude<LaunchMode, 'UNKNOWN'>;
}

export interface AppShellVO {
  currentBusinessDate?: string;
  pendingGoalChangeCount: number;
  pendingTaskChangeCount: number;
  pendingRuleChangeCount: number;
}

export interface TimeZoneListVO {
  items: { zoneId: string; offsetMinutes: number; displayName: string }[];
  total: number;
}

interface ProposedBusinessDayConfigVO {
  boundaryTime: string;
  zoneId: string;
  zoneDisplayName: string;
}

interface BusinessDayConfigVO extends ProposedBusinessDayConfigVO {
  effectiveFromDate: string;
}

export interface BusinessDayIntervalVO {
  businessDate: string;
  startAt: string;
  endAt: string;
  durationMinutes: number;
}

export interface BusinessDaySettingsVO {
  current: BusinessDayConfigVO;
  scheduled: BusinessDayConfigVO | null;
  history: BusinessDayConfigVO[];
  currentBusinessDay: BusinessDayIntervalVO;
  nextBusinessDay: BusinessDayIntervalVO;
  allowedActions: 'CHANGE'[];
  blockedActions: { action: 'CHANGE'; reason: 'SCHEDULED_CHANGE_EXISTS' }[];
}

export type BusinessDayChangeBlockReason = 'SCHEDULED_CHANGE_EXISTS' | 'NO_CHANGE'
  | 'SCHEDULE_EXCEPTION_INVALID' | 'INVALID_INTERVAL';

export interface BusinessDayChangePreviewVO {
  current: BusinessDayConfigVO;
  proposed: ProposedBusinessDayConfigVO;
  applicable: boolean;
  effectiveFromDate: string | null;
  delay?: {
    reason: 'INITIAL_REPLACEMENT' | 'CURRENT_DAY_STARTED' | 'BUSINESS_DAY_FIXED';
    lastFixedDate?: string;
    fixedBy?: ('DRAFT' | 'FORMAL_PLAN' | 'EXECUTION_SEGMENT' | 'UNPLANNED_ACTIVITY' | 'REVIEW_PASS')[];
  };
  transitionDay: BusinessDayIntervalVO | null;
  affectedExceptions: {
    scheduleExceptionId: string;
    businessDate: string;
    valid: boolean;
    issues: {
      kind: 'ZERO_LENGTH' | 'OVERLAP' | 'GAP' | 'NOT_COVERED' | 'INVALID_OFFSET';
      start?: string;
      end?: string;
    }[];
  }[];
  blockingReasons: BusinessDayChangeBlockReason[];
  previewBasis: string;
}

export interface PreviewBusinessDayChangeDTO {
  boundaryTime: string;
  zoneId: string;
}

export interface UpdateBusinessDaySettingsDTO extends PreviewBusinessDayChangeDTO {
  previewBasis: string;
}
