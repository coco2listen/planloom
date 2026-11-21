import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useNavigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import type { TimeRange } from '../../../types/business-time';
import type { BusinessDayVO, ScheduleTrackSegmentVO } from '../types/dayplan';
import { useGetBusinessDaySettings } from '../../settings/api/settings';
import { BusinessDatePicker } from '../../../components/common/BusinessDatePicker';
import { DaySidebar } from './DaySidebar';
import './day.css';

export function formatLocal(instant: string, zone: string) {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(new Date(instant));
  return parts.replace(' ', 'T');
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

export function displayDuration(seconds: number | null) {
  if (seconds == null) return '未记录耗时';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return [hours ? `${hours} 小时` : '', minutes ? `${minutes} 分钟` : '', seconds < 60 ? `${seconds} 秒` : ''].filter(Boolean).join(' ');
}

function shiftDate(date: string, days: number) {
  const value = new Date(date + 'T12:00:00Z');
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function DateBar({ day, badge, badgeTone, badgesAfter, summary, controls, compactPicker, review }: {
  day: BusinessDayVO;
  badge?: string;
  badgeTone?: string;
  badgesAfter?: ReactNode;
  summary: ReactNode;
  controls?: ReactNode;
  compactPicker?: boolean;
  review?: boolean;
}) {
  const navigate = useNavigate();
  const date = day.businessDate;
  const businessSettings = useGetBusinessDaySettings();
  const today = day.relation === 'TODAY' ? date : businessSettings.data?.data.data.currentBusinessDay.businessDate;
  function go(next: string) {
    if (next) void navigate({ to: review ? '/day/$date/review' : '/day/$date', params: { date: next } });
  }
  const [year, month, number] = date.split('-');
  const weekday = new Intl.DateTimeFormat('zh-CN', { weekday: 'long', timeZone: 'UTC' }).format(new Date(date + 'T12:00:00Z'));
  return <header className="day-date">
    <div className="muted day-caption">{year} 年 {Number(month)} 月</div>
    <div className="day-row">
      <h1>{Number(number)}日 <small>{weekday}</small></h1>
      {badge && <span className="day-badge" data-tone={badgeTone}>{badge}</span>}
      {badgesAfter}
      <nav className="day-actions" aria-label="日期导航">
        <button className="button-secondary day-icon" aria-label="前一天" onClick={() => go(shiftDate(date, -1))}><ChevronLeft aria-hidden size={16} /></button>
        <button className="button-secondary day-icon" aria-label="后一天" onClick={() => go(shiftDate(date, 1))}><ChevronRight aria-hidden size={16} /></button>
        <button className={day.relation === 'TODAY' ? 'day-today' : 'button-secondary'} onClick={() => review && today ? go(today) : void navigate({ to: '/day' })}>今天</button>
        <BusinessDatePicker iconOnly={compactPicker} label="选择日期" value={date} today={today} onChange={go} />
      </nav>
      <div className="day-actions day-header-controls">{controls}</div>
    </div>
    <div className="day-summary muted">{summary}</div>
  </header>;
}

export function Timeline({ day, slots, items, activeId, select, formalLayout }: {
  day: BusinessDayVO;
  slots: ScheduleTrackSegmentVO[];
  items: { planItemId: string; title: string; timeRange: TimeRange; activityTag: { colorKey?: string | null; builtinCode?: string | null } }[];
  activeId?: string;
  select: (id: string) => void;
  formalLayout?: boolean;
}) {
  const origin = Date.parse(day.startAt);
  const hours = (Date.parse(day.endAt) - origin) / 3_600_000;
  const pixelsPerHour = formalLayout ? 608 / 24 : 25;
  const tickOffsets = Array.from({ length: Math.ceil(hours / 4) }, (_, i) => i * 4);
  if (formalLayout) tickOffsets.push(hours);
  const nextMidnight = (24 - Number(displayTime(day.startAt, day.zoneId).slice(0, 2))) % 24;
  const isWholeClockDay = hours === 24 && displayTime(day.startAt, day.zoneId).endsWith(':00');
  const midnightOffset = isWholeClockDay && nextMidnight > 0 ? nextMidnight : null;
  if (formalLayout && midnightOffset != null && !tickOffsets.includes(midnightOffset)) tickOffsets.push(midnightOffset);
  function position(range: TimeRange) {
    const top = Math.max(0, (Date.parse(range.startAt) - origin) / 3_600_000);
    const bottom = Math.min(hours, (Date.parse(range.endAt) - origin) / 3_600_000);
    if (formalLayout) {
      const firstPixel = Math.round(top * pixelsPerHour);
      const lastPixel = Math.round(bottom * pixelsPerHour);
      return { top: firstPixel + 1, height: Math.max(2, lastPixel - firstPixel - 2) };
    }
    return { top: `${top / hours * 100}%`, height: `${Math.max(0, bottom - top) / hours * 100}%` };
  }
  return <DaySidebar className="panel day-timeline" label="业务日期时间轴">
    <div className="day-track-label muted"><span>时间</span><span>活动</span><span>{formalLayout ? '任务' : '计划'}</span></div>
    <div className="day-track" style={{ height: hours * pixelsPerHour }}>
      {tickOffsets.map(offset => {
        const instant = new Date(origin + offset * 3_600_000).toISOString();
        return <span className="day-hour muted" key={instant}
          style={{ top: formalLayout ? Math.round(offset * pixelsPerHour) : `${offset / hours * 100}%` }}>
          {displayTime(instant, day.zoneId)}{formalLayout && offset === midnightOffset && <span>次日</span>}
        </span>;
      })}
      {formalLayout && !day.scheduleConfigured && <span className="day-slot-unconfigured muted">未配置</span>}
      {slots.map((slot) => {
        const { timeRange, activityTag, activityName, fixedOccupation } = slot;
        const title = activityName ?? activityTag.name;
        const duration = (Date.parse(timeRange.endAt) - Date.parse(timeRange.startAt)) / 3_600_000;
        const box = position(timeRange);
        const tooltip = formalLayout
          ? `${displayRange(timeRange, day.zoneId)} ${title}${fixedOccupation ? ' · 固定占用' : ''}` : title;
        return <div key={timeRange.startAt} className="day-slot" data-fixed={fixedOccupation || undefined}
          data-tone={(activityTag.colorKey ?? activityTag.builtinCode)?.toLowerCase()} style={box} title={tooltip}>
          {(!formalLayout || duration * pixelsPerHour >= 20) && title}
        </div>;
      })}
      {items.map((item) => <button key={item.planItemId} aria-label={`定位到${item.title}`} title={item.title}
        className="day-track-item" data-tone={(item.activityTag.colorKey ?? item.activityTag.builtinCode)?.toLowerCase()} aria-pressed={activeId === item.planItemId}
        style={position(item.timeRange)} onClick={() => select(item.planItemId)} />)}
    </div>
  </DaySidebar>;
}
