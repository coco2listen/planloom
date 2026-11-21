import type { ReactNode } from 'react';
import './status-badge.css';

type Status = 'ACTIVE' | 'IN_PROGRESS' | 'TODO' | 'PAUSED' | 'ACHIEVED' | 'COMPLETED'
  | 'CANCELLED' | 'NOT_STARTED' | 'NOT_ACHIEVED' | 'ARCHIVED';

const tones: Record<Status, 'info' | 'warning' | 'success' | 'neutral'> = {
  ACTIVE: 'info',
  IN_PROGRESS: 'info',
  TODO: 'info',
  PAUSED: 'warning',
  ACHIEVED: 'success',
  COMPLETED: 'success',
  CANCELLED: 'neutral',
  NOT_STARTED: 'neutral',
  NOT_ACHIEVED: 'neutral',
  ARCHIVED: 'neutral',
};

export function StatusBadge({ status, detail = false, className, children }: {
  status: Status;
  detail?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const tone = tones[status];
  return <span className={className ? 'status-badge ' + className : 'status-badge'} data-status-tone={tone}
    data-status-size={detail ? 'md' : 'sm'} data-status-style={detail && tone !== 'neutral' ? 'solid' : 'soft'}>
    {children}
  </span>;
}
