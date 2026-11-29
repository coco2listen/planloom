import { useId, useLayoutEffect, useRef, type MouseEvent, type ReactNode } from 'react';

let pointerOpening = false;
let clearTrigger: number | undefined;

// 只在当前真实点击触发的打开动作中使用淡入。
export function captureDialogTrigger(event: MouseEvent<HTMLElement>) {
  const insideDialog = event.target instanceof Element && Boolean(event.target.closest('dialog[open]'));
  pointerOpening = event.nativeEvent.isTrusted && event.detail > 0 && !insideDialog;
  window.clearTimeout(clearTrigger);
  clearTrigger = window.setTimeout(() => { pointerOpening = false; }, 0);
}

interface RulesDialogProps {
  title: string;
  hideTitle?: boolean;
  onClose: () => void;
  children: ReactNode;
  busy?: boolean;
  initialFocus?: () => HTMLElement | null;
}

export function RulesDialog({ title, hideTitle = false, onClose, children, busy = false, initialFocus }: RulesDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const focusAtOpen = useRef(initialFocus);
  const closeButton = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const node = dialog.current!;
    const opener = document.activeElement;
    node.showModal();
    (focusAtOpen.current?.() ?? closeButton.current)?.focus({ preventScroll: true });
    let disposed = false;
    let fade: Animation | undefined;
    if (pointerOpening && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      queueMicrotask(() => {
        if (!disposed && node.open) {
          fade = node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'ease-out' });
        }
      });
    }
    return () => {
      disposed = true;
      fade?.cancel();
      node.close();
      if (opener instanceof HTMLElement && opener.isConnected && document.activeElement === document.body) {
        opener.focus({ preventScroll: true });
      }
    };
  }, []);

  return <dialog ref={dialog} className="rules-dialog record-dialog" aria-labelledby={titleId} aria-busy={busy || undefined}
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
    onClick={event => {
      if (busy || event.target !== event.currentTarget) return;
      const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) onClose();
    }}>
    <header className="record-dialog-header">
      <h2 id={titleId} className={hideTitle ? 'sr-only' : undefined}>{title}</h2>
      <button ref={closeButton} type="button" className="record-close" aria-label="关闭" disabled={busy} onClick={onClose}>×</button>
    </header>
    <div className="record-dialog-body">{children}</div>
  </dialog>;
}
