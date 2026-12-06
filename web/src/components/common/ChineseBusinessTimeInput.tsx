import { useRef, useState, type Ref } from 'react';
import { z } from 'zod';
import './chinese-business-time.css';

function shiftIsoDate(isoDate: string, days: number) {
  const d = new Date(`${isoDate}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function formatZhShortDate(isoDate: string) {
  const [, m, d] = isoDate.split('-').map(Number);
  if (!m || !d) return isoDate;
  return `${m}月${d}日`;
}

function parseLocalValue(value: string | undefined, fallbackDate: string) {
  if (!value || !value.includes('T')) {
    return { date: fallbackDate, time: '' };
  }
  const [date, rawTime] = value.split('T');
  return { date: date || fallbackDate, time: (rawTime || '').slice(0, 5) };
}

const QUICK_TIMES = ['09:00', '12:00', '14:00', '18:00', '21:00', '23:00'];

export function ChineseBusinessTimeInput({
  value,
  onChange,
  businessDate,
  label,
  name,
  required,
  disabled,
  invalid,
  showQuickPicks = false,
  inputRef,
  latestDate,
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
}) {
  const [emptyDate, setEmptyDate] = useState(businessDate);
  const [dateDraft, setDateDraft] = useState<string>();
  const otherDateInput = useRef<HTMLInputElement>(null);
  const nextDate = shiftIsoDate(businessDate, 1);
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
    const t = parsed.time || (nextDayFlag ? '00:30' : '09:00');
    onChange(`${targetDate}T${t}`);
  }

  return (
    <div className="ct1-time-field" data-invalid={invalid || undefined}>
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
      <div className="ct1-time-row">
        <div className="ct1-day-toggle" role="group" aria-label={`${label}业务日归属`}>
          <button
            type="button"
            className="ct1-day-btn"
            aria-pressed={activeDate === businessDate}
            disabled={disabled}
            onClick={() => switchDay(false)}
          >
            当日 {formatZhShortDate(businessDate)}
          </button>
          <button
            type="button"
            className="ct1-day-btn"
            aria-pressed={activeDate === nextDate}
            disabled={disabled}
            onClick={() => switchDay(true)}
          >
            次日 {formatZhShortDate(nextDate)}
          </button>
        </div>
        <input
          ref={inputRef}
          data-edit-field={name}
          name={name}
          type="text"
          inputMode="numeric"
          placeholder="HH:MM"
          pattern="([01]\d|2[0-3]):[0-5]\d"
          maxLength={5}
          autoComplete="off"
          spellCheck={false}
          required={required}
          disabled={disabled}
          aria-label={`${label}时刻（24小时制 HH:MM）`}
          aria-invalid={invalid || undefined}
          className="ct1-time-input"
          value={parsed.time}
          onChange={(e) => emit(activeDate, e.currentTarget.value)}
          onBlur={(e) => {
            const raw = e.currentTarget.value.trim();
            if (/^\d{4}$/.test(raw)) {
              emit(activeDate, `${raw.slice(0, 2)}:${raw.slice(2)}`);
            } else if (/^\d:\d{2}$/.test(raw)) {
              emit(activeDate, `0${raw}`);
            }
          }}
        />
      </div>
      {showQuickPicks && !disabled && (
        <div className="ct1-quick-picks" role="group" aria-label={`${label}快捷时刻`}>
          {QUICK_TIMES.map((qt) => (
            <button
              key={qt}
              type="button"
              className="ct1-quick-chip"
              aria-pressed={parsed.time === qt}
              onClick={() => emit(activeDate, qt)}
            >
              {qt}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
