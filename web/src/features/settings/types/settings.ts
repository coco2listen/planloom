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
  configuration: BusinessDayConfigVO;
  currentBusinessDay: BusinessDayIntervalVO;
  nextBusinessDay: BusinessDayIntervalVO;
}

export interface UpdateBusinessDaySettingsDTO {
  boundaryTime: string;
  zoneId: string;
}
