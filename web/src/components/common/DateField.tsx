import { TZDate } from '@date-fns/tz';
import { formatISO } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { CalendarDays } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../ui/button';
import { Calendar } from '../ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import './date-field.css';

const isoDate = /^\d{4}-\d{2}-\d{2}$/;

export function DateField({ id, name, value, onChange, disabled, required, min, max, ariaLabel, editField, invalid, describedBy }: {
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
}) {
  const [open, setOpen] = useState(false);
  const selected = isoDate.test(value) ? new TZDate(value + 'T00:00:00Z', 'UTC') : undefined;
  const before = min && isoDate.test(min) ? new TZDate(min + 'T00:00:00Z', 'UTC') : undefined;
  const after = max && isoDate.test(max) ? new TZDate(max + 'T00:00:00Z', 'UTC') : undefined;
  const disabledDays = before && after ? { before, after } : before ? { before } : after ? { after } : undefined;
  return <span className="date-field">
    <input id={id} name={name} data-edit-field={editField} type="text" inputMode="numeric" autoComplete="off"
      placeholder="YYYY-MM-DD" pattern="\d{4}-\d{2}-\d{2}" minLength={10} maxLength={10}
      required={required} disabled={disabled} aria-label={ariaLabel} aria-invalid={invalid || undefined} aria-describedby={describedBy} value={value}
      onChange={event => onChange(event.target.value)} />
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="选择日期" disabled={disabled}>
          <CalendarDays size={15} aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="date-field-popover">
        <Calendar mode="single" required selected={selected} defaultMonth={selected} disabled={disabledDays} timeZone="UTC"
          onSelect={day => {
            if (!day) return;
            onChange(formatISO(day, { representation: 'date' }));
            setOpen(false);
          }} locale={zhCN} weekStartsOn={1} />
      </PopoverContent>
    </Popover>
  </span>;
}
