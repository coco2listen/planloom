import { createContext, useContext, useId, useLayoutEffect, useRef, type MouseEvent, type ReactNode, type RefObject } from 'react';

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

const FrameContext = createContext<{ titleId: string; focus: RefObject<(() => void) | null> } | null>(null);

export function RulesDialogFrame({ children, open = true, confirm = false }: {
  children: ReactNode; open?: boolean; confirm?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const focus = useRef<(() => void) | null>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const node = dialog.current!;
    const opener = document.activeElement;
    node.toggleAttribute('data-confirm-motion', confirm && pointerOpening);
    node.showModal();
    focus.current?.();
    let fade: Animation | undefined;
    if (!confirm && pointerOpening && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      fade = node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'cubic-bezier(.23,1,.32,1)' });
    }
    return () => {
      fade?.cancel();
      node.close();
      if (opener instanceof HTMLElement && opener.isConnected && document.activeElement === document.body) {
        opener.focus({ preventScroll: true });
      }
    };
  }, [open, confirm]);

  function dismiss() { dialog.current?.querySelector<HTMLButtonElement>('.record-close')?.click(); }
  return <FrameContext.Provider value={{ titleId, focus }}>
    <dialog ref={dialog} className="rules-dialog record-dialog" aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); dismiss(); }}
      onClick={event => {
        if (event.target !== event.currentTarget) return;
        const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dismiss();
      }}>{children}</dialog>
  </FrameContext.Provider>;
}

export function RulesDialog(props: RulesDialogProps & { confirm?: boolean; open?: boolean }) {
  const frame = useContext(FrameContext);
  return frame ? <RulesDialogStep {...props} />
    : <RulesDialogFrame open={props.open} confirm={props.confirm}><RulesDialogStep {...props} /></RulesDialogFrame>;
}

function RulesDialogStep({ title, hideTitle, busy, onClose, initialFocus, children }: RulesDialogProps) {
  const { titleId, focus } = useContext(FrameContext)!;
  const close = useRef<HTMLButtonElement>(null);
  const focusAtOpen = useRef(initialFocus);
  useLayoutEffect(() => {
    const target = () => {
      const initial = focusAtOpen.current?.();
      initial?.focus({ preventScroll: true });
      if (!initial || document.activeElement !== initial) close.current?.focus({ preventScroll: true });
    };
    focus.current = target;
    if (close.current?.closest('dialog')?.open) target();
    return () => { focus.current = null; };
  }, [focus]);

  return <>
    <header className="record-dialog-header">
      <h2 id={titleId} className={hideTitle ? 'sr-only' : undefined}>{title}</h2>
      <button ref={close} type="button" className="record-close" aria-label="关闭" disabled={busy} onClick={onClose}>×</button>
    </header>
    <div className="record-dialog-body" aria-busy={busy || undefined}>{children}</div>
  </>;
}
