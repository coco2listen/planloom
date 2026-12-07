import { Ellipsis } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { Fragment, useRef, useState, type ReactNode, type RefObject } from 'react';
import { ignoreTriggerPointerOutside } from '../../../components/common/keep-trigger-pointer';
import { Button } from '../../../components/ui/button';

export type GoalMenuDialog = { active: boolean; close: () => void; trigger: RefObject<HTMLButtonElement | null> };
export type GoalMenuEntry = { id: string; label: string; destructive?: boolean; render: (menu: GoalMenuDialog) => ReactNode };

export function GoalActionsMenu({ label, entries }: { label: string; entries: GoalMenuEntry[] }) {
  const trigger = useRef<HTMLButtonElement>(null), opening = useRef(false);
  const [menuOpen, setMenuOpen] = useState(false), [visited, setVisited] = useState(false), [selected, setSelected] = useState<string>();
  if (entries.length === 0) return null;
  return <>
    <DropdownMenu.Root modal={false} open={menuOpen} onOpenChange={open => { setMenuOpen(open); if (open) setVisited(true); }}>
      <DropdownMenu.Trigger asChild>
        <Button ref={trigger} className="goal-more-trigger" variant="outline" size="icon-sm" aria-label={label}><Ellipsis size={16} aria-hidden="true" /></Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="panel goal-action-menu [&[data-handover=true][data-state=closed]]:!hidden [&[data-handover=true][data-state=closed]]:!transition-none"
          data-handover={opening.current ? 'true' : undefined} align="end" sideOffset={6} onPointerDownOutside={ignoreTriggerPointerOutside(trigger)}
          onCloseAutoFocus={e => { if (opening.current) e.preventDefault(); opening.current = false; }}>
          {entries.map(e => (
            <DropdownMenu.Item key={e.id} data-destructive={e.destructive || undefined}
              onSelect={() => { opening.current = true; setMenuOpen(false); setSelected(e.id); }}>{e.label}</DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
    {visited && entries.map(e => <Fragment key={e.id}>{e.render({ active: selected === e.id, close: () => setSelected(undefined), trigger })}</Fragment>)}
  </>;
}
