import { useCallback, useRef, useState } from 'react';
import { PendingChangeCard } from '../../pendingchange/components/PendingChangeCard';
import type { TaskAttributionProposal } from '../types/attribution-correction';
import { AttributionImpact } from './TaskAttributionCorrection';

export function TaskAttributionProposals({ changes, refresh, fallbackFocus }: {
  changes: TaskAttributionProposal[];
  refresh: () => Promise<unknown>;
  fallbackFocus: () => void;
}) {
  const group = useRef<HTMLDivElement>(null);
  const [result, setResult] = useState<TaskAttributionProposal>();
  const [reviewing, setReviewing] = useState<TaskAttributionProposal>();
  const [dismissed, setDismissed] = useState<string>();
  const keepReview = useCallback((change: TaskAttributionProposal, locked: boolean) => {
    setReviewing(previous => locked ? change : previous?.pendingChangeId === change.pendingChangeId ? undefined : previous);
  }, []);
  const active = changes.filter(change => change.pendingChangeId !== dismissed && change.pendingChangeId !== result?.pendingChangeId);
  if (reviewing && reviewing.pendingChangeId !== result?.pendingChangeId
    && !active.some(change => change.pendingChangeId === reviewing.pendingChangeId)) active.unshift(reviewing);
  const displayed = result ? [result, ...active] : active;
  if (displayed.length === 0) return null;
  return <div className="task-correction-proposals" ref={group}>
    {displayed.map(change =>
      <PendingChangeCard key={change.pendingChangeId} change={change} label="历史归属更正" appliedMessage="已更正历史归属"
        onReviewLockChange={keepReview}
        onResult={reviewed => {
          if (reviewed.status !== 'PENDING') setResult(reviewed);
          void refresh();
        }}
        onDismiss={() => {
          const next = group.current?.querySelector<HTMLElement>('[data-status="PENDING"] h2');
          if (next) next.focus();
          else fallbackFocus();
          setDismissed(change.pendingChangeId);
          setResult(undefined);
        }}>
        <AttributionImpact preview={change.taskAttributionCorrection} pending />
      </PendingChangeCard>)}
  </div>;
}
