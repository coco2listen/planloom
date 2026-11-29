import { cn } from 'cn';
import { CircleAlert, CircleCheck, Info, LoaderCircle, TriangleAlert, Unplug, X } from 'lucide-react';
import { createContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '../ui/button';
import { Skeleton } from '../ui/skeleton';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle,
} from '../ui/alert-dialog';

type DesignAlertProps = { title: string; open?: boolean; fallbackFocus?: () => void; className?: string } & (
  | {
    kind: 'error' | 'warning';
    objects?: ReactNode;
    onClose: () => void;
    action?: string;
    actionBusy?: boolean;
    confirm?: () => void;
  }
  | {
    kind?: undefined;
    children?: ReactNode;
    action: string;
    confirm: () => void;
    cancel?: string;
    onCancel?: () => void;
    danger?: boolean;
    showIcon?: boolean;
  }
);

export function DesignAlert(props: DesignAlertProps) {
  const { title, action, confirm, kind } = props;
  const actionRef = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const close = props.kind ? props.onClose : props.onCancel;
  const cancel = props.kind ? '关闭' : props.cancel;
  const children = props.kind ? undefined : props.children;
  const objects = props.kind ? props.objects : undefined;
  const danger = !props.kind && props.danger;
  const busy = Boolean(props.kind && props.actionBusy);
  const Icon = kind ? TriangleAlert : !props.kind && props.showIcon ? CircleAlert : undefined;

  return <AlertDialog open={props.open ?? true} onOpenChange={open => { if (!open) close?.(); }}>
    <AlertDialogContent className={cn("ui-theme ui-alert", props.className)} overlayClassName="ui-alert-scrim" data-kind={kind}
      {...(!objects && !children ? { 'aria-describedby': undefined } : {})}
      onEscapeKeyDown={event => { if (!close || busy) event.preventDefault(); }}
      onOpenAutoFocus={event => {
        if (document.activeElement instanceof HTMLElement) trigger.current = document.activeElement;
        if (close) return;
        event.preventDefault();
        actionRef.current?.focus();
      }}
      onCloseAutoFocus={event => {
        event.preventDefault();
        if (trigger.current?.isConnected && trigger.current !== document.body) {
          trigger.current.focus({ preventScroll: true });
        }
        if (document.activeElement === document.body) props.fallbackFocus?.();
      }}>
      {Icon && <span className="ui-alert-icon"><Icon size={20} aria-hidden="true" /></span>}
      <AlertDialogTitle className="ui-alert-title">{title}</AlertDialogTitle>
      {children && <AlertDialogDescription className="ui-alert-description">{children}</AlertDialogDescription>}
      {objects && <AlertDialogDescription asChild><ul className="ui-alert-objects">{objects}</ul></AlertDialogDescription>}
      <div className="ui-alert-actions">
        {cancel && <AlertDialogCancel disabled={busy}>{cancel}</AlertDialogCancel>}
        {action && confirm && <Button ref={actionRef} type="button" variant={danger ? 'destructive' : 'default'} disabled={busy} onClick={confirm}>
          {busy && <LoaderCircle size={14} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />}{action}
        </Button>}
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

export type DesignBannerState = { kind: 'offline'; dataUpdatedAt: number; retry: () => void; retrying?: boolean }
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
      <button type="button" disabled={state.retrying} onClick={state.retry}>立即重试</button>
    </> : <span>连接已恢复，已重新读取。</span>}
  </aside>;
}

export type DesignToastValue = {
  kind: 'success' | 'error' | 'info';
  message: string;
  detail?: string;
  retry?: () => void;
  action?: { label: string; run: () => void };
};

export const DeletionNoticeContext = createContext<(message: string) => void>(() => {});

export function useDesignToast() {
  const [toast, setToast] = useState<DesignToastValue>();
  useEffect(() => {
    if (toast?.kind !== 'success' || toast.action || toast.retry) return;
    const timer = window.setTimeout(() => setToast(undefined), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return { toast, showToast: (value: DesignToastValue) => setToast({ ...value }), dismissToast: () => setToast(undefined) };
}

export function DesignToast({ toast, dismiss }: { toast?: DesignToastValue; dismiss: () => void }) {
  // 仅保留成功提示的视觉退场。操作和读屏通知随业务状态立即结束。
  const [lastSuccess, setLastSuccess] = useState<DesignToastValue>();
  const retain = toast?.kind === 'success' ? toast : undefined;
  if (toast && lastSuccess !== retain) setLastSuccess(retain);
  const notice = toast ?? lastSuccess;
  if (!notice) return null;
  const Icon = notice.kind === 'success' ? CircleCheck : notice.kind === 'error' ? CircleAlert : Info;
  return <aside inert={!toast} aria-hidden={!toast || undefined} data-state={toast ? 'open' : 'closed'}
    onAnimationEnd={event => { if (!toast && event.target === event.currentTarget) setLastSuccess(undefined); }}
    className="ui-theme ui-toast" data-kind={notice.kind} role={notice.kind === 'error' ? 'alert' : 'status'}>
    <span className="ui-toast-icon"><Icon size={16} aria-hidden="true" /></span>
    <div className="ui-toast-message">
      <strong>{notice.message}</strong>
      {notice.detail && <p>{notice.detail}</p>}
    </div>
    {notice.retry && <button type="button" className="ui-feedback-action" onClick={() => { dismiss(); notice.retry?.(); }}>重试</button>}
    {notice.action && <Button type="button" variant="ghost" size="sm" onClick={notice.action.run}>
      {notice.action.label}
    </Button>}
    {(notice.kind !== 'success' || notice.action || notice.retry) &&
      <Button type="button" variant="ghost" size="icon-sm" onClick={dismiss} aria-label="关闭提示">
        <X size={16} aria-hidden="true" />
      </Button>}
  </aside>;
}
