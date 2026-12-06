import { displayRange, displayTime, displayWeekday } from '../../../lib/business-time';
import { TZDate } from '@date-fns/tz';
import { addMonths, format, formatISO, isSameMonth } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { CalendarDays, Coffee, ChevronDown, ChevronLeft, ChevronRight, Clock3, CornerUpLeft, CornerUpRight, Info, Plus, X } from 'lucide-react';
import { Link, useNavigate } from '@tanstack/react-router';
import { DropdownMenu } from 'radix-ui';
import { z } from 'zod';
import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import type { TimeRange } from '../../../types/business-time';
import type { BusinessDayVO, FreeSlotVO, ScheduleTrackSegmentVO } from '../types/dayplan';
import { useGetBusinessDaySettings } from '../../settings/api/settings';
import { ignoreTriggerPointerOutside } from '../../../components/common/keep-trigger-pointer';
import { Button } from '../../../components/ui/button';
import { Calendar } from '../../../components/ui/calendar';
import { Input } from '../../../components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { DaySidebar } from './DaySidebar';
import '../../../components/common/list-filters.css';
import './day.css';
import './day-plan-header.css';

const isoDate = z.iso.date();

function shiftDate(date: string, days: number) {
  const value = new Date(date + 'T12:00:00Z');
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

type PlanActionButton = { disabled?: boolean; onClick: () => void };
type PlanActions = {
  schedule?: PlanActionButton;
  review?: boolean;
  notes?: PlanActionButton;
  breakAction?: PlanActionButton & { label: string; active: boolean };
  timeline?: PlanActionButton & { expanded?: boolean; triggerRef?: Ref<HTMLButtonElement> };
  create?: PlanActionButton & { label: string; opensDialog?: boolean };
};

function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => (typeof window !== 'undefined' ? window.matchMedia(query).matches : true));
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return matches;
}

export function DateBar({ day, badge, badgeTone, badgesAfter, summary, controls, view = 'plan', headingRef, planActions }: {
  day: BusinessDayVO;
  badge?: string;
  badgeTone?: string;
  badgesAfter?: ReactNode;
  summary?: ReactNode;
  controls?: ReactNode;
  view?: 'plan' | 'review';
  headingRef?: Ref<HTMLHeadingElement>;
  planActions?: PlanActions;
}) {
  const navigate = useNavigate();
  const date = day.businessDate;
  const to = view === 'review' ? '/day/$date/review' : '/day/$date';
  const businessSettings = useGetBusinessDaySettings();
  const today = day.relation === 'TODAY' ? date : businessSettings.data?.data.data.currentBusinessDay.businessDate;
  const isUltraNarrow = useMediaQuery('(max-width: 359px)');
  function go(next: string) {
    if (next !== date) void navigate({ to, params: { date: next } });
  }
  const [year, month, number] = date.split('-');
  const weekday = displayWeekday(date);
  const fullDateLabel = `${year}年${Number(month)}月${Number(number)}日`;
  const compactDateLabel = `${Number(month)}月${Number(number)}日`;
  const compactWeekday = weekday.replace('星期', '周');
  return <header className="day-plan-header">
    <div className="day-plan-header-row">
      <h1 ref={headingRef} tabIndex={-1} className="sr-only">{fullDateLabel} {weekday} · {view === 'review' ? '每日复盘' : '日计划'}</h1>
      <div className="day-plan-date-nav" role="group" aria-label="日期导航">
        <div className="day-plan-picker-nav">
          <Button type="button" variant="outline" size="icon-sm" aria-label="前一天" onClick={() => go(shiftDate(date, -1))}>
            <ChevronLeft aria-hidden size={16} />
          </Button>
          <PlanDatePicker date={date} today={today} latest={view === 'review' ? today : undefined} onChange={go} fullAriaLabel={`${fullDateLabel} ${weekday}`}>
            <time dateTime={date}>
              <strong>{isUltraNarrow ? compactDateLabel : fullDateLabel}</strong>
              <span>{isUltraNarrow ? compactWeekday : weekday}</span>
            </time>
          </PlanDatePicker>
          <Button type="button" variant="outline" size="icon-sm" aria-label="后一天"
            disabled={view === 'review' && day.relation === 'TODAY'} onClick={() => go(shiftDate(date, 1))}>
            <ChevronRight aria-hidden size={16} />
          </Button>
        </div>
        <Button type="button" variant="outline" size="sm" aria-current={day.relation === 'TODAY' ? 'date' : undefined}
          disabled={!today} onClick={() => { if (today) go(today); }}>今天</Button>
      </div>
      {planActions ? <PlanHeaderActions date={date} {...planActions} />
        : <div className="day-actions day-header-controls">{controls}</div>}
    </div>
    {(badge || badgesAfter || summary) && <div className="day-actions day-header-summary">
      {badge && <span className="day-badge" data-tone={badgeTone}>{badge}</span>}
      {badgesAfter}
      {summary && <div className="day-summary muted">{summary}</div>}
    </div>}
  </header>;
}

function PlanDatePicker({ date, today, latest, onChange, fullAriaLabel, children }: {
  date: string;
  today?: string;
  latest?: string;
  onChange: (date: string) => void;
  fullAriaLabel: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const selected = new TZDate(`${date}T00:00:00Z`, 'UTC');
  const [month, setMonth] = useState<Date>(selected);
  const [typedDate, setTypedDate] = useState('');
  const previousMonth = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const todayDate = today ? new TZDate(`${today}T00:00:00Z`, 'UTC') : undefined;
  const BackToCurrentMonth = todayDate && month < todayDate ? CornerUpRight : CornerUpLeft;

  const isAllowedDate = (input: string) => isoDate.safeParse(input).success && (!latest || input <= latest);

  function choose(next: string) {
    setOpen(false);
    onChange(next);
  }

  return <Popover open={open} onOpenChange={next => {
    if (next) {
      setMonth(selected);
      setTypedDate('');
    }
    setOpen(next);
  }}>
    <PopoverTrigger asChild>
      <Button ref={trigger} type="button" variant="outline" size="sm" aria-label={`打开日期选择器（当前 ${fullAriaLabel}）`}
        aria-haspopup="dialog" aria-expanded={open} className="day-plan-date-trigger">
        <CalendarDays aria-hidden size={14} />{children}
      </Button>
    </PopoverTrigger>
    <PopoverContent align="start" sideOffset={6} className="day-plan-calendar day-plan-calendar-popover"
      role="dialog" aria-label="选择业务日期"
      onPointerDownOutside={ignoreTriggerPointerOutside(trigger)}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        trigger.current?.focus({ preventScroll: true });
      }}>
      <div className="flex items-center justify-between gap-2 pb-1">
        <span className="text-xs font-medium text-[#4B5563]">选择业务日期</span>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="关闭日期选择器" onClick={() => setOpen(false)}>
          <X aria-hidden size={15} />
        </Button>
      </div>
      <div className="day-plan-calendar-body">
        <Calendar mode="single" required selected={selected} onSelect={day => {
          if (day) choose(formatISO(day, { representation: 'date' }));
        }} month={month} onMonthChange={setMonth}
          timeZone="UTC" today={todayDate} disabled={latest ? { after: new TZDate(`${latest}T00:00:00Z`, 'UTC') } : undefined}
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
        <Input type="text" className="day-plan-date-input" inputMode="numeric" maxLength={10} spellCheck={false}
          autoComplete="off" aria-label="输入业务日期（年-月-日）" placeholder="YYYY-MM-DD"
          aria-invalid={typedDate.length === 10 && !isAllowedDate(typedDate) || undefined} value={typedDate}
          onChange={event => {
            const input = event.currentTarget.value.replace(/[–—]/g, '-');
            setTypedDate(input);
            if (isAllowedDate(input)) choose(input);
          }} />
      </footer>
    </PopoverContent>
  </Popover>;
}

function PlanHeaderActions({ date, schedule, review, notes, breakAction, timeline, create }: PlanActions & { date: string }) {
  const navigate = useNavigate();
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const more = useRef<HTMLButtonElement>(null);
  const selectedAction = useRef(false);

  function activate(trigger: HTMLButtonElement | null, click: () => void) {
    trigger?.focus({ preventScroll: true });
    click();
  }

  function selectFromMenu(click: () => void) {
    selectedAction.current = true;
    activate(more.current, click);
  }

  if (isDesktop) {
    return <div className="day-plan-header-operations">
      {breakAction && <Button type="button" variant="outline" size="sm" disabled={breakAction.disabled}
        onClick={event => activate(event.currentTarget, breakAction.onClick)}
        aria-description={breakAction.active ? '点击提前结束休息' : undefined}>
        <Coffee size={15} aria-hidden data-icon="inline-start" />{breakAction.label}
      </Button>}
      <div className="day-plan-header-actions" role="group" aria-label="当日操作">
        {review && <Button asChild variant="outline" size="sm" className="day-plan-action-secondary">
          <Link to="/day/$date/review" params={{ date }}>查看复盘</Link>
        </Button>}
        {schedule && <Button type="button" variant="outline" size="sm" aria-haspopup="dialog" disabled={schedule.disabled}
          data-day-overflow-action="schedule" onClick={event => activate(event.currentTarget, schedule.onClick)}>调整当日作息</Button>}
        {notes && <Button type="button" variant="outline" size="sm" aria-haspopup="dialog" disabled={notes.disabled}
          onClick={event => activate(event.currentTarget, notes.onClick)}>备注</Button>}
        {create && <Button type="button" variant="outline" size="sm" className="day-plan-add"
          aria-haspopup={create.opensDialog ? 'dialog' : undefined}
          disabled={create.disabled} onClick={event => activate(event.currentTarget, create.onClick)}>{create.label}</Button>}
      </div>
    </div>;
  }

  return <div className="day-plan-header-actions day-plan-header-actions-compact" role="group" aria-label="当日操作">
    {create && <Button type="button" variant="outline" size="sm" className="day-plan-add"
      aria-haspopup={create.opensDialog ? 'dialog' : undefined}
      disabled={create.disabled} onClick={event => activate(event.currentTarget, create.onClick)}>{create.label}</Button>}
    {timeline && <Button ref={timeline.triggerRef} type="button" variant="outline" size="sm" className="day-timeline-header-btn"
      aria-haspopup="dialog" aria-expanded={timeline.expanded} disabled={timeline.disabled}
      onClick={event => activate(event.currentTarget, timeline.onClick)}>
      <Clock3 aria-hidden size={14} />时间轴
    </Button>}
    <DropdownMenu.Root modal={false} onOpenChange={open => { if (open) selectedAction.current = false; }}>
      <DropdownMenu.Trigger asChild>
        <Button type="button" ref={more} variant="outline" size="sm" aria-label="更多当日操作" data-day-overflow-action="more">
          更多<ChevronDown aria-hidden size={14} />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="panel list-menu day-plan-action-menu" align="end" sideOffset={6}
          onPointerDownOutside={ignoreTriggerPointerOutside(more)}
          onCloseAutoFocus={event => {
            if (selectedAction.current) event.preventDefault();
            selectedAction.current = false;
          }}>
          <DropdownMenu.Group>
            {review && <DropdownMenu.Item className="list-menu-item"
              onSelect={() => selectFromMenu(() => { void navigate({ to: '/day/$date/review', params: { date } }); })}>
              查看复盘
            </DropdownMenu.Item>}
            {schedule && <DropdownMenu.Item className="list-menu-item" disabled={schedule.disabled}
              onSelect={() => selectFromMenu(schedule.onClick)}>
              调整当日作息
            </DropdownMenu.Item>}
            {notes && <DropdownMenu.Item className="list-menu-item" disabled={notes.disabled}
              onSelect={() => selectFromMenu(notes.onClick)}>
              添加每日备注
            </DropdownMenu.Item>}
            {breakAction && <DropdownMenu.Item className="list-menu-item" disabled={breakAction.disabled}
              onSelect={() => selectFromMenu(breakAction.onClick)}>
              {breakAction.label}
            </DropdownMenu.Item>}
          </DropdownMenu.Group>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  </div>;
}

const fixedOccupationHelp = '这段时间有固定安排。计划项占用这段时间时会显示冲突提示。';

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
        const creatable = !!createInSlot && start < end;
        return <button key={slot.startAt} type="button" className="day-track-free" title={label} aria-label={label}
          style={position(slot)} disabled={!creatable}
          onClick={() => createInSlot?.({ ...slot, startAt: new Date(start).toISOString(), endAt: new Date(end).toISOString() })}>
          {creatable && <Plus size={12} aria-hidden />}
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
