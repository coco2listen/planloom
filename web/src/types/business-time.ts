export interface LocalDateTimeDTO {
  local: string;
  offsetMinutes?: number | null;
}

export interface TimeRange {
  startAt: string;
  endAt: string;
}
