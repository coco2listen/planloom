import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from 'cn';
import { Dialog as DialogRoot, DialogContent, DialogTitle } from '../ui/dialog';
import { Button } from '../ui/button';

export function Dialog({ title, close, children, open = true, onClosed, reading = false, overlayClassName, busy = false, initialFocus, restoreFocus, className, onEscapeKeyDown, design = false, showDesignClose = true, dismissOutside = false }: {
  title: string;
  close: () => void;
  children: ReactNode;
  open?: boolean;
  onClosed?: () => void;
  reading?: boolean;
  overlayClassName?: string;
  busy?: boolean;
  initialFocus?: () => HTMLElement | null;
  restoreFocus?: () => boolean;
  className?: string;
  onEscapeKeyDown?: (event: KeyboardEvent) => void;
  design?: boolean;
  dismissOutside?: boolean;
  showDesignClose?: boolean;
}) {
  const trigger = useRef<Element | null>(null);
  const surface = useRef<HTMLDivElement>(null);
  const exiting = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const node = surface.current;
    if (open && node && node === exiting.current && !node.contains(document.activeElement)) {
      // 退出反向时 FocusScope 继续挂载，需要主动恢复对话框内的焦点。
      const target = initialFocus?.() ?? node;
      target.focus({ preventScroll: true });
    }
    exiting.current = open ? null : node;
  }, [open, initialFocus]);

  return <DialogRoot open={open} onOpenChange={(open) => { if (!open && !busy) close(); }}>
    <DialogContent ref={surface} className={cn(design && 'ui-theme ui-dialog', reading && 'reading-surface', className)} showCloseButton={false} aria-describedby={undefined}
      overlayClassName={cn(design && 'ui-dialog-scrim', reading && 'reading-surface', overlayClassName)}
      onEscapeKeyDown={onEscapeKeyDown}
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
        if (restoreFocus?.() !== false && trigger.current instanceof HTMLElement && trigger.current.isConnected) {
          trigger.current.focus({ preventScroll: true });
        }
        if (!open) onClosed?.();
      }}
      onInteractOutside={(event) => { if (!dismissOutside || busy) event.preventDefault(); }}>
      <div className={design ? 'ui-dialog-stack' : 'stack'}>
        {design ? <header className="ui-dialog-header">
          <DialogTitle>{title}</DialogTitle>
          {showDesignClose && <Button type="button" variant="ghost" size="icon-sm" aria-label="关闭" disabled={busy} onClick={close}>
            <X size={16} aria-hidden="true" />
          </Button>}
        </header> : <DialogTitle>{title}</DialogTitle>}
        {children}
      </div>
    </DialogContent>
  </DialogRoot>;
}
