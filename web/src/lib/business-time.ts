import { tzOffset } from '@date-fns/tz';
import type { LocalDateTimeDTO, TimeRange } from '../types/business-time';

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

const localFormatters = new Map<string, Intl.DateTimeFormat>();

export function formatLocal(instant: string, zone: string) {
  let formatter = localFormatters.get(zone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('sv-SE', {
      timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    });
    localFormatters.set(zone, formatter);
  }
  return formatter.format(new Date(instant)).replace(' ', 'T');
}

export function displayBusinessTime(instant: string, zone: string) {
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: zone, month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(new Date(instant));
}

export function displayTime(instant: string, zone: string) {
  return formatLocal(instant, zone).slice(11);
}

export function displayRange(range: TimeRange, zone: string) {
  return `${displayTime(range.startAt, zone)}–${displayTime(range.endAt, zone)}`;
}

export function displayTimelineRange(range: TimeRange, zone: string) {
  const start = formatLocal(range.startAt, zone);
  const end = formatLocal(range.endAt, zone);
  return `${start.slice(11)}–${start.slice(0, 10) === end.slice(0, 10) ? '' : '次日 '}${end.slice(11)}`;
}

export function displayDuration(seconds: number | null) {
  if (seconds == null) return '未记录耗时';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return [hours ? `${hours} 小时` : '', minutes ? `${minutes} 分钟` : '', seconds < 60 ? `${seconds} 秒` : ''].filter(Boolean).join(' ');
}
