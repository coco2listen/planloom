import { TZDate } from '@date-fns/tz';
import { formatISO } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { CalendarDays } from 'lucide-react';
import { useState } from 'react';
import { z } from 'zod';
import { useCurrentBusinessDate } from '../../features/settings/api/app-shell';
import { Button } from '../ui/button';
import { Calendar } from '../ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import './date-field.css';

const isoDate = z.iso.date();

export function calendarDate(value?: string) {
  return value && isoDate.safeParse(value).success ? new TZDate(value + 'T00:00:00Z', 'UTC') : undefined;
}

export function DateField({ id, name, value, onChange, disabled, required, min, max, ariaLabel, editField, invalid, describedBy, inline = false }: {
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
}) {
  const today = useCurrentBusinessDate() ?? formatISO(new Date(), { representation: 'date' });
  const year = Number(today.slice(0, 4));
  const [open, setOpen] = useState(false);
  const selected = calendarDate(value);
  const [month, setMonth] = useState<Date>(() => selected ?? new TZDate(today + 'T00:00:00Z', 'UTC'));
  const before = calendarDate(min);
  const after = calendarDate(max);
  const disabledDays = [...(before ? [{ before }] : []), ...(after ? [{ after }] : [])];

  const calendarNode = (
    <div className="date-field-cal-shell">
      <div className="date-field-cal-bar">
        <span className="date-field-cal-hint">{value || '选择日期'}</span>
        <div className="date-field-cal-actions">
          <button
            type="button"
            className="date-field-today-btn"
            disabled={disabled || Boolean((min && today < min) || (max && today > max))}
            onClick={() => {
              setMonth(new TZDate(today + 'T00:00:00Z', 'UTC'));
              onChange(today);
              setOpen(false);
            }}
          >
            今天
          </button>
          {!required && value && (
            <button
              type="button"
              className="date-field-clear-btn"
              disabled={disabled}
              onClick={() => {
                onChange('');
                setOpen(false);
              }}
            >
              清空
            </button>
          )}
        </div>
      </div>
      <Calendar
        mode="single"
        captionLayout="dropdown"
        startMonth={before ?? new TZDate(Math.min(year - 100, selected?.getFullYear() ?? year), 0, 1, 'UTC')}
        endMonth={after ?? new TZDate(Math.max(year + 100, selected?.getFullYear() ?? year), 11, 31, 'UTC')}
        month={month}
        onMonthChange={setMonth}
        selected={selected}
        disabled={disabled || disabledDays}
        timeZone="UTC"
        locale={zhCN}
        weekStartsOn={1}
        labels={{
          labelPrevious: () => '上个月',
          labelNext: () => '下个月',
          labelMonthDropdown: () => '选择月份',
          labelYearDropdown: () => '选择年份',
        }}
        onSelect={day => {
          if (!day) return;
          const iso = formatISO(day, { representation: 'date' });
          onChange(iso);
          setMonth(day);
          setOpen(false);
        }}
      />
    </div>
  );

  const input = (
    <input
      id={id}
      name={name}
      data-edit-field={editField}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder="YYYY-MM-DD"
      pattern="\d{4}-\d{2}-\d{2}"
      minLength={10}
      maxLength={10}
      required={required}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      value={value}
      onChange={event => onChange(event.target.value)}
    />
  );

  if (inline) {
    return (
      <div className="date-field-inline-wrap">
        <span className="date-field">
          {input}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="date-field-trigger"
            aria-label={open ? '收起日历' : '选择日期'}
            aria-expanded={open}
            disabled={disabled}
            onClick={() => {
              if (!open && selected) setMonth(selected);
              setOpen(prev => !prev);
            }}
          >
            <CalendarDays size={15} aria-hidden="true" />
          </Button>
        </span>
        <div className="md1-disclosure date-field-inline-disclosure" data-open={open ? 'true' : 'false'}>
          <div className="md1-disclosure-inner">
            {open && <div className="date-field-inline-panel">{calendarNode}</div>}
          </div>
        </div>
      </div>
    );
  }

  return (
    <span className="date-field">
      {input}
      <Popover open={open} onOpenChange={next => {
        if (next && selected) setMonth(selected);
        setOpen(next);
      }}>
        <PopoverTrigger asChild>
          <Button type="button" variant="ghost" size="icon-sm" className="date-field-trigger" aria-label="选择日期" disabled={disabled}>
            <CalendarDays size={15} aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="date-field-popover">
          {calendarNode}
        </PopoverContent>
      </Popover>
    </span>
  );
}
