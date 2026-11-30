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

// ReUI c-combobox-6 按地区组织结果，时区标识仍用作保存值。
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
      // 同一表单的按钮应先收到点击，避免按下时关闭列表导致按钮移位。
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
      <InputGroup className="settings-time-zone-input">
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
    {open && !loading && <div className="settings-time-zone-results">
      <Combobox.Empty className="settings-time-zone-empty">没有匹配的时区</Combobox.Empty>
      <Combobox.List className="settings-time-zone-list">
        {(group: (typeof groups)[number]) => <Combobox.Group key={group.value} items={group.items}>
          <Combobox.GroupLabel className="settings-time-zone-group">{group.value}</Combobox.GroupLabel>
          <Combobox.Collection>
            {(item: TimeZone) => <Combobox.Item key={item.zoneId} value={item} className="settings-time-zone-option">
              {timeZoneLabel(item)}
              <Combobox.ItemIndicator className="settings-time-zone-indicator"><Check aria-hidden="true" /></Combobox.ItemIndicator>
            </Combobox.Item>}
          </Combobox.Collection>
        </Combobox.Group>}
      </Combobox.List>
    </div>}
  </Combobox.Root>;
}
