import { TZDate } from '@date-fns/tz';
import { format, formatISO } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { CalendarDays, ChevronDown } from 'lucide-react';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Calendar } from '../ui/calendar';
import { Input } from '../ui/input';
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '../ui/popover';
import './BusinessDatePicker.css';

const isoDate = z.iso.date();

function localDate(date: string) {
  return new TZDate(date + 'T00:00:00Z', 'UTC');
}

export function BusinessDatePicker({ value, label, today, onChange, onValidityChange, fullWidth, iconOnly, triggerText, disabled, latest }: {
  value: string;
  label: string;
  today?: string;
  onChange: (date: string) => void;
  onValidityChange?: (valid: boolean) => void;
  fullWidth?: boolean;
  iconOnly?: boolean;
  triggerText?: string;
  disabled?: boolean;
  latest?: string;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<{ original: string; text: string }>();
  const text = draft?.original === value ? draft.text : value;
  const invalid = !isoDate.safeParse(text).success;
  const showInvalid = !editing && invalid;

  useEffect(() => { setDraft(undefined); }, [value]);
  useEffect(() => { onValidityChange?.(!invalid); }, [invalid, onValidityChange]);

  function changeText(text: string) {
    const normalized = text.replace(/[–—]/g, '-');
    setDraft({ original: value, text: normalized });
    if (normalized !== value && isoDate.safeParse(normalized).success) onChange(normalized);
  }

  const selected = localDate(value);
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverAnchor asChild>
      <div className="business-date-picker" data-full-width={fullWidth || undefined} data-icon-only={iconOnly || undefined} data-invalid={showInvalid || undefined}>
        {!iconOnly && <Input type="text" inputMode="numeric" spellCheck={false} autoComplete="off" maxLength={10}
          aria-label={label} aria-invalid={showInvalid || undefined} value={text}
          onFocus={() => setEditing(true)} onBlur={() => setEditing(false)}
          onChange={(event) => changeText(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' && event.altKey) {
              event.preventDefault();
              setOpen(true);
            } else if (event.key === 'Escape' && draft) {
              event.preventDefault();
              setDraft(undefined);
            }
          }} />}
        {!iconOnly && !editing && !invalid && <span className="business-date-display" aria-hidden="true">{text.replaceAll('-', '–')}</span>}
        <PopoverTrigger asChild>
          <button type="button" aria-label="打开日期选择器" disabled={disabled}
            className={triggerText && 'business-date-text-trigger'}>
            <CalendarDays aria-hidden size={16} />{triggerText && <><span>{triggerText}</span><ChevronDown aria-hidden size={14} /></>}
          </button>
        </PopoverTrigger>
      </div>
    </PopoverAnchor>
    <PopoverContent className="business-date-popover" align="end" aria-label="选择业务日期"
      onOpenAutoFocus={(event) => event.preventDefault()}>
      <Calendar mode="single" required selected={selected} defaultMonth={selected} timeZone="UTC"
        today={today ? localDate(today) : undefined}
        disabled={latest ? { after: localDate(latest) } : undefined}
        modifiers={today ? undefined : { today: [] }}
        locale={zhCN} autoFocus
        labels={{
          labelNav: () => '月份导航',
          labelNext: () => '下个月',
          labelPrevious: () => '上个月',
          labelDayButton: (day, modifiers) => [
            format(day, 'PPPP', { locale: zhCN }), modifiers.today && '今天', modifiers.selected && '已选',
          ].filter(Boolean).join('，'),
        }}
        onSelect={(day) => {
          if (!day) return;
          setDraft(undefined);
          setOpen(false);
          onChange(formatISO(day, { representation: 'date' }));
        }} />
    </PopoverContent>
  </Popover>;
}
