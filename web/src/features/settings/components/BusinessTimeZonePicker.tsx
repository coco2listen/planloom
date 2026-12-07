import { Combobox } from '@base-ui/react/combobox';
import { Check, ChevronDown, LoaderCircle } from 'lucide-react';
import { useId, useMemo, useState, type ReactNode, type RefObject } from 'react';
import { Field, FieldLabel } from '../../../components/ui/field';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '../../../components/ui/input-group';
import type { TimeZoneListVO } from '../types/settings';

type TimeZone = Omit<TimeZoneListVO['items'][number], 'offsetMinutes'>;

const regionLabels: Record<string, string> = {
  Africa: '非洲', America: '美洲', Antarctica: '南极洲', Arctic: '北极地区',
  Asia: '亚洲', Atlantic: '大西洋', Australia: '澳大利亚', Europe: '欧洲',
  Indian: '印度洋', Pacific: '太平洋',
};

function timeZoneLabel(zone: TimeZone) {
  return zone.displayName ? `${zone.zoneId} · ${zone.displayName}` : zone.zoneId;
}

function groupTimeZones(items: TimeZone[]) {
  const groups = new Map<string, TimeZone[]>();
  for (const item of items) {
    const region = regionLabels[item.zoneId.split('/')[0]] ?? '其他时区';
    const known = groups.get(region);
    if (known) known.push(item);
    else groups.set(region, [item]);
  }
  return Array.from(groups, ([value, items]) => ({ value, items }));
}

export function BusinessTimeZonePicker({ items, value, disabled, loading, inputRef, open, onOpenChange, onChange, children }: {
  items: TimeZone[]; value: string; disabled: boolean; loading: boolean;
  inputRef: RefObject<HTMLInputElement | null>; children: ReactNode;
  open: boolean; onOpenChange: (open: boolean) => void; onChange: (zoneId: string) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState<string>();
  const groups = useMemo(() => groupTimeZones(items), [items]);
  const zone = items.find(item => item.zoneId === value) ?? { zoneId: value, displayName: '' };
  const Icon = loading ? LoaderCircle : ChevronDown;

  return <Combobox.Root items={groups} value={zone} disabled={disabled} open={open && !loading}
    inputValue={open && query !== undefined ? query : timeZoneLabel(zone)}
    onInputValueChange={(input, details) => {
      if (details.reason === 'input-change') setQuery(input);
    }}
    onOpenChange={(next, details) => {
      const target = details.event.target;
      const button = target instanceof Element ? target.closest('button') : null;
      if (details.reason === 'outside-press' && button?.form && button.form === inputRef.current?.form) {
        details.cancel();
        return;
      }
      if (!next || details.reason !== 'input-change') setQuery(undefined);
      onOpenChange(next);
    }} itemToStringLabel={timeZoneLabel}
    isItemEqualToValue={(item, selected) => item.zoneId === selected.zoneId}
    onValueChange={item => { if (item) onChange(item.zoneId); }}>
    <Field>
      <FieldLabel htmlFor={id}>业务时区</FieldLabel>
      <InputGroup className="min-h-9 border-[var(--color-border-strong)] bg-[var(--color-card)] [&_[data-slot=input-group-control]]:border-0 [&_[data-slot=input-group-control]]:bg-transparent [&_[data-slot=input-group-control]]:outline-none [&_[data-slot=input-group-addon]]:mr-0 [&_[data-slot=button]]:min-h-0 [&_[data-slot=button]]:border-transparent [&_[data-slot=button]]:bg-transparent">
        <Combobox.Input id={id} ref={inputRef} render={<InputGroupInput />} readOnly={loading} aria-busy={loading || undefined}
          onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }} />
        <InputGroupAddon align="inline-end">
          <Combobox.Trigger disabled={loading} aria-label="展开业务时区" render={<InputGroupButton variant="ghost" size="icon-sm" />}>
            <Icon aria-hidden="true" className={loading ? 'animate-spin motion-reduce:animate-none' : undefined} />
          </Combobox.Trigger>
        </InputGroupAddon>
      </InputGroup>
    </Field>
    {children}
    {open && !loading && <div className="flex flex-col col-start-1 min-h-0 self-stretch overflow-hidden border border-[var(--color-border)] rounded-[var(--radius-lg)] bg-[var(--color-card)] text-[var(--color-foreground)] shadow-[var(--shadow-ui-popover)]">
      <Combobox.Empty className="p-2 text-[var(--color-ui-secondary)] empty:hidden">没有匹配的时区</Combobox.Empty>
      <Combobox.List className="min-h-0 max-h-64 [@media(max-height:520px)]:max-h-[clamp(3rem,20dvh,6rem)] overflow-y-auto overscroll-contain p-1 data-[empty]:p-0">
        {(group: (typeof groups)[number]) => <Combobox.Group key={group.value} items={group.items}>
          <Combobox.GroupLabel className="p-2 text-[var(--color-ui-secondary)] text-[var(--text-ui-caption)]">{group.value}</Combobox.GroupLabel>
          <Combobox.Collection>
            {(item: TimeZone) => <Combobox.Item key={item.zoneId} value={item} className="relative rounded-[var(--radius-md)] py-1 pr-6 pl-2 [overflow-wrap:anywhere] cursor-default data-[highlighted]:bg-[var(--color-settings-action-fill)] data-[highlighted]:text-[var(--color-settings-action-ink)]">
              {timeZoneLabel(item)}
              <Combobox.ItemIndicator className="absolute top-1/2 right-2 -translate-y-1/2 [&_svg]:w-4 [&_svg]:h-4"><Check aria-hidden="true" /></Combobox.ItemIndicator>
            </Combobox.Item>}
          </Combobox.Collection>
        </Combobox.Group>}
      </Combobox.List>
    </div>}
  </Combobox.Root>;
}
