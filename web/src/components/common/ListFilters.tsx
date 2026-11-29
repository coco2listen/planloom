import { Check, ChevronDown, X } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useRef, useState } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { ignoreTriggerPointerOutside } from './keep-trigger-pointer';
import './list-filters.css';

export function MultiFilter({ label, values, selected, disabled, onChange, clear, normalize = value => value.toLowerCase(), note }: {
  label: string;
  values: Record<string, string>;
  selected: string[];
  disabled: boolean;
  onChange: (next: string[]) => void;
  clear: () => void;
  normalize?: (value: string) => string;
  note?: string;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  return <div className="list-filter-chip" data-applied={selected.length > 0}>
    <DropdownMenu.Root>
      <DropdownMenu.Trigger ref={trigger} className="list-filter-trigger" disabled={disabled}>
        {label}{selected.length > 0 && '：' + selected.map(value => values[value] ?? values[value.toUpperCase()]).join('、')}
        <ChevronDown size={14} aria-hidden="true" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="panel list-menu" align="start" sideOffset={4}
          onPointerDownOutside={ignoreTriggerPointerOutside(trigger)}
          onCloseAutoFocus={event => {
            event.preventDefault();
            trigger.current?.focus({ preventScroll: true });
          }}>
          {Object.entries(values).map(([key, text]) => {
            const value = normalize(key);
            return <DropdownMenu.CheckboxItem className="list-menu-item" key={value} checked={selected.includes(value)}
              onSelect={event => event.preventDefault()}
              onCheckedChange={checked => onChange(checked ? [...selected, value] : selected.filter(item => item !== value))}>
              <DropdownMenu.ItemIndicator><Check size={14} /></DropdownMenu.ItemIndicator>{text}
            </DropdownMenu.CheckboxItem>;
          })}
          {note && <DropdownMenu.Label className="muted list-menu-note">{note}</DropdownMenu.Label>}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
    {selected.length > 0 && <button className="list-plain-button list-clear-chip" disabled={disabled}
      aria-label={'清除' + label} onClick={clear}><X size={14} /></button>}
  </div>;
}

export function SelectMenu({ label, accessibleLabel, values, current, disabled, onChange, align }: {
  label: string;
  accessibleLabel?: string;
  values: Record<string, string>;
  current: string;
  disabled: boolean;
  onChange: (next: string) => void;
  align: 'start' | 'end';
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  return <DropdownMenu.Root>
    <DropdownMenu.Trigger ref={trigger} className="list-filter-trigger" aria-label={accessibleLabel} disabled={disabled}>{label}<ChevronDown size={14} aria-hidden="true" /></DropdownMenu.Trigger>
    <DropdownMenu.Portal>
      <DropdownMenu.Content className="panel list-menu" align={align} sideOffset={4}
        onPointerDownOutside={ignoreTriggerPointerOutside(trigger)}>
        <DropdownMenu.RadioGroup value={current} onValueChange={onChange}>
          {Object.entries(values).map(([key, text]) => <DropdownMenu.RadioItem className="list-menu-item" key={key} value={key}>
            <DropdownMenu.ItemIndicator><Check size={14} /></DropdownMenu.ItemIndicator>{text}
          </DropdownMenu.RadioItem>)}
        </DropdownMenu.RadioGroup>
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>;
}

export function DeadlineFilter<Deadline extends string>({ label, values, deadline, deadlineFrom, deadlineTo, change, disabled }: {
  label: string;
  values: Record<Deadline, string>;
  deadline?: Deadline;
  deadlineFrom?: string;
  deadlineTo?: string;
  change: (next?: Deadline, from?: string, to?: string) => void;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [range, setRange] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  return <div className="list-filter-chip" data-applied={!!deadline}>
    <Popover open={open} onOpenChange={value => {
      if (value) {
        setRange(deadline === 'RANGE');
        setFrom(deadlineFrom ?? '');
        setTo(deadlineTo ?? '');
      }
      setOpen(value);
    }}>
      <PopoverTrigger className="list-filter-trigger" disabled={disabled}>
        {label}{deadline === 'RANGE' ? `：${deadlineFrom} 至 ${deadlineTo}`
          : deadline ? '：' + values[deadline] : ''}<ChevronDown size={14} aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="start" className="list-menu">
        <fieldset aria-label={label + '日期'}>
          {Object.entries({ '': '不限', ...values }).map(([value, label]) => <label className="list-menu-item" key={value}>
            <input type="radio" name="list-deadline" checked={(range ? 'RANGE' : deadline ?? '') === value}
              onChange={() => {
                if (value === 'RANGE') setRange(true);
                else { change(value as Deadline || undefined); setOpen(false); }
              }} />{label}
          </label>)}
        </fieldset>
        {range && <div className="list-range">
          <label>开始日期<input type="date" value={from} max={to || undefined} onChange={event => {
            setFrom(event.target.value);
            if (event.target.value && to && event.target.value <= to) change('RANGE' as Deadline, event.target.value, to);
          }} /></label>
          <label>结束日期<input type="date" value={to} min={from || undefined} onChange={event => {
            setTo(event.target.value);
            if (from && event.target.value >= from) change('RANGE' as Deadline, from, event.target.value);
          }} /></label>
        </div>}
      </PopoverContent>
    </Popover>
    {deadline && <button className="list-plain-button list-clear-chip" disabled={disabled}
      aria-label={'清除' + label} onClick={() => change(undefined)}><X size={14} /></button>}
  </div>;
}
