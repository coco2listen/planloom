import { TZDate } from '@date-fns/tz';
import { formatISO } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { CalendarDays, ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { z } from 'zod';
import { useCurrentBusinessDate } from '../../features/settings/api/app-shell';
import { Button } from '../ui/button';
import { Calendar } from '../ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';

const isoDate = z.iso.date();

export function calendarDate(value?: string) {
  return value && isoDate.safeParse(value).success ? new TZDate(value + 'T00:00:00Z', 'UTC') : undefined;
}

const triggerCls = 'flex-none inline-flex items-center justify-center w-[34px] h-[34px] max-md:min-w-11 max-md:min-h-11 p-0 rounded-lg border border-[var(--color-page-day-control-border,#dce2df)] bg-[var(--color-page-day-control,#f8f7f4)] text-[var(--color-page-day-text,#1f2124)] aria-[expanded=true]:bg-[var(--color-brand,#ece5fa)] aria-[expanded=true]:border-[var(--color-primary,#6f5a8c)] aria-[expanded=true]:text-[var(--color-accent-foreground,#4e3b65)]';
const popoverCls = 'w-auto p-2.5 border border-[var(--color-border,#e5e8e7)] rounded-xl bg-[var(--color-card,#ffffff)] shadow-[var(--shadow-ui-popover)]';

export function DateField({ id, name, value, onChange, disabled, required, min, max, ariaLabel, editField, invalid, describedBy, inline = false, triggerText, today: todayProp }: {
  id?: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  required?: boolean;
  min?: string;
  max?: string;
  ariaLabel?: string;
  editField?: string;
  invalid?: boolean;
  describedBy?: string;
  inline?: boolean;
  triggerText?: string;
  today?: string;
}) {
  const today = todayProp ?? useCurrentBusinessDate() ?? formatISO(new Date(), { representation: 'date' });
  const year = Number(today.slice(0, 4));
  const [open, setOpen] = useState(false);
  const selected = calendarDate(value);
  const [month, setMonth] = useState<Date>(() => selected ?? new TZDate(today + 'T00:00:00Z', 'UTC'));
  const before = calendarDate(min);
  const after = calendarDate(max);
  const disabledDays = [...(before ? [{ before }] : []), ...(after ? [{ after }] : [])];

  const calendarNode = (
    <div className="grid gap-1.5 [&_[data-today=true]_button]:!bg-[#ece5fa] [&_[data-today=true]_button]:!text-[#4e3b65] [&_[data-today=true]_button]:!border [&_[data-today=true]_button]:!border-[#c9b5ea] [&_[data-today=true]_button]:!font-bold [&_.rdp-outside]:!opacity-35 [&_[data-outside=true]]:!opacity-35">
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[var(--color-divider,#eef0f0)]">
        <span className="text-xs font-medium text-[var(--color-muted-foreground,#5e6e6a)] tabular-nums">{value || '选择日期'}</span>
        <div className="inline-flex items-center gap-1.5">
          <button type="button"
            className="min-h-7 max-md:min-h-9 px-2.5 max-md:px-3 rounded-[7px] text-xs font-medium border border-[#d8cbec] bg-[var(--color-brand,#ece5fa)] text-[var(--color-accent-foreground,#4e3b65)]"
            disabled={disabled || Boolean((min && today < min) || (max && today > max))}
            onClick={() => { setMonth(new TZDate(today + 'T00:00:00Z', 'UTC')); onChange(today); setOpen(false); }}>今天</button>
          {!required && value && <button type="button"
            className="min-h-7 max-md:min-h-9 px-2.5 max-md:px-3 rounded-[7px] text-xs font-medium border border-[var(--color-page-day-control-border,#dce2df)] bg-[var(--color-page-day-control,#f8f7f4)] text-[var(--color-page-day-text,#1f2124)]"
            disabled={disabled} onClick={() => { onChange(''); setOpen(false); }}>清空</button>}
        </div>
      </div>
      <Calendar mode="single" captionLayout="dropdown"
        startMonth={before ?? new TZDate(Math.min(year - 100, selected?.getFullYear() ?? year), 0, 1, 'UTC')}
        endMonth={after ?? new TZDate(Math.max(year + 100, selected?.getFullYear() ?? year), 11, 31, 'UTC')}
        month={month} onMonthChange={setMonth} selected={selected} disabled={disabled || disabledDays}
        timeZone="UTC" locale={zhCN} weekStartsOn={1}
        labels={{ labelPrevious: () => '上个月', labelNext: () => '下个月', labelMonthDropdown: () => '选择月份', labelYearDropdown: () => '选择年份' }}
        onSelect={day => { if (!day) return; onChange(formatISO(day, { representation: 'date' })); setMonth(day); setOpen(false); }} />
    </div>
  );

  const input = (
    <input id={id} name={name} data-edit-field={editField} type="text" inputMode="numeric" autoComplete="off"
      placeholder="YYYY-MM-DD" pattern="\d{4}-\d{2}-\d{2}" minLength={10} maxLength={10}
      required={required} disabled={disabled} aria-label={ariaLabel} aria-invalid={invalid || undefined}
      aria-describedby={describedBy} className="flex-1 min-w-0 tabular-nums" value={value}
      onChange={event => onChange(event.target.value)} />
  );

  if (inline) {
    return (
      <div className="grid gap-1.5 min-w-0">
        <span className="inline-flex items-center gap-1 min-w-0 w-full">
          {input}
          <Button type="button" variant="ghost" size="icon-sm" className={triggerCls}
            aria-label={open ? '收起日历' : '选择日期'} aria-expanded={open} disabled={disabled}
            onClick={() => { if (!open && selected) setMonth(selected); setOpen(prev => !prev); }}>
            <CalendarDays size={15} aria-hidden="true" />
          </Button>
        </span>
        <div className="md1-disclosure" data-open={open ? 'true' : 'false'}>
          <div className="md1-disclosure-inner">
            {open && <div className="p-2.5 border border-[var(--color-page-day-control-border,#dce2df)] rounded-[10px] bg-[var(--color-card,#ffffff)]">{calendarNode}</div>}
          </div>
        </div>
      </div>
    );
  }

  if (triggerText) {
    return (
      <Popover open={open} onOpenChange={next => { if (next && selected) setMonth(selected); setOpen(next); }}>
        <PopoverTrigger asChild>
          <button type="button" aria-label={ariaLabel ?? '打开日期选择器'} disabled={disabled}
            className="inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 text-[13px] font-medium text-[var(--color-foreground)] hover:bg-[var(--color-muted)] disabled:opacity-50">
            <CalendarDays aria-hidden size={15} /><span>{triggerText}</span><ChevronDown aria-hidden size={14} />
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" className={popoverCls} aria-label="选择业务日期">{calendarNode}</PopoverContent>
      </Popover>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 min-w-0 w-full">
      {input}
      <Popover open={open} onOpenChange={next => { if (next && selected) setMonth(selected); setOpen(next); }}>
        <PopoverTrigger asChild>
          <Button type="button" variant="ghost" size="icon-sm" className={triggerCls} aria-label="选择日期" disabled={disabled}>
            <CalendarDays size={15} aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className={popoverCls}>{calendarNode}</PopoverContent>
      </Popover>
    </span>
  );
}
