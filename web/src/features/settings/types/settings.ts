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
  runningTimerRevision?: string;
  pendingGoalChangeCount: number;
  pendingTaskChangeCount: number;
  pendingRuleChangeCount: number;
}

export interface TimeZoneListVO {
  items: { zoneId: string; offsetMinutes: number; displayName: string }[];
  total: number;
}

interface BusinessDayConfigVO {
  boundaryTime: string;
  zoneId: string;
  zoneDisplayName: string;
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
  lastSaved: BusinessDayConfigVO;
  currentBusinessDay: BusinessDayIntervalVO;
  nextBusinessDay: BusinessDayIntervalVO;
  version: number;
  allowedActions: 'CHANGE'[];
  blockedActions: [];
}

export interface UpdateBusinessDaySettingsDTO {
  boundaryTime: string;
  zoneId: string;
  baseVersion: number;
}

export interface BusinessDaySettingsOutcomeVO {
  outcome: 'IMMEDIATE' | 'SCHEDULED' | 'CANCELLED';
  effectiveFromDate: string;
}
