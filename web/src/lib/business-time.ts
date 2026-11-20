import { tzOffset } from '@date-fns/tz';
import type { LocalDateTimeDTO } from '../types/business-time';

const minute = 60_000;

export function localPointForInstant(localTime: string, instant: string): LocalDateTimeDTO {
  const local = localTime.slice(0, 16);
  const wallMinute = Date.parse(local + ':00Z') / minute;
  const instantMinute = Math.floor(Date.parse(instant) / minute);
  return { local, offsetMinutes: wallMinute - instantMinute };
}

export function possibleOffsets(local: string, zone: string): number[] {
  const wallTime = Date.parse(local + ':00Z');
  if (!Number.isFinite(wallTime)) return [];
  const at = (instant: number) => tzOffset(zone, new Date(instant));

  // 在重复时刻两侧取偏移，再用推算出的实际时刻复核每个候选。
  const day = 24 * 60 * minute;
  const candidates = new Set([at(wallTime - day), at(wallTime), at(wallTime + day)]);
  return [...candidates]
    .filter(offset => Number.isInteger(offset) && at(wallTime - offset * minute) === offset)
    .sort((a, b) => b - a);
}

export function formatUtcOffset(minutes: number): string {
  const absolute = Math.abs(minutes);
  const hours = String(Math.floor(absolute / 60)).padStart(2, '0');
  const rest = String(absolute % 60).padStart(2, '0');
  return `UTC${minutes < 0 ? '−' : '+'}${hours}:${rest}`;
}
