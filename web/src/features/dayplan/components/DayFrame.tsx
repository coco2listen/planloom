import { TZDate } from '@date-fns/tz';
import { addMonths, format, formatISO, isSameMonth } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, CornerUpLeft, CornerUpRight, Info, Plus } from 'lucide-react';
import { Link, useNavigate } from '@tanstack/react-router';
import { DropdownMenu } from 'radix-ui';
import { useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import type { TimeRange } from '../../../types/business-time';
import type { BusinessDayVO, FreeSlotVO, ScheduleTrackSegmentVO } from '../types/dayplan';
import { useGetBusinessDaySettings } from '../../settings/api/settings';
import { BusinessDatePicker } from '../../../components/common/BusinessDatePicker';
import { ignoreTriggerPointerOutside } from '../../../components/common/keep-trigger-pointer';
import { Button } from '../../../components/ui/button';
import { Calendar } from '../../../components/ui/calendar';
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { DaySidebar } from './DaySidebar';
import '../../../components/common/list-filters.css';
import './day.css';
import './day-plan-header.css';

const localFormatters = new Map<string, Intl.DateTimeFormat>();
const weekdayFormatter = new Intl.DateTimeFormat('zh-CN', { weekday: 'long', timeZone: 'UTC' });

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

function shiftDate(date: string, days: number) {
  const value = new Date(date + 'T12:00:00Z');
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

type PlanActionButton = { disabled?: boolean; onClick: () => void };
type PlanActions = {
  schedule?: PlanActionButton;
  versions?: PlanActionButton & { expanded: boolean };
  draft?: { pending: boolean };
  review?: boolean;
  create?: PlanActionButton;
};

export function DateBar({ day, badge, badgeTone, badgesAfter, summary, controls, compactPicker, review, headingRef, planActions }: {
  day: BusinessDayVO;
  badge?: string;
  badgeTone?: string;
  badgesAfter?: ReactNode;
  summary?: ReactNode;
  controls?: ReactNode;
  compactPicker?: boolean;
  review?: boolean;
  headingRef?: Ref<HTMLHeadingElement>;
  planActions?: PlanActions;
}) {
  const navigate = useNavigate();
  const date = day.businessDate;
  const businessSettings = useGetBusinessDaySettings();
  const today = day.relation === 'TODAY' ? date : businessSettings.data?.data.data.currentBusinessDay.businessDate;
  function go(next: string) {
    if (next) void navigate({ to: review ? '/day/$date/review' : '/day/$date', params: { date: next } });
  }
  const [year, month, number] = date.split('-');
  const weekday = weekdayFormatter.format(new Date(date + 'T12:00:00Z'));
  const dateLabel = `${year}年${Number(month)}月${Number(number)}日`;
  if (planActions) return <header className="day-plan-header">
    <div className="day-plan-header-row">
      <h1 ref={headingRef} tabIndex={-1} className="sr-only">{Number(number)}日 {weekday}</h1>
      <div className="day-plan-date-nav" role="group" aria-label="日期导航">
        <div className="day-plan-picker-nav">
          <Button type="button" variant="outline" size="icon-sm" aria-label="前一天" onClick={() => go(shiftDate(date, -1))}>
            <ChevronLeft aria-hidden size={16} />
          </Button>
          <PlanDatePicker date={date} today={today} onChange={go}>
            <time dateTime={date}><strong>{dateLabel}</strong><span>{weekday}</span></time>
          </PlanDatePicker>
          <Button type="button" variant="outline" size="icon-sm" aria-label="后一天" onClick={() => go(shiftDate(date, 1))}>
            <ChevronRight aria-hidden size={16} />
          </Button>
        </div>
        <Button type="button" variant="outline" size="sm" aria-current={day.relation === 'TODAY' ? 'date' : undefined}
          onClick={() => void navigate({ to: '/day' })}>今天</Button>
      </div>
      <PlanHeaderActions date={date} {...planActions} />
    </div>
  </header>;

  return <header className="day-date">
    <div className="muted day-caption">{year} 年 {Number(month)} 月</div>
    <div className="day-row">
      <h1 ref={headingRef} tabIndex={-1}>{Number(number)}日 <small>{weekday}</small></h1>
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

function PlanDatePicker({ date, today, onChange, children }: {
  date: string;
  today?: string;
  onChange: (date: string) => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Date>(() => new TZDate(`${date}T00:00:00Z`, 'UTC'));
  const [month, setMonth] = useState<Date>(selected);
  const previousMonth = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const todayDate = today ? new TZDate(`${today}T00:00:00Z`, 'UTC') : undefined;
  const BackToCurrentMonth = todayDate && month < todayDate ? CornerUpRight : CornerUpLeft;

  return <Dialog open={open} onOpenChange={next => {
    if (next) {
      const originalDate = new TZDate(`${date}T00:00:00Z`, 'UTC');
      setSelected(originalDate);
      setMonth(originalDate);
    }
    setOpen(next);
  }}>
    <DialogTrigger asChild>
      <Button ref={trigger} type="button" variant="outline" size="sm" aria-label="打开日期选择器" aria-description={`当前日期 ${date}`} className="day-plan-date-trigger">
        <CalendarDays aria-hidden size={14} />{children}
      </Button>
    </DialogTrigger>
    <DialogContent className="day-plan-calendar" overlayClassName="day-plan-calendar-overlay" showCloseButton={false} aria-describedby={undefined}
      onPointerDownOutside={ignoreTriggerPointerOutside(trigger)}
      onOpenAutoFocus={event => event.preventDefault()}>
      <DialogTitle className="sr-only">选择业务日期</DialogTitle>
      <div className="day-plan-calendar-body">
        <Calendar mode="single" required selected={selected} onSelect={setSelected} month={month} onMonthChange={setMonth}
          timeZone="UTC" today={todayDate}
          modifiers={today ? undefined : { today: [] }} locale={zhCN} weekStartsOn={1} hideNavigation autoFocus
          classNames={{ months: 'flex flex-wrap items-start justify-between gap-5 w-full', month: 'flex flex-col items-center min-w-0 flex-1' }}
          labels={{ labelDayButton: (day, modifiers) => [
            format(day, 'PPPP', { locale: zhCN }), modifiers.today && '今天', modifiers.selected && '已选',
          ].filter(Boolean).join('，') }} />
      </div>
      <footer className="day-plan-calendar-footer">
        <div className="day-plan-calendar-month-group">
          <div className="day-plan-calendar-month" role="group" aria-label="切换月份">
            <Button type="button" ref={previousMonth} variant="outline" size="icon-sm" aria-label="上个月" onClick={() => setMonth(addMonths(month, -1))}>
              <ChevronLeft aria-hidden size={16} />
            </Button>
            <Button type="button" variant="outline" size="icon-sm" aria-label="下个月" onClick={() => setMonth(addMonths(month, 1))}>
              <ChevronRight aria-hidden size={16} />
            </Button>
          </div>
          {todayDate && !isSameMonth(todayDate, month) && <Button type="button" variant="ghost" size="icon-sm" aria-label="回到本月"
            onClick={() => { previousMonth.current?.focus(); setMonth(todayDate); }}><BackToCurrentMonth aria-hidden size={16} /></Button>}
        </div>
        <div className="day-plan-calendar-actions">
          <DialogClose asChild><Button type="button" variant="outline" size="sm">取消</Button></DialogClose>
          <Button type="button" size="sm" onClick={() => {
            setOpen(false);
            onChange(formatISO(selected, { representation: 'date' }));
          }}>应用</Button>
        </div>
      </footer>
    </DialogContent>
  </Dialog>;
}

function PlanHeaderActions({ date, schedule, versions, draft, review, create }: PlanActions & { date: string }) {
  const row = useRef<HTMLDivElement>(null);
  const fullWidth = useRef<HTMLDivElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const selectedAction = useRef(false);
  const restoreAction = useRef<string>(undefined);
  const wasCondensed = useRef(true);
  const [condensed, setCondensed] = useState(true);

  useLayoutEffect(() => {
    const controls = row.current;
    const measurement = fullWidth.current;
    if (!controls || !measurement) return;
    const measure = () => {
      const next = controls.getBoundingClientRect().width < measurement.getBoundingClientRect().width;
      if (next === wasCondensed.current) return;
      const active = document.activeElement;
      const action = active instanceof HTMLElement && controls.contains(active) ? active.dataset.dayOverflowAction : undefined;
      if (action || more.current?.getAttribute('aria-expanded') === 'true') restoreAction.current = action ?? 'more';
      wasCondensed.current = next;
      setCondensed(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(controls);
    observer.observe(measurement);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const action = restoreAction.current;
    if (!action) return;
    restoreAction.current = undefined;
    const target = more.current ?? row.current?.querySelector<HTMLElement>(`[data-day-overflow-action="${action}"]`)
      ?? row.current?.querySelector<HTMLElement>('[data-day-overflow-action]');
    target?.focus({ preventScroll: true });
  }, [condensed]);

  const hasMenu = Boolean(schedule || versions || (draft && !draft.pending));
  const useMenu = condensed && hasMenu;
  const draftLabel = draft?.pending ? '查看草稿' : '草稿历史';

  function draftLink(priority: boolean) {
    return <Button asChild variant="outline" className={priority ? 'day-plan-action-priority' : undefined}>
      <Link to="/day/$date/draft" params={{ date }} data-day-overflow-action={priority ? undefined : 'draft'}>{draftLabel}</Link>
    </Button>;
  }

  function activate(trigger: HTMLButtonElement | null, click: () => void) {
    trigger?.focus({ preventScroll: true });
    click();
  }

  function selectFromMenu(click: () => void) {
    selectedAction.current = true;
    activate(more.current, click);
  }

  return <div className="day-plan-header-actions" role="group" aria-label="当日操作" ref={row}>
    {review && <Button asChild variant="outline" className="day-plan-action-priority">
      <Link to="/day/$date/review" params={{ date }}>开始复盘</Link>
    </Button>}
    {draft?.pending && draftLink(true)}
    {useMenu ? <DropdownMenu.Root modal={false} onOpenChange={open => { if (open) selectedAction.current = false; }}>
      <DropdownMenu.Trigger asChild>
        <Button type="button" ref={more} variant="outline" size="sm" aria-label="更多当日操作" data-day-overflow-action="more">
          更多<ChevronDown aria-hidden size={14} />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="panel list-menu day-plan-action-menu" align="end" sideOffset={4}
          onPointerDownOutside={ignoreTriggerPointerOutside(more)}
          onCloseAutoFocus={event => {
            if (selectedAction.current) event.preventDefault();
            selectedAction.current = false;
          }}>
          <DropdownMenu.Group>
            {schedule && <DropdownMenu.Item className="list-menu-item" disabled={schedule.disabled}
              onSelect={() => selectFromMenu(schedule.onClick)}>调整当日作息</DropdownMenu.Item>}
            {versions && <DropdownMenu.Item className="list-menu-item"
              onSelect={() => selectFromMenu(versions.onClick)}>版本历史</DropdownMenu.Item>}
            {draft && !draft.pending && <DropdownMenu.Item className="list-menu-item" asChild>
              <Link to="/day/$date/draft" params={{ date }}>{draftLabel}</Link>
            </DropdownMenu.Item>}
          </DropdownMenu.Group>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root> : <>
      {schedule && <Button type="button" variant="outline" disabled={schedule.disabled} data-day-overflow-action="schedule"
        onClick={event => activate(event.currentTarget, schedule.onClick)}>调整当日作息</Button>}
      {versions && <Button type="button" variant="outline" aria-expanded={versions.expanded} data-day-overflow-action="versions"
        onClick={event => activate(event.currentTarget, versions.onClick)}>版本历史</Button>}
      {draft && !draft.pending && draftLink(false)}
    </>}
    {create && <Button type="button" variant="outline" className="day-plan-add" disabled={create.disabled}
      onClick={event => activate(event.currentTarget, create.onClick)}>新增计划项</Button>}
    <div className="day-plan-actions-measurement" aria-hidden="true"><div ref={fullWidth}>
      {review && <span className="button-secondary day-plan-action-priority">开始复盘</span>}
      {schedule && <span className="button-secondary">调整当日作息</span>}
      {versions && <span className="button-secondary">版本历史</span>}
      {draft && <span className={draft.pending ? 'button-secondary day-plan-action-priority' : 'button-secondary'}>{draftLabel}</span>}
      {create && <span className="button-secondary day-plan-add">新增计划项</span>}
    </div></div>
  </div>;
}

const fixedOccupationHelp = '这段时间有固定安排（如上班），AI 规划不会在这里安排任务，也不能手动排入任务；不计入可分配时间。';

export function Timeline({ day, slots, freeSlots, items, activeId, select, formalLayout, createInSlot }: {
  day: BusinessDayVO;
  slots: ScheduleTrackSegmentVO[];
  freeSlots: FreeSlotVO[];
  createInSlot?: (slot: FreeSlotVO) => void;
  items: { planItemId: string; title: string; timeRange: TimeRange; activityTag: { colorKey?: string | null; builtinCode?: string | null } }[];
  activeId?: string;
  select: (id: string) => void;
  formalLayout?: boolean;
}) {
  const origin = Date.parse(day.startAt);
  const hours = (Date.parse(day.endAt) - origin) / 3_600_000;
  const pixelsPerHour = formalLayout ? 608 / 24 : 25;
  const tickOffsets = Array.from({ length: Math.ceil(hours / 4) }, (_, i) => i * 4);
  tickOffsets.push(hours);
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
        const { timeRange, activityTag, fixedOccupation, continuedFrom, continuesUntil } = slot;
        const title = activityTag.name;
        const duration = (Date.parse(timeRange.endAt) - Date.parse(timeRange.startAt)) / 3_600_000;
        const box = position(timeRange);
        const tooltip = [
          `${displayRange(timeRange, day.zoneId)} ${title}`,
          fixedOccupation && '固定占用',
          continuedFrom && `自前一天 ${continuedFrom}`,
          continuesUntil && `延续至次日 ${continuesUntil}`,
        ].filter(Boolean).join(' · ');
        return <div key={timeRange.startAt} className="day-slot" data-fixed={fixedOccupation || undefined}
          data-tone={(activityTag.colorKey ?? activityTag.builtinCode)?.toLowerCase()} style={box} title={tooltip}>
          {(!formalLayout || duration * pixelsPerHour >= 20) && title}
          {fixedOccupation && <span title={fixedOccupationHelp} tabIndex={0} role="img" aria-label={fixedOccupationHelp}><Info size={11} aria-hidden /></span>}
        </div>;
      })}
      {freeSlots.map(slot => {
        const label = `空时段 ${displayRange(slot, day.zoneId)} · ${slot.activityTag?.name ?? '未安排'}`;
        const start = Math.ceil(Date.parse(slot.startAt) / 60_000) * 60_000;
        const end = Math.floor(Date.parse(slot.endAt) / 60_000) * 60_000;
        return <button key={slot.startAt} type="button" className="day-track-free" title={label} aria-label={label}
          style={position(slot)} disabled={!createInSlot || start >= end}
          onClick={() => createInSlot?.({ ...slot, startAt: new Date(start).toISOString(), endAt: new Date(end).toISOString() })}>
          <Plus size={12} aria-hidden />
        </button>;
      })}
      {items.map((item) => <button key={item.planItemId} id={`day-track-item-${item.planItemId}`} aria-label={`定位到${item.title}`} title={item.title}
        className="day-track-item" data-tone={(item.activityTag.colorKey ?? item.activityTag.builtinCode)?.toLowerCase()} aria-pressed={activeId === item.planItemId}
        style={position(item.timeRange)} onClick={() => select(item.planItemId)} />)}
    </div>
    {slots.some(slot => slot.continuedFrom || slot.continuesUntil) && <ul className="day-track-continuations muted">
      {slots.filter(slot => slot.continuedFrom || slot.continuesUntil).map(slot => <li key={slot.timeRange.startAt}>
        {slot.activityTag.name}
        {slot.continuedFrom && <span>自前一天 {slot.continuedFrom}</span>}
        {slot.continuesUntil && <span>延续至次日 {slot.continuesUntil}</span>}
      </li>)}
    </ul>}
  </DaySidebar>;
}
