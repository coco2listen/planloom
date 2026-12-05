export interface AppShellVO {
  currentBusinessDate?: string;
  runningTimerRevision?: string;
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
