import { addDays, formatISO } from 'date-fns';
import { TZDate } from '@date-fns/tz';
import { useRef, useState, type Ref } from 'react';
import { z } from 'zod';
import { cn } from 'cn';
import { displayMonthDay } from '../../lib/business-time';

const QUICK_TIMES = ['09:00', '12:00', '14:00', '18:00', '21:00', '23:00'];

function parseLocalValue(value: string | undefined, fallbackDate: string) {
  if (!value || !value.includes('T')) return { date: fallbackDate, time: '' };
  const [date, rawTime] = value.split('T');
  return { date: date || fallbackDate, time: (rawTime || '').slice(0, 5) };
}

export function ChineseBusinessTimeInput({
  value, onChange, businessDate, label, name, required, disabled, invalid, showQuickPicks = false, inputRef, latestDate, compact = false,
}: {
  value?: string;
  onChange: (nextLocal: string) => void;
  businessDate: string;
  label: string;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  showQuickPicks?: boolean;
  inputRef?: Ref<HTMLInputElement>;
  latestDate?: string;
  compact?: boolean;
}) {
  const [emptyDate, setEmptyDate] = useState(businessDate);
  const [dateDraft, setDateDraft] = useState<string>();
  const otherDateInput = useRef<HTMLInputElement>(null);
  const nextDate = formatISO(addDays(new TZDate(`${businessDate}T12:00:00Z`, 'UTC'), 1), { representation: 'date' });
  const parsed = parseLocalValue(value, businessDate);
  const activeDate = value ? parsed.date : emptyDate;
  const acceptsLaterDate = latestDate != null && latestDate > nextDate;

  function emit(targetDate: string, rawTime: string) {
    const clean = rawTime.replace(/[^\d:]/g, '').slice(0, 5);
    if (!clean) {
      setEmptyDate(targetDate);
      onChange('');
      return;
    }
    onChange(`${targetDate}T${clean}`);
  }

  function switchDay(nextDayFlag: boolean) {
    setDateDraft(undefined);
    otherDateInput.current?.setCustomValidity('');
    const targetDate = nextDayFlag ? nextDate : businessDate;
    onChange(`${targetDate}T${parsed.time || (nextDayFlag ? '00:30' : '09:00')}`);
  }

  const dayBtnCls = 'border-0 bg-transparent text-[#4b5563] text-xs leading-[1.2] px-2 py-1 min-h-[26px] rounded-md cursor-pointer whitespace-nowrap transition-colors aria-[pressed=true]:bg-[#ece5fa] aria-[pressed=true]:text-[#4e3b65] aria-[pressed=true]:font-semibold';

  return (
    <div className="flex flex-col gap-1.5 min-w-0" data-invalid={invalid || undefined}>
      {acceptsLaterDate && <label className="field">
        结束日期（年-月-日）
        <input ref={otherDateInput} type="text" inputMode="numeric" maxLength={10} required disabled={disabled}
          placeholder="YYYY-MM-DD" value={dateDraft ?? activeDate}
          onChange={event => {
            const input = event.currentTarget;
            const date = input.value;
            const valid = z.iso.date().safeParse(date).success && date >= businessDate && date <= latestDate;
            input.setCustomValidity(valid ? '' : `请输入 ${businessDate} 至 ${latestDate} 之间的日期。`);
            setDateDraft(date);
            if (valid) emit(date, parsed.time);
          }} />
      </label>}
      <div className={cn("flex items-center gap-1.5", compact ? "day-schedule-time-input" : "flex-wrap")}>
        {!compact && <div className="inline-flex items-center border border-[#e3dfd7] rounded-lg bg-[#faf7f2] p-0.5 gap-0.5" role="group" aria-label={`${label}业务日归属`}>
          <button type="button" className={dayBtnCls} aria-pressed={activeDate === businessDate} disabled={disabled}
            onClick={() => switchDay(false)}>当日 {displayMonthDay(businessDate)}</button>
          <button type="button" className={dayBtnCls} aria-pressed={activeDate === nextDate} disabled={disabled}
            onClick={() => switchDay(true)}>次日 {displayMonthDay(nextDate)}</button>
        </div>}
        <input ref={inputRef} data-edit-field={name} name={name} type="text" inputMode="numeric" placeholder="HH:MM"
          pattern="([01]\d|2[0-3]):[0-5]\d" maxLength={5} autoComplete="off" spellCheck={false}
          required={required} disabled={disabled} aria-label={`${label}时刻（24小时制 HH:MM）`}
          aria-invalid={invalid || undefined}
          className={`w-[88px] min-h-8 px-2.5 py-1 border rounded-lg bg-white text-[#1f2124] text-sm tabular-nums tracking-[0.02em] focus-visible:outline-2 focus-visible:outline-[#7d5fb0] focus-visible:outline-offset-1 focus-visible:border-[#7d5fb0] ${invalid ? 'border-[#c2410c]' : 'border-[#d8d3c9]'}`}
          value={parsed.time}
          onChange={e => emit(activeDate, e.currentTarget.value)}
          onBlur={e => {
            const raw = e.currentTarget.value.trim();
            if (/^\d{4}$/.test(raw)) emit(activeDate, `${raw.slice(0, 2)}:${raw.slice(2)}`);
            else if (/^\d:\d{2}$/.test(raw)) emit(activeDate, `0${raw}`);
          }} />
        {compact && <button type="button" className="day-schedule-overnight" aria-label={`${label}次日`}
          aria-pressed={activeDate === nextDate} disabled={disabled} onClick={() => switchDay(activeDate !== nextDate)}>
          {activeDate === nextDate ? '+1d' : '当日'}
        </button>}
      </div>
      {showQuickPicks && !disabled && (
        <div className="flex flex-wrap gap-1" role="group" aria-label={`${label}快捷时刻`}>
          {QUICK_TIMES.map(qt => (
            <button key={qt} type="button" aria-pressed={parsed.time === qt} onClick={() => emit(activeDate, qt)}
              className="border border-[#e3dfd7] bg-white text-[#4b5563] text-xs tabular-nums px-2 py-0.5 min-h-6 rounded-full cursor-pointer aria-[pressed=true]:border-[#c8b6eb] aria-[pressed=true]:bg-[#ece5fa] aria-[pressed=true]:text-[#4e3b65] aria-[pressed=true]:font-semibold">
              {qt}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
