import { useRef, type ReactNode } from 'react';
import { Dialog as DialogRoot, DialogContent, DialogTitle } from '../ui/dialog';

export function Dialog({ title, close, children, busy = false, initialFocus, className }: {
  title: string;
  close: () => void;
  children: ReactNode;
  busy?: boolean;
  initialFocus?: () => HTMLElement | null;
  className?: string;
}) {
  const trigger = useRef<Element | null>(null);

  return <DialogRoot open onOpenChange={(open) => { if (!open && !busy) close(); }}>
    <DialogContent className={className} showCloseButton={false} aria-describedby={undefined}
      onOpenAutoFocus={(event) => {
        trigger.current = document.activeElement;
        const target = initialFocus?.();
        if (target) {
          event.preventDefault();
          target.focus();
        }
      }}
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
