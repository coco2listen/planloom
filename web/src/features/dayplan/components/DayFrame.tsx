import { displayWeekday } from '../../../lib/business-time';
import { TZDate } from '@date-fns/tz';
import { addDays, format, formatISO, isSameMonth } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { BookOpen, CalendarDays, Coffee, ChevronLeft, ChevronRight, Ellipsis, FileText, Plus, SlidersHorizontal } from 'lucide-react';
import { Link, useNavigate } from '@tanstack/react-router';
import { DropdownMenu } from 'radix-ui';
import { cn } from 'cn';
import { z } from 'zod';
import { useRef, useState, type ReactNode, type Ref } from 'react';
import type { BusinessDayVO } from '../types/dayplan';
import { useGetBusinessDaySettings } from '../../settings/api/settings';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { ignoreTriggerPointerOutside } from '../../../components/common/keep-trigger-pointer';
import { Button } from '../../../components/ui/button';
import { Calendar } from '../../../components/ui/calendar';
import { Input } from '../../../components/ui/input';
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import '../../../components/common/list-filters.css';
import './day.css';

const isoDate = z.iso.date();
const shiftDate = (date: string, days: number) => formatISO(addDays(new TZDate(`${date}T12:00:00Z`, 'UTC'), days), { representation: 'date' });

type PlanActionButton = { disabled?: boolean; onClick: () => void };
type PlanActions = {
  schedule?: PlanActionButton;
  review?: boolean;
  notes?: PlanActionButton;
  browseNotes?: PlanActionButton;
  breakAction?: PlanActionButton & { label: string; active: boolean };
  create?: PlanActionButton & { label: string; opensDialog?: boolean };
};

const hdrBtn = 'inline-flex flex-none items-center justify-center gap-1 min-h-7 px-2.5 border border-[var(--color-page-day-control-border)] rounded-[10px] bg-[var(--color-page-day-control)] text-[var(--color-page-day-text)] text-[0.8rem] font-medium leading-[1.45] whitespace-nowrap no-underline hover:enabled:bg-[var(--color-page-day-formal-border)] data-[state=open]:bg-[var(--color-page-day-formal-border)] disabled:opacity-50';
const createBtn = 'day-create-plan';
const menuItem = 'list-menu-item min-h-11 rounded-lg text-sm no-underline data-[highlighted]:bg-muted data-[disabled]:opacity-50';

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
  const go = (next: string) => { if (next !== date) void navigate({ to, params: { date: next } }); };
  const [year, month, number] = date.split('-');
  const weekday = displayWeekday(date);
  const fullDateLabel = `${year}年${Number(month)}月${Number(number)}日`;
  const compactDateLabel = `${Number(month)}月${Number(number)}日`;
  const compactWeekday = weekday.replace('星期', '周');

  return <header className={cn("min-w-0 text-[var(--color-page-day-text)]", view === 'plan' ? "day-toolbar font-sans" : "font-[var(--font-page-day)]")}>
    <div className="flex flex-col md:flex-row md:flex-wrap md:justify-between items-stretch md:items-center gap-y-2 gap-x-4">
      <h1 ref={headingRef} tabIndex={-1} className="sr-only">{fullDateLabel} {weekday} · {view === 'review' ? '每日复盘' : '日计划'}</h1>
      <div className="day-date-controls flex items-center gap-2" role="group" aria-label="日期导航">
        <PlanDatePicker date={date} today={today} latest={view === 'review' ? today : undefined} onChange={go}
          canAdvance={view === 'plan' || day.relation !== 'TODAY'} fullAriaLabel={`${fullDateLabel} ${weekday}`} compact={view === 'plan'}>
          <time dateTime={date} className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
            <strong className="font-semibold">{isUltraNarrow ? compactDateLabel : fullDateLabel}</strong>
            <span className="text-xs text-[var(--color-page-day-secondary)]">{view === 'plan' ? `· ${compactWeekday}` : weekday}</span>
          </time>
        </PlanDatePicker>
        {view === 'plan' && day.relation === 'TODAY' ? <span className="day-today-pill" aria-current="date">今天</span> : <Button type="button" variant="outline" size="sm"
          className={day.relation === 'TODAY' ? `${hdrBtn} border-transparent bg-[var(--color-accent)] text-[var(--color-accent-foreground)]` : hdrBtn}
          aria-current={day.relation === 'TODAY' ? 'date' : undefined}
          disabled={!today} onClick={() => { if (today) go(today); }}>今天</Button>}
        {planActions?.review && <Button asChild variant="outline" size="sm" className={hdrBtn}>
          <Link to="/day/$date/review" params={{ date }}>查看复盘</Link>
        </Button>}
      </div>
      {planActions ? <PlanHeaderActions date={date} today={today} {...planActions} />
        : <div className="day-actions md:ml-auto">{controls}</div>}
    </div>
    {(badge || badgesAfter || summary) && <div className="day-actions mt-2">
      {badge && <span className="day-badge" data-tone={badgeTone}>{badge}</span>}
      {badgesAfter}
      {summary && <div className="text-[var(--color-foreground-soft)] leading-[var(--leading-sm)] muted">{summary}</div>}
    </div>}
  </header>;
}

function PlanDatePicker({ date, today, latest, onChange, fullAriaLabel, children, compact, canAdvance }: {
  date: string;
  today?: string;
  latest?: string;
  onChange: (date: string) => void;
  fullAriaLabel: string;
  children: ReactNode;
  compact: boolean;
  canAdvance: boolean;
}) {
  const [open, setOpen] = useState(false);
  const isNarrow = useMediaQuery('(max-width: 959px)');
  const selected = new TZDate(`${date}T00:00:00Z`, 'UTC');
  const [month, setMonth] = useState<Date>(selected);
  const [typedDate, setTypedDate] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  const todayDate = today ? new TZDate(`${today}T00:00:00Z`, 'UTC') : undefined;
  const isAllowedDate = (input: string) => isoDate.safeParse(input).success && (!latest || input <= latest);
  const choose = (next: string) => { setOpen(false); onChange(next); };

  return <Popover open={open} onOpenChange={next => { if (next) { setMonth(selected); setTypedDate(''); } setOpen(next); }}>
    <PopoverAnchor asChild>
      <div className="day-date-steppers flex flex-nowrap items-center gap-1">
        <Button type="button" variant="outline" size="icon-sm" className={cn(hdrBtn, "day-date-step w-7 px-0")}
          aria-label="前一天" onClick={() => onChange(shiftDate(date, -1))}>
          <ChevronLeft aria-hidden size={16} />
        </Button>
        <PopoverTrigger asChild>
          <Button ref={trigger} type="button" variant="outline" size="sm" aria-label={`打开日期选择器（当前 ${fullAriaLabel}）`}
            aria-haspopup="dialog" aria-expanded={open} className={cn(hdrBtn, "day-date-trigger")}>
            <CalendarDays aria-hidden size={14} />{children}
          </Button>
        </PopoverTrigger>
        <Button type="button" variant="outline" size="icon-sm" className={cn(hdrBtn, "day-date-step w-7 px-0")}
          aria-label="后一天" disabled={!canAdvance} onClick={() => onChange(shiftDate(date, 1))}>
          <ChevronRight aria-hidden size={16} />
        </Button>
      </div>
    </PopoverAnchor>
    <PopoverContent align="start" sideOffset={6}
      className="day-calendar-popover"
      aria-label="日历"
      collisionPadding={isNarrow ? 4 : 12}
      onPointerDownOutside={ignoreTriggerPointerOutside(trigger)}
      onCloseAutoFocus={event => { event.preventDefault(); trigger.current?.focus({ preventScroll: true }); }}>
      <Calendar mode="single" required selected={selected} onSelect={day => { if (day) choose(formatISO(day, { representation: 'date' })); }}
        month={month} onMonthChange={setMonth} timeZone="UTC" today={todayDate}
        disabled={latest ? { after: new TZDate(`${latest}T00:00:00Z`, 'UTC') } : undefined}
        modifiers={today ? undefined : { today: [] }} locale={zhCN} weekStartsOn={1} autoFocus
        className="w-full p-0"
        formatters={{ formatCaption: day => format(day, 'yyyy年M月', { locale: zhCN }), formatWeekdayName: day => format(day, 'EEEEE', { locale: zhCN }) }}
        labels={{
          labelPrevious: () => '上个月',
          labelNext: () => '下个月',
          labelDayButton: (day, modifiers) => [
            format(day, 'PPPP', { locale: zhCN }), modifiers.today && '今天', modifiers.selected && '已选',
          ].filter(Boolean).join('，'),
        }} />
      {!compact && <footer className="mt-2 flex items-center justify-end gap-2">
        {todayDate && !isSameMonth(todayDate, month) && <Button type="button" variant="ghost" size="sm"
          onClick={() => { trigger.current?.focus(); setMonth(todayDate); }}>回到本月</Button>}
        <Input type="text" className="w-[118px] h-7" inputMode="numeric" maxLength={10} spellCheck={false}
          autoComplete="off" aria-label="输入业务日期（年-月-日）" placeholder="YYYY-MM-DD"
          aria-invalid={(typedDate.length === 10 && !isAllowedDate(typedDate)) || undefined} value={typedDate}
          onChange={event => {
            const input = event.currentTarget.value.replace(/[–—]/g, '-');
            setTypedDate(input);
            if (isAllowedDate(input)) choose(input);
          }} />
      </footer>}
    </PopoverContent>
  </Popover>;
}

function PlanHeaderActions({ date, today, schedule, notes, browseNotes, breakAction, create }: PlanActions & { date: string; today?: string }) {
  const navigate = useNavigate();
  const isDesktop = useMediaQuery('(min-width: 960px)');
  const more = useRef<HTMLButtonElement>(null);
  const selectedAction = useRef(false);
  const activate = (trigger: HTMLButtonElement | null, click: () => void) => { trigger?.focus({ preventScroll: true }); click(); };
  const selectFromMenu = (click: () => void) => { selectedAction.current = true; activate(more.current, click); };

  if (isDesktop) {
    return <div className="day-toolbar-actions flex flex-wrap justify-end gap-2">
      {breakAction && <Button type="button" variant="outline" size="sm" className={hdrBtn} disabled={breakAction.disabled}
        onClick={event => activate(event.currentTarget, breakAction.onClick)}
        aria-description={breakAction.active ? '点击提前结束休息' : undefined}>
        <Coffee size={15} aria-hidden data-icon="inline-start" />{breakAction.label}
      </Button>}
      <div className="day-plan-header-actions relative flex flex-initial min-w-0 flex-nowrap justify-end items-center gap-1.5" role="group" aria-label="当日操作">
        {schedule && <Button type="button" variant="outline" size="sm" className={hdrBtn} aria-haspopup="dialog" disabled={schedule.disabled}
          data-day-overflow-action="schedule" onClick={event => activate(event.currentTarget, schedule.onClick)}><SlidersHorizontal aria-hidden data-icon="inline-start" />调整当日作息</Button>}
        {create && <Button type="button" variant="outline" size="sm" className={create.label === '创建正式计划' ? createBtn : hdrBtn}
          aria-haspopup={create.opensDialog ? 'dialog' : undefined}
          disabled={create.disabled} onClick={event => activate(event.currentTarget, create.onClick)}><Plus aria-hidden data-icon="inline-start" />{create.label}</Button>}
      </div>
    </div>;
  }

  return <div className="day-plan-header-actions day-toolbar-actions flex w-full items-center gap-2" role="group" aria-label="当日操作">
    {create && <Button type="button" variant="outline" size="sm" className={cn(create.label === '创建正式计划' ? createBtn : hdrBtn, "flex-auto")}
      aria-haspopup={create.opensDialog ? 'dialog' : undefined}
      disabled={create.disabled} onClick={event => activate(event.currentTarget, create.onClick)}><Plus aria-hidden data-icon="inline-start" />{create.label}</Button>}
    <DropdownMenu.Root modal={false} onOpenChange={open => { if (open) selectedAction.current = false; }}>
      <DropdownMenu.Trigger asChild>
        <Button type="button" ref={more} variant="outline" size="sm" className={cn(hdrBtn, "day-more-actions ml-auto")} aria-label="更多当日操作" data-day-overflow-action="more">
          <Ellipsis aria-hidden />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="panel list-menu day-more-menu min-w-32 max-h-[var(--radix-dropdown-menu-content-available-height)] overflow-auto p-1.5 rounded-xl" align="end" sideOffset={6}
          onPointerDownOutside={ignoreTriggerPointerOutside(more)}
          onEscapeKeyDown={() => { selectedAction.current = false; }}
          onCloseAutoFocus={event => {
            event.preventDefault();
            if (!selectedAction.current) more.current?.focus({ preventScroll: true });
            selectedAction.current = false;
          }}>
          {(schedule || notes) && <DropdownMenu.Group>
            <DropdownMenu.Label className="px-2 pt-2 text-xs text-muted-foreground">编辑</DropdownMenu.Label>
            {schedule && <DropdownMenu.Item className={menuItem} disabled={schedule.disabled}
              onSelect={() => selectFromMenu(schedule.onClick)}><SlidersHorizontal size={15} aria-hidden />调整当日作息</DropdownMenu.Item>}
            {notes && <DropdownMenu.Item className={menuItem} disabled={notes.disabled}
              onSelect={() => selectFromMenu(notes.onClick)}><FileText size={15} aria-hidden />添加每日备注</DropdownMenu.Item>}
          </DropdownMenu.Group>}
          {(breakAction || browseNotes) && <DropdownMenu.Group>
            <DropdownMenu.Label className="px-2 pt-2 text-xs text-muted-foreground">计时与检视</DropdownMenu.Label>
            {browseNotes && <DropdownMenu.Item className={menuItem} disabled={browseNotes.disabled}
              onSelect={() => selectFromMenu(browseNotes.onClick)}><BookOpen size={15} aria-hidden />查看当日备注</DropdownMenu.Item>}
            {breakAction && <DropdownMenu.Item className={menuItem} disabled={breakAction.disabled}
              onSelect={() => selectFromMenu(breakAction.onClick)}><Coffee size={15} aria-hidden />{breakAction.label}</DropdownMenu.Item>}
          </DropdownMenu.Group>}
          <DropdownMenu.Group>
            <DropdownMenu.Label className="px-2 pt-2 text-xs text-muted-foreground">导航</DropdownMenu.Label>
            <DropdownMenu.Item className={menuItem} disabled={!today || today === date}
              onSelect={() => { if (today) selectFromMenu(() => void navigate({ to: '/day/$date', params: { date: today } })); }}>
              <CalendarDays size={15} aria-hidden />回到今天
            </DropdownMenu.Item>
          </DropdownMenu.Group>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  </div>;
}
