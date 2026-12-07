import { displayWeekday } from '../../../lib/business-time';
import { TZDate } from '@date-fns/tz';
import { addDays, addMonths, format, formatISO, isSameMonth } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { CalendarDays, Coffee, ChevronDown, ChevronLeft, ChevronRight, Clock3, CornerUpLeft, CornerUpRight, X } from 'lucide-react';
import { Link, useNavigate } from '@tanstack/react-router';
import { DropdownMenu } from 'radix-ui';
import { z } from 'zod';
import { useRef, useState, type ReactNode, type Ref } from 'react';
import type { BusinessDayVO } from '../types/dayplan';
import { useGetBusinessDaySettings } from '../../settings/api/settings';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { ignoreTriggerPointerOutside } from '../../../components/common/keep-trigger-pointer';
import { Button } from '../../../components/ui/button';
import { Calendar } from '../../../components/ui/calendar';
import { Input } from '../../../components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import '../../../components/common/list-filters.css';
import './day.css';

const isoDate = z.iso.date();
const shiftDate = (date: string, days: number) => formatISO(addDays(new TZDate(`${date}T12:00:00Z`, 'UTC'), days), { representation: 'date' });

type PlanActionButton = { disabled?: boolean; onClick: () => void };
type PlanActions = {
  schedule?: PlanActionButton;
  review?: boolean;
  notes?: PlanActionButton;
  breakAction?: PlanActionButton & { label: string; active: boolean };
  timeline?: PlanActionButton & { expanded?: boolean; triggerRef?: Ref<HTMLButtonElement> };
  create?: PlanActionButton & { label: string; opensDialog?: boolean };
};

const hdrBtn = 'inline-flex flex-none items-center justify-center gap-1 min-h-7 px-2.5 border border-[var(--color-page-day-control-border)] rounded-[10px] bg-[var(--color-page-day-control)] text-[var(--color-page-day-text)] text-[0.8rem] font-medium leading-[1.45] whitespace-nowrap no-underline hover:enabled:bg-[var(--color-page-day-formal-border)] data-[state=open]:bg-[var(--color-page-day-formal-border)] disabled:opacity-50';
const addBtn = 'inline-flex flex-none items-center justify-center gap-1 min-h-7 px-2.5 border-transparent rounded-[10px] bg-[#ece5fa] text-[#4e3b65] text-[0.8rem] font-semibold leading-[1.45] whitespace-nowrap hover:enabled:bg-[#e2d6f8] disabled:opacity-50';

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

  return <header className="min-w-0 font-[var(--font-page-day)] text-[var(--color-page-day-text)]">
    <div className="flex flex-col md:flex-row md:flex-wrap md:justify-between items-stretch md:items-center gap-y-2 gap-x-4">
      <h1 ref={headingRef} tabIndex={-1} className="sr-only">{fullDateLabel} {weekday} · {view === 'review' ? '每日复盘' : '日计划'}</h1>
      <div className="flex flex-nowrap items-center justify-between md:justify-start gap-1.5 w-full md:w-auto" role="group" aria-label="日期导航">
        <div className="flex flex-nowrap items-center gap-1">
          <Button type="button" variant="outline" size="icon-sm" className={`${hdrBtn} w-7 px-0`} aria-label="前一天" onClick={() => go(shiftDate(date, -1))}>
            <ChevronLeft aria-hidden size={16} />
          </Button>
          <PlanDatePicker date={date} today={today} latest={view === 'review' ? today : undefined} onChange={go} fullAriaLabel={`${fullDateLabel} ${weekday}`}>
            <time dateTime={date} className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
              <strong className="font-semibold">{isUltraNarrow ? compactDateLabel : fullDateLabel}</strong>
              <span className="text-xs text-[var(--color-page-day-secondary)]">{isUltraNarrow ? compactWeekday : weekday}</span>
            </time>
          </PlanDatePicker>
          <Button type="button" variant="outline" size="icon-sm" className={`${hdrBtn} w-7 px-0`} aria-label="后一天"
            disabled={view === 'review' && day.relation === 'TODAY'} onClick={() => go(shiftDate(date, 1))}>
            <ChevronRight aria-hidden size={16} />
          </Button>
        </div>
        <Button type="button" variant="outline" size="sm"
          className={day.relation === 'TODAY' ? `${hdrBtn} border-transparent bg-[var(--color-accent)] text-[var(--color-accent-foreground)]` : hdrBtn}
          aria-current={day.relation === 'TODAY' ? 'date' : undefined}
          disabled={!today} onClick={() => { if (today) go(today); }}>今天</Button>
      </div>
      {planActions ? <PlanHeaderActions date={date} {...planActions} />
        : <div className="day-actions md:ml-auto">{controls}</div>}
    </div>
    {(badge || badgesAfter || summary) && <div className="day-actions mt-2">
      {badge && <span className="day-badge" data-tone={badgeTone}>{badge}</span>}
      {badgesAfter}
      {summary && <div className="text-[var(--color-foreground-soft)] leading-[var(--leading-sm)] muted">{summary}</div>}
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
  const choose = (next: string) => { setOpen(false); onChange(next); };

  return <Popover open={open} onOpenChange={next => { if (next) { setMonth(selected); setTypedDate(''); } setOpen(next); }}>
    <PopoverTrigger asChild>
      <Button ref={trigger} type="button" variant="outline" size="sm" aria-label={`打开日期选择器（当前 ${fullAriaLabel}）`}
        aria-haspopup="dialog" aria-expanded={open} className={`${hdrBtn} pl-1.5`}>
        <CalendarDays aria-hidden size={14} />{children}
      </Button>
    </PopoverTrigger>
    <PopoverContent align="start" sideOffset={6}
      className="grid grid-rows-[auto_minmax(0,1fr)_auto] z-[70] w-[min(324px,calc(100vw-24px))] p-3 px-4 pb-4 gap-2 overflow-hidden border border-[rgb(38_51_49/12%)] rounded-[14px] bg-white text-[#212726] shadow-[0_10px_28px_-8px_rgb(31_33_36/18%),0_2px_6px_-2px_rgb(31_33_36/8%)] text-sm leading-5"
      role="dialog" aria-label="选择业务日期"
      onPointerDownOutside={ignoreTriggerPointerOutside(trigger)}
      onCloseAutoFocus={event => { event.preventDefault(); trigger.current?.focus({ preventScroll: true }); }}>
      <div className="flex items-center justify-between gap-2 pb-1">
        <span className="text-xs font-medium text-[#4B5563]">选择业务日期</span>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="关闭日期选择器" onClick={() => setOpen(false)}>
          <X aria-hidden size={15} />
        </Button>
      </div>
      <div className="min-h-0 pb-1 overflow-y-auto overscroll-contain">
        <Calendar mode="single" required selected={selected} onSelect={day => { if (day) choose(formatISO(day, { representation: 'date' })); }}
          month={month} onMonthChange={setMonth} timeZone="UTC" today={todayDate}
          disabled={latest ? { after: new TZDate(`${latest}T00:00:00Z`, 'UTC') } : undefined}
          modifiers={today ? undefined : { today: [] }} locale={zhCN} weekStartsOn={1} hideNavigation autoFocus
          className="w-full p-0 bg-[var(--color-page-day-control)] [--cell-size:28px] [--cell-radius:10px]"
          classNames={{ months: 'flex flex-wrap items-start justify-between gap-5 w-full', month: 'flex flex-col items-center min-w-0 flex-1' }}
          labels={{ labelDayButton: (day, modifiers) => [
            format(day, 'PPPP', { locale: zhCN }), modifiers.today && '今天', modifiers.selected && '已选',
          ].filter(Boolean).join('，') }} />
      </div>
      <footer className="flex items-center justify-between gap-1.5 -mx-4 -mb-4 p-4 border-t border-[var(--color-page-day-formal-border)] rounded-b-[14px] bg-[rgb(238_240_237/50%)]">
        <div className="flex items-center gap-1.5">
          <div className="flex items-center" role="group" aria-label="切换月份">
            <Button type="button" ref={previousMonth} variant="outline" size="icon-sm" className="w-7 h-7 p-0 rounded-l-[10px] rounded-r-none border-r-0" aria-label="上个月" onClick={() => setMonth(addMonths(month, -1))}>
              <ChevronLeft aria-hidden size={16} />
            </Button>
            <Button type="button" variant="outline" size="icon-sm" className="w-7 h-7 p-0 rounded-r-[10px] rounded-l-none" aria-label="下个月" onClick={() => setMonth(addMonths(month, 1))}>
              <ChevronRight aria-hidden size={16} />
            </Button>
          </div>
          {todayDate && !isSameMonth(todayDate, month) && <Button type="button" variant="ghost" size="icon-sm" aria-label="回到本月"
            onClick={() => { previousMonth.current?.focus(); setMonth(todayDate); }}><BackToCurrentMonth aria-hidden size={16} /></Button>}
        </div>
        <Input type="text" className="w-[118px] h-7 text-xs" inputMode="numeric" maxLength={10} spellCheck={false}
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
  const activate = (trigger: HTMLButtonElement | null, click: () => void) => { trigger?.focus({ preventScroll: true }); click(); };
  const selectFromMenu = (click: () => void) => { selectedAction.current = true; activate(more.current, click); };

  if (isDesktop) {
    return <div className="flex flex-initial min-w-0 ml-auto items-center flex-nowrap gap-1.5">
      {breakAction && <Button type="button" variant="outline" size="sm" className={hdrBtn} disabled={breakAction.disabled}
        onClick={event => activate(event.currentTarget, breakAction.onClick)}
        aria-description={breakAction.active ? '点击提前结束休息' : undefined}>
        <Coffee size={15} aria-hidden data-icon="inline-start" />{breakAction.label}
      </Button>}
      <div className="day-plan-header-actions relative flex flex-initial min-w-0 flex-nowrap justify-end items-center gap-1.5" role="group" aria-label="当日操作">
        {review && <Button asChild variant="outline" size="sm" className={hdrBtn}>
          <Link to="/day/$date/review" params={{ date }}>查看复盘</Link>
        </Button>}
        {schedule && <Button type="button" variant="outline" size="sm" className={hdrBtn} aria-haspopup="dialog" disabled={schedule.disabled}
          data-day-overflow-action="schedule" onClick={event => activate(event.currentTarget, schedule.onClick)}>调整当日作息</Button>}
        {notes && <Button type="button" variant="outline" size="sm" className={hdrBtn} aria-haspopup="dialog" disabled={notes.disabled}
          onClick={event => activate(event.currentTarget, notes.onClick)}>备注</Button>}
        {create && <Button type="button" variant="outline" size="sm" className={addBtn}
          aria-haspopup={create.opensDialog ? 'dialog' : undefined}
          disabled={create.disabled} onClick={event => activate(event.currentTarget, create.onClick)}>{create.label}</Button>}
      </div>
    </div>;
  }

  return <div className="day-plan-header-actions relative flex flex-nowrap items-center justify-start md:justify-end md:ml-auto w-full md:w-auto gap-1.5" role="group" aria-label="当日操作">
    {create && <Button type="button" variant="outline" size="sm" className={`${addBtn} flex-auto md:flex-none`}
      aria-haspopup={create.opensDialog ? 'dialog' : undefined}
      disabled={create.disabled} onClick={event => activate(event.currentTarget, create.onClick)}>{create.label}</Button>}
    {timeline && <Button ref={timeline.triggerRef} type="button" variant="outline" size="sm" className={hdrBtn}
      aria-haspopup="dialog" aria-expanded={timeline.expanded} disabled={timeline.disabled}
      onClick={event => activate(event.currentTarget, timeline.onClick)}>
      <Clock3 aria-hidden size={14} />时间轴
    </Button>}
    <DropdownMenu.Root modal={false} onOpenChange={open => { if (open) selectedAction.current = false; }}>
      <DropdownMenu.Trigger asChild>
        <Button type="button" ref={more} variant="outline" size="sm" className={`${hdrBtn} pr-1.5`} aria-label="更多当日操作" data-day-overflow-action="more">
          更多<ChevronDown aria-hidden size={14} />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="panel list-menu z-50 min-w-32 max-h-[var(--radix-dropdown-menu-content-available-height)] overflow-auto p-1 rounded-[10px] text-[#212726] shadow-[0_0_0_1px_rgb(38_51_49/10%),0_4px_6px_-1px_rgb(0_0_0/10%)]" align="end" sideOffset={6}
          onPointerDownOutside={ignoreTriggerPointerOutside(more)}
          onCloseAutoFocus={event => { if (selectedAction.current) event.preventDefault(); selectedAction.current = false; }}>
          <DropdownMenu.Group>
            {review && <DropdownMenu.Item className="list-menu-item min-h-7 px-1.5 py-1 rounded-[10px] text-sm leading-5 no-underline data-[highlighted]:bg-[var(--color-page-day-selected)] data-[highlighted]:text-[var(--color-page-day-ink)]"
              onSelect={() => selectFromMenu(() => { void navigate({ to: '/day/$date/review', params: { date } }); })}>查看复盘</DropdownMenu.Item>}
            {schedule && <DropdownMenu.Item className="list-menu-item min-h-7 px-1.5 py-1 rounded-[10px] text-sm leading-5 no-underline data-[highlighted]:bg-[var(--color-page-day-selected)] data-[highlighted]:text-[var(--color-page-day-ink)] data-[disabled]:opacity-50" disabled={schedule.disabled}
              onSelect={() => selectFromMenu(schedule.onClick)}>调整当日作息</DropdownMenu.Item>}
            {notes && <DropdownMenu.Item className="list-menu-item min-h-7 px-1.5 py-1 rounded-[10px] text-sm leading-5 no-underline data-[highlighted]:bg-[var(--color-page-day-selected)] data-[highlighted]:text-[var(--color-page-day-ink)] data-[disabled]:opacity-50" disabled={notes.disabled}
              onSelect={() => selectFromMenu(notes.onClick)}>添加每日备注</DropdownMenu.Item>}
            {breakAction && <DropdownMenu.Item className="list-menu-item min-h-7 px-1.5 py-1 rounded-[10px] text-sm leading-5 no-underline data-[highlighted]:bg-[var(--color-page-day-selected)] data-[highlighted]:text-[var(--color-page-day-ink)] data-[disabled]:opacity-50" disabled={breakAction.disabled}
              onSelect={() => selectFromMenu(breakAction.onClick)}>{breakAction.label}</DropdownMenu.Item>}
          </DropdownMenu.Group>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  </div>;
}
