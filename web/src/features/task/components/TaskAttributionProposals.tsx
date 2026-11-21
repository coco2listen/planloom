import { useState } from 'react';
import { PendingChangeCard } from '../../pendingchange/components/PendingChangeCard';
import type { TaskAttributionProposal } from '../types/attribution-correction';
import { AttributionImpact } from './TaskAttributionCorrection';

export function TaskAttributionProposals({ changes, refresh }: {
  changes: TaskAttributionProposal[];
  refresh: () => Promise<unknown>;
}) {
  const [result, setResult] = useState<TaskAttributionProposal>();
  const [dismissed, setDismissed] = useState<string>();
  const active = changes.filter(change => change.pendingChangeId !== result?.pendingChangeId && change.pendingChangeId !== dismissed);
  if (!result && active.length === 0) return null;
  return <div className="task-correction-proposals">
    {[...(result ? [result] : []), ...active].map(change =>
      <PendingChangeCard key={change.pendingChangeId} change={change} label="历史归属更正" appliedMessage="已更正历史归属"
        onResult={reviewed => {
          if (reviewed.status !== 'PENDING') setResult(reviewed);
          void refresh();
        }}
        onDismiss={() => { setDismissed(change.pendingChangeId); setResult(undefined); }}>
        <AttributionImpact preview={change.taskAttributionCorrection} pending />
      </PendingChangeCard>)}
  </div>;
}
