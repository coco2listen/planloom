import { cn } from 'cn';
import { CircleAlert, CircleCheck, Info, LoaderCircle, TriangleAlert, Unplug, X } from 'lucide-react';
import { createContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '../ui/button';
import { Skeleton } from '../ui/skeleton';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '../ui/alert-dialog';

type DesignAlertProps = { title: string; open?: boolean; fallbackFocus?: () => void; className?: string } & (
  | { kind: 'error' | 'warning'; objects?: ReactNode; onClose: () => void; action?: string; actionBusy?: boolean; confirm?: () => void }
  | { kind?: undefined; children?: ReactNode; action: string; confirm: () => void; cancel?: string; onCancel?: () => void; danger?: boolean; showIcon?: boolean }
);

export function DesignAlert(props: DesignAlertProps) {
  const { title, action, confirm, kind } = props;
  const actionRef = useRef<HTMLButtonElement>(null), trigger = useRef<HTMLElement | null>(null);
  const close = props.kind ? props.onClose : props.onCancel;
  const cancel = props.kind ? '关闭' : props.cancel;
  const children = props.kind ? undefined : props.children;
  const objects = props.kind ? props.objects : undefined;
  const busy = Boolean(props.kind && props.actionBusy);
  const Icon = kind ? TriangleAlert : !props.kind && props.showIcon ? CircleAlert : undefined;

  return <AlertDialog open={props.open ?? true} onOpenChange={open => { if (!open) close?.(); }}>
    <AlertDialogContent
      className={cn('ui-theme w-[min(400px,calc(100%-var(--spacing-ui-8)))] max-w-none max-h-[calc(100dvh-var(--spacing-ui-8))] overflow-auto gap-[var(--spacing-ui-2)] p-[var(--spacing-ui-6)] rounded-[var(--radius-ui-xl)] bg-[var(--color-ui-canvas)] shadow-[var(--shadow-ui-popover)]', props.className)}
      overlayClassName="bg-[var(--color-ui-scrim)] backdrop-blur-none" data-kind={kind}
      {...(!objects && !children ? { 'aria-describedby': undefined } : {})}
      onEscapeKeyDown={e => { if (!close || busy) e.preventDefault(); }}
      onOpenAutoFocus={e => {
        if (document.activeElement instanceof HTMLElement) trigger.current = document.activeElement;
        if (!close) { e.preventDefault(); actionRef.current?.focus(); }
      }}
      onCloseAutoFocus={e => {
        e.preventDefault();
        if (trigger.current?.isConnected && trigger.current !== document.body) trigger.current.focus({ preventScroll: true });
        if (document.activeElement === document.body) props.fallbackFocus?.();
      }}>
      {Icon && <span className={cn('grid place-items-center size-10 rounded-full', kind === 'warning' ? 'bg-[var(--color-ui-warning-soft)] text-[var(--color-ui-warning-strong)]' : 'bg-[var(--color-ui-danger-soft)] text-[var(--color-ui-danger-strong)]')}><Icon size={20} aria-hidden="true" /></span>}
      <AlertDialogTitle className="text-[var(--text-ui-dialog-title)] leading-[var(--leading-ui-dialog-title)] font-semibold">{title}</AlertDialogTitle>
      {children && <AlertDialogDescription className="text-[var(--color-ui-secondary)]">{children}</AlertDialogDescription>}
      {objects && <AlertDialogDescription asChild><ul className="grid gap-[var(--spacing-ui-2)] p-[var(--spacing-ui-3)] rounded-[var(--radius-ui-md)] bg-[var(--color-ui-muted)] text-[var(--color-ui-primary)] break-words">{objects}</ul></AlertDialogDescription>}
      <div className="flex flex-wrap justify-end gap-[var(--spacing-ui-2)] mt-[var(--spacing-ui-2)]">
        {cancel && <AlertDialogCancel disabled={busy}>{cancel}</AlertDialogCancel>}
        {action && confirm && <Button ref={actionRef} type="button" variant={!props.kind && props.danger ? 'destructive' : 'default'} disabled={busy} onClick={confirm}>
          {busy && <LoaderCircle size={14} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />}{action}
        </Button>}
      </div>
    </AlertDialogContent>
  </AlertDialog>;
}

export function DesignLoading() {
  const [showSkeleton, setShowSkeleton] = useState(false);
  useEffect(() => { const t = window.setTimeout(() => setShowSkeleton(true), 300); return () => window.clearTimeout(t); }, []);
  return <>
    <div className="ui-top-progress" role="progressbar" aria-label="正在加载" />
    {showSkeleton && <div className="ui-loading grid gap-[var(--spacing-ui-6)]" aria-hidden="true">
      <Skeleton className="w-24 h-[26px] bg-[var(--color-ui-muted)]" />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,230px),320px))] gap-[var(--spacing-ui-6)]">
        {[0, 1, 2].map(i => <div className="grid gap-[var(--spacing-ui-3)] p-[var(--spacing-ui-5)] border border-[var(--color-ui-subtle)] rounded-[var(--radius-ui-lg)] bg-[var(--color-ui-surface)]" key={i}>
          <Skeleton className="w-[120px] h-3 bg-[var(--color-ui-muted)]" />
          <Skeleton className="w-full h-3 bg-[var(--color-ui-muted)]" />
          <Skeleton className="w-4/5 h-3 bg-[var(--color-ui-muted)]" />
          <Skeleton className="w-24 h-[30px] bg-[var(--color-ui-muted)]" />
        </div>)}
      </div>
    </div>}
  </>;
}

export type DesignBannerState = { kind: 'offline'; dataUpdatedAt: number; retry: () => void; retrying?: boolean } | { kind: 'restored' };

export function DesignConnectionBanner({ state }: { state?: DesignBannerState }) {
  if (!state) return null;
  const offline = state.kind === 'offline';
  const readAt = offline && state.dataUpdatedAt ? new Date(state.dataUpdatedAt) : undefined;
  return <aside data-kind={state.kind} role="status"
    className={cn('flex flex-wrap items-center justify-center gap-[var(--spacing-ui-2)] min-h-10 px-[var(--spacing-ui-4)] py-[var(--spacing-ui-2)]',
      offline ? 'bg-[var(--color-ui-warning-soft)] text-[var(--color-ui-warning-strong)]' : 'bg-[var(--color-ui-accent-soft)] text-[var(--color-ui-accent-strong)]')}>
    {offline ? <Unplug size={16} aria-hidden="true" /> : <CircleCheck size={16} aria-hidden="true" />}
    {offline ? <>
      <span>连接已断开，页面暂为只读。</span>
      {readAt && <span>上次读取 <time dateTime={readAt.toISOString()}>{readAt.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })}</time></span>}
      <button type="button" className="text-inherit font-semibold" disabled={state.retrying} onClick={state.retry}>立即重试</button>
    </> : <span>连接已恢复，已重新读取。</span>}
  </aside>;
}

type DesignToastValue = { kind: 'success' | 'error' | 'info'; message: string; detail?: string; retry?: () => void; action?: { label: string; run: () => void } };

export const DeletionNoticeContext = createContext<(message: string) => void>(() => {});

export function useDesignToast() {
  const [toast, setToast] = useState<DesignToastValue>();
  useEffect(() => {
    if (toast?.kind !== 'success' || toast.action || toast.retry) return;
    const t = window.setTimeout(() => setToast(undefined), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);
  return { toast, showToast: (value: DesignToastValue) => setToast({ ...value }), dismissToast: () => setToast(undefined) };
}

export function DesignToast({ toast, dismiss }: { toast?: DesignToastValue; dismiss: () => void }) {
  const [lastSuccess, setLastSuccess] = useState<DesignToastValue>();
  const retain = toast?.kind === 'success' ? toast : undefined;
  if (toast && lastSuccess !== retain) setLastSuccess(retain);
  const notice = toast ?? lastSuccess;
  if (!notice) return null;
  const Icon = notice.kind === 'success' ? CircleCheck : notice.kind === 'error' ? CircleAlert : Info;
  return <aside inert={!toast} aria-hidden={!toast || undefined} data-state={toast ? 'open' : 'closed'}
    onAnimationEnd={e => { if (!toast && e.target === e.currentTarget) setLastSuccess(undefined); }}
    className="ui-theme ui-toast fixed right-[var(--spacing-ui-6)] bottom-[var(--spacing-ui-6)] z-[45] flex items-start gap-[var(--spacing-ui-2)] w-[min(360px,calc(100vw-2*var(--spacing-ui-6)))] p-[var(--spacing-ui-3)] border border-[var(--color-ui-subtle)] rounded-[var(--radius-ui-lg)] bg-[var(--color-ui-surface)] shadow-[var(--shadow-ui-bar)]"
    data-kind={notice.kind} role={notice.kind === 'error' ? 'alert' : 'status'}>
    <span className={cn('grid flex-none place-items-center size-[var(--spacing-ui-6)] rounded-full', notice.kind === 'error' ? 'bg-[var(--color-ui-danger-soft)] text-[var(--color-ui-danger-strong)]' : 'bg-[var(--color-ui-accent-soft)] text-[var(--color-ui-accent-strong)]')}>
      <Icon size={16} aria-hidden="true" />
    </span>
    <div className="flex-1 break-words">
      <strong className="font-medium">{notice.message}</strong>
      {notice.detail && <p className="text-[var(--color-ui-secondary)] text-[var(--text-ui-caption)] leading-[var(--leading-ui-caption)]">{notice.detail}</p>}
    </div>
    {notice.retry && <button type="button" className="text-inherit font-semibold" onClick={() => { dismiss(); notice.retry?.(); }}>重试</button>}
    {notice.action && <Button type="button" variant="ghost" size="sm" onClick={notice.action.run}>{notice.action.label}</Button>}
    {(notice.kind !== 'success' || notice.action || notice.retry) &&
      <Button type="button" variant="ghost" size="icon-sm" onClick={dismiss} aria-label="关闭提示"><X size={16} aria-hidden="true" /></Button>}
  </aside>;
}
