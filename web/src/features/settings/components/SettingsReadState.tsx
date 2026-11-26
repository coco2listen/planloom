import { CircleX } from 'lucide-react';
import type { ReactNode } from 'react';
import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { useServiceUnavailable } from '../api/health';
import './SettingsReadState.css';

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
  stale?: string;
  onRetry?: () => void;
};

export function SettingsReadState({ read, label, rows, lastRowHeight, failure, stale, onRetry }: SettingsReadStateProps) {
  const disconnected = useServiceUnavailable();
  if (disconnected) return read.data === undefined ? <ConnectionReadStatus time={read.dataUpdatedAt} /> : null;
  if (read.isPending) {
    return <div className="settings-loading" role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, index) => <div key={index}
        style={{ minHeight: index === rows - 1 ? lastRowHeight : undefined }}>
        <span /><span style={{ width: 192 + index * 28 }} />
      </div>)}
    </div>;
  }
  if (!read.isError) return null;
  return <div className="settings-read-failure" role="alert">
    <CircleX size={16} aria-hidden="true" />
    <div className="settings-recovery">
      <div>{failure}{read.data !== undefined && stale && <p>{stale}</p>}</div>
      <button type="button" className="settings-retry" disabled={read.isFetching}
        onClick={onRetry ?? (() => void read.refetch())}>重试</button>
    </div>
  </div>;
}
