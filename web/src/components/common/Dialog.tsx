import { useRef, type ReactNode } from 'react';
import { Dialog as DialogRoot, DialogContent, DialogTitle } from '../ui/dialog';

export function Dialog({ title, close, children, busy = false }: {
  title: string;
  close: () => void;
  children: ReactNode;
  busy?: boolean;
}) {
  const trigger = useRef<Element | null>(null);

  return <DialogRoot open onOpenChange={(open) => { if (!open && !busy) close(); }}>
    <DialogContent showCloseButton={false} aria-describedby={undefined}
      onOpenAutoFocus={() => { trigger.current = document.activeElement; }}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        if (trigger.current instanceof HTMLElement && trigger.current.isConnected) trigger.current.focus();
      }}
      onInteractOutside={(event) => event.preventDefault()}>
      <div className="stack">
        <DialogTitle>{title}</DialogTitle>
        {children}
      </div>
    </DialogContent>
  </DialogRoot>;
}
