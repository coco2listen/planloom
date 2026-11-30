import { Check, ChevronDown } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useRef } from 'react';
import { ignoreTriggerPointerOutside } from './keep-trigger-pointer';
import './list-filters.css';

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
