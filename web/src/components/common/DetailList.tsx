import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';

export function DetailList({ expandLabel, collapseLabel, children }: {
  expandLabel: string; collapseLabel: string; children: ReactNode;
}) {
  return <details className="ui-detail-list">
    <summary>
      <span className="ui-detail-expand">{expandLabel}</span>
      <span className="ui-detail-collapse">{collapseLabel}</span>
      <ChevronDown size={14} aria-hidden="true" />
    </summary>
    <dl className="details-list">{children}</dl>
  </details>;
}
