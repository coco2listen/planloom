import { Ellipsis } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { Fragment, useEffect, useEffectEvent, useRef, useState, type ReactNode, type RefObject } from 'react';
import { ignoreTriggerPointerOutside } from '../../../components/common/keep-trigger-pointer';
import { Button } from '../../../components/ui/button';

export type GoalMenuDialog = {
  active: boolean;
  close: () => void;
  trigger: RefObject<HTMLButtonElement | null>;
};

export type GoalMenuEntry = {
  id: string;
  label: string;
  restoreOnMount?: boolean;
  render: (menu: GoalMenuDialog) => ReactNode;
};

export function GoalActionsMenu({ label, entries }: { label: string; entries: GoalMenuEntry[] }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const opening = useRef(false);
  const [visited, setVisited] = useState(false);
  const [selected, setSelected] = useState<string>();
  if (entries.length === 0) return null;
  return <>
    <DropdownMenu.Root modal={false} onOpenChange={open => { if (open) setVisited(true); }}>
      <DropdownMenu.Trigger asChild>
        <Button ref={trigger} className="goal-more-trigger" variant="outline" size="icon-sm" aria-label={label}>
          <Ellipsis size={16} aria-hidden="true" />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="panel goal-action-menu" align="end" sideOffset={4}
          onPointerDownOutside={ignoreTriggerPointerOutside(trigger)}
          onCloseAutoFocus={event => {
            if (opening.current) event.preventDefault();
            opening.current = false;
          }}>
          {entries.map(entry => <DropdownMenu.Item key={entry.id} onSelect={() => {
            opening.current = true;
            setSelected(entry.id);
          }}>{entry.label}</DropdownMenu.Item>)}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
    {entries.filter(entry => visited || entry.restoreOnMount).map(entry => <Fragment key={entry.id}>
      {entry.render({ active: selected === entry.id, close: () => setSelected(undefined), trigger })}
    </Fragment>)}
  </>;
}

export function useGoalMenuDialog(menu: GoalMenuDialog | undefined, open: () => void) {
  const openDialog = useEffectEvent(open);
  useEffect(() => {
    if (menu?.active) openDialog();
  }, [menu?.active]);
}
