import { useEffect, useId, useRef, type ReactNode } from 'react';

export function Dialog({ title, close, children, busy = false }: {
  title: string;
  close: () => void;
  children: ReactNode;
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    const trigger = document.activeElement;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, []);

  return <dialog ref={ref} className="panel app-dialog" aria-labelledby={titleId}
    onCancel={(event) => { event.preventDefault(); if (!busy) close(); }}>
    <div className="stack">
      <h2 id={titleId} className="section-title">{title}</h2>
      {children}
    </div>
  </dialog>;
}
