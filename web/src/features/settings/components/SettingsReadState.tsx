import { CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { Alert, AlertAction, AlertDescription, AlertTitle } from '../../../components/reui/alert';
import { Button } from '../../../components/ui/button';
import { useServiceUnavailable } from '../../../app/service-health';

type SettingsReadStateProps = {
  read: {
    data: unknown;
    dataUpdatedAt: number;
    isPending: boolean;
    isError: boolean;
    isFetching: boolean;
    refetch: () => Promise<unknown>;
  };
  label: string;
  rows: number;
  lastRowHeight?: number;
  failure: ReactNode;
  stale?: boolean;
  onRetry?: () => void;
};

export function SettingsReadState({ read, label, rows, lastRowHeight, failure, stale, onRetry }: SettingsReadStateProps) {
  const disconnected = useServiceUnavailable();
  if (disconnected) return read.data === undefined ? <ConnectionReadStatus time={read.dataUpdatedAt} /> : null;
  if (read.isPending) {
    return <div className="settings-loading grid gap-1" role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, index) => <div key={index} className="grid grid-cols-[104px_minmax(0,1fr)] items-center gap-2 min-h-9"
        style={{ minHeight: index === rows - 1 ? lastRowHeight : undefined }}>
        <span className="h-3 w-[88px] max-w-full rounded-full bg-[var(--color-muted)]" />
        <span className="h-3 max-w-full rounded-full bg-[var(--color-muted)]" style={{ width: 192 + index * 28 }} />
      </div>)}
    </div>;
  }
  if (!read.isError) return null;
  return <Alert className="[&_[data-slot=alert-title]]:[overflow-wrap:anywhere]" variant="destructive">
    <CircleAlert aria-hidden="true" />
    <AlertTitle className="line-clamp-none">{failure}</AlertTitle>
    {read.data !== undefined && stale && <AlertDescription>缓存数据</AlertDescription>}
    <AlertAction>
      <Button type="button" variant="outline" size="sm" disabled={read.isFetching}
        onClick={onRetry ?? (() => void read.refetch())}>重试</Button>
    </AlertAction>
  </Alert>;
}
