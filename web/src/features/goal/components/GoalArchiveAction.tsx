import { useRef, useState } from 'react';
import type { DesignToastValue } from '../../../components/common/DesignFeedback';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { ProblemError, TransportError } from '../../../lib/http';
import { useWriteReadBack } from '../../../lib/useWriteReadBack';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { useServiceUnavailable } from '../../settings/api/health';
import { useGoalLifecycle } from '../api/lifecycle';
import type { GoalHeader } from '../types/goal';
import type { ArchiveAction } from '../types/lifecycle';

const verb = { ARCHIVE: '归档', UNARCHIVE: '取消归档' };
const reversed = { ARCHIVE: '重新归档', UNARCHIVE: '撤销归档' };

type ArchiveWrite = { action: ArchiveAction; goal: GoalHeader; undo?: boolean };

export function GoalArchiveAction({ goal, onPending, showToast, dismissToast }: {
  goal: GoalHeader;
  onPending: (goal?: GoalHeader) => void;
  showToast: (value: DesignToastValue) => void;
  dismissToast: () => void;
}) {
  const api = useGoalLifecycle(goal.goalId);
  const idempotency = useIdempotencyKey();
  const recovery = useWriteReadBack(api.currentDetail);
  const disconnected = useServiceUnavailable();
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [readError, setReadError] = useState<Error>();
  const [retry, setRetry] = useState<ArchiveWrite>();
  const action = goal.archivedAt === null ? 'ARCHIVE' : 'UNARCHIVE';

  function clearRequest() {
    idempotency.clear();
    setRetry(undefined);
  }

  async function refreshConflict() {
    setBusy(true);
    try {
      await api.refreshArchive();
      onPending(undefined);
      setReadError(undefined);
    } catch (failure) {
      setReadError(new Error('重新读取目标失败。', { cause: failure }));
    } finally {
      setBusy(false);
    }
  }

  async function run(write: ArchiveWrite) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    if (!retry) onPending(api.cachedGoal() ?? write.goal);
    setError(undefined);
    dismissToast();
    const { action, goal: source, undo } = write;
    try {
      const result = await api.applyArchive(source, action,
        idempotency.headers({ action, baseVersion: source.version }).headers);
      clearRequest();
      onPending(undefined);
      const name = '「' + result.name + '」';
      // 幂等重放会返回当前目标，后续写入的版本不能用于撤销本次操作。
      if (result.version !== source.version + 1 || (result.archivedAt !== null) !== (action === 'ARCHIVE')) {
        showToast({ kind: 'info', message: name + '已有后续变更', detail: '已读取当前目标。' });
        return;
      }
      showToast({
        kind: 'success',
        message: '已' + (undo ? reversed[action] : verb[action]) + name,
        action: undo ? undefined : {
          label: '撤销',
          run: () => void run({ action: action === 'ARCHIVE' ? 'UNARCHIVE' : 'ARCHIVE', goal: result, undo: true }),
        },
      });
    } catch (failure) {
      setError(failure);
      if (failure instanceof TransportError) {
        setRetry(write);
        recovery.requireFor(failure);
        return;
      }
      clearRequest();
      if (failure instanceof ProblemError && failure.status === 409) {
        await refreshConflict();
      } else {
        onPending(undefined);
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return <>
    {goal.allowedActions.includes(action) &&
      <Button type="button" size="sm" variant="outline" disabled={busy || disconnected || Boolean(retry || readError)}
        onClick={() => void run({ action, goal })}>
        {verb[action]}
      </Button>}
    <Feedback error={error} retry={recovery.required ? () => void recovery.read() : undefined} />
    <Feedback error={recovery.error} />
    <Feedback error={readError} retry={readError && !busy ? () => void refreshConflict() : undefined} />
    {recovery.reading && <span role="status">正在核对归档结果…</span>}
    {retry && <Button type="button" size="sm" variant="outline" disabled={busy || disconnected || recovery.required}
      onClick={() => void run(retry)}>按原请求重试</Button>}
  </>;
}
