import { CircleAlert, CircleCheck, Info, Unplug, X } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { Button } from '../ui/button';
import { Skeleton } from '../ui/skeleton';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle,
} from '../ui/alert-dialog';

export function DesignAlert({ title, children, action, confirm, cancel, onCancel, danger = false, showIcon = false }: {
  title: string;
  children: ReactNode;
  action: string;
  confirm: () => void;
  cancel?: string;
  onCancel?: () => void;
  danger?: boolean;
  showIcon?: boolean;
}) {
  const actionRef = useRef<HTMLButtonElement>(null);
  return <AlertDialog open onOpenChange={open => { if (!open) onCancel?.(); }}>
    <AlertDialogContent className="ui-theme ui-alert" overlayClassName="ui-alert-scrim"
      onEscapeKeyDown={event => { if (!onCancel) event.preventDefault(); }}
      onOpenAutoFocus={event => {
        if (onCancel) return;
        event.preventDefault();
        actionRef.current?.focus();
      }}>
      {showIcon && <span className="ui-alert-icon"><CircleAlert size={20} aria-hidden="true" /></span>}
      <AlertDialogTitle className="ui-alert-title">{title}</AlertDialogTitle>
      <AlertDialogDescription className="ui-alert-description">{children}</AlertDialogDescription>
      <div className="ui-alert-actions">
        {cancel && <AlertDialogCancel>{cancel}</AlertDialogCancel>}
        <Button ref={actionRef} type="button" variant={danger ? 'destructive' : 'default'} onClick={confirm}>{action}</Button>
      </div>
    </AlertDialogContent>
  </AlertDialog>;
}

export function DesignLoading() {
  const [showSkeleton, setShowSkeleton] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setShowSkeleton(true), 300);
    return () => window.clearTimeout(timer);
  }, []);

  return <>
    <div className="ui-top-progress" role="progressbar" aria-label="正在加载" />
    {showSkeleton && <div className="ui-loading" aria-hidden="true">
      <Skeleton className="ui-loading-title" />
      <div className="ui-loading-blocks">
        {[0, 1, 2].map(index => <div className="ui-loading-block" key={index}>
          <Skeleton /><Skeleton /><Skeleton /><Skeleton />
        </div>)}
      </div>
    </div>}
  </>;
}

export type DesignBannerState = { kind: 'offline'; dataUpdatedAt: number; retry: () => void }
  | { kind: 'restored' };

export function DesignConnectionBanner({ state }: { state?: DesignBannerState }) {
  if (!state) return null;
  const offline = state.kind === 'offline';
  const readAt = offline && state.dataUpdatedAt ? new Date(state.dataUpdatedAt) : undefined;
  return <aside className="ui-connection-banner" data-kind={state.kind} role="status">
    {offline ? <Unplug size={16} aria-hidden="true" /> : <CircleCheck size={16} aria-hidden="true" />}
    {offline ? <>
      <span>连接已断开，页面暂为只读。</span>
      {readAt && <span>上次读取 <time dateTime={readAt.toISOString()}>
        {readAt.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })}
      </time></span>}
      <button type="button" onClick={state.retry}>立即重试</button>
    </> : <span>连接已恢复，已重新读取。</span>}
  </aside>;
}

export type DesignToastValue = {
  kind: 'success' | 'error' | 'info';
  message: string;
  detail?: string;
  retry?: () => void;
};

export function useDesignToast(onSuccessDismiss?: () => void) {
  const [toast, setToast] = useState<DesignToastValue>();
  const finish = useEffectEvent(() => onSuccessDismiss?.());
  useEffect(() => {
    if (toast?.kind !== 'success') return;
    const timer = window.setTimeout(() => {
      setToast(undefined);
      finish();
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return { toast, showToast: (value: DesignToastValue) => setToast({ ...value }), dismissToast: () => setToast(undefined) };
}

export function DesignToast({ toast, dismiss }: { toast?: DesignToastValue; dismiss: () => void }) {
  if (!toast) return null;
  const Icon = toast.kind === 'success' ? CircleCheck : toast.kind === 'error' ? CircleAlert : Info;
  return <aside className="ui-theme ui-toast" data-kind={toast.kind} role={toast.kind === 'error' ? 'alert' : 'status'}>
    <span className="ui-toast-icon"><Icon size={16} aria-hidden="true" /></span>
    <div className="ui-toast-message">
      <strong>{toast.message}</strong>
      {toast.detail && <p>{toast.detail}</p>}
    </div>
    {toast.retry && <button type="button" className="ui-feedback-action" onClick={() => { dismiss(); toast.retry?.(); }}>重试</button>}
    {toast.kind !== 'success' &&
      <Button type="button" variant="ghost" size="icon-sm" onClick={dismiss} aria-label="关闭提示">
        <X size={16} aria-hidden="true" />
      </Button>}
  </aside>;
}
