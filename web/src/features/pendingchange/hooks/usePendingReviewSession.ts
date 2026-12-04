import { useRef, useState } from 'react';
import { useServiceUnavailable } from '../../../app/service-health';
import { ProblemError, TransportError } from '../../../lib/http';
import { getWorkspaceAdmission } from '../../../app/workspace-admission';
import { usePendingChangeReview } from '../api/pending-changes';
import type { PendingChange, PendingChangeAction } from '../types/pending-change';

type Operation = PendingChangeAction | 'READ';

export function usePendingReviewSession<T extends PendingChange>(id: string, {
  readOnly, onResult, beforeSubmit, captureFocus, readResolvedConflict, beforeAcceptRead, onRejected,
}: {
  readOnly?: boolean;
  onResult: (result: T, operation: Operation, hadFocus: boolean) => void;
  beforeSubmit?: () => void;
  onRejected?: () => void;
  beforeAcceptRead?: (result: T, workspace: string) => Promise<void>;
  captureFocus?: () => boolean;
  readResolvedConflict?: boolean;
}) {
  const api = usePendingChangeReview<T>(id);
  const workspace = useRef(getWorkspaceAdmission().workspace?.path);
  const disconnected = useServiceUnavailable();
  const inFlight = useRef(false);
  const [busy, setBusy] = useState<Operation>();
  const [error, setError] = useState<unknown>();
  const [readFailed, setReadFailed] = useState(false);
  const uncertain = error instanceof TransportError && error.uncertain;
  const unavailable = disconnected || readOnly || uncertain;

  function accept(result: T, operation: Operation, hadFocus: boolean) {
    onResult(result, operation, hadFocus);
    api.refresh();
    setError(undefined);
    setReadFailed(false);
  }

  async function readResult(hadFocus: boolean) {
    try {
      if (!workspace.current || getWorkspaceAdmission().workspace?.path !== workspace.current) {
        throw new Error('请切回原规划空间后重新读取。');
      }
      const expectedWorkspace = workspace.current;
      const result = await api.read();
      if (getWorkspaceAdmission().workspace?.path !== expectedWorkspace) throw new Error('请切回原规划空间后重新读取。');
      await beforeAcceptRead?.(result, expectedWorkspace);
      if (getWorkspaceAdmission().workspace?.path !== workspace.current) throw new Error('请切回原规划空间后重新读取。');
      accept(result, 'READ', hadFocus);
    } catch (failure) {
      setReadFailed(true);
      setError((previous: unknown) => previous instanceof TransportError && previous.uncertain ? previous : failure);
    }
  }

  async function submit(operation: PendingChangeAction, reason: string) {
    if (inFlight.current || unavailable) return;
    inFlight.current = true;
    const hadFocus = captureFocus?.() ?? false;
    setBusy(operation);
    setError(undefined);
    beforeSubmit?.();
    try {
      workspace.current = getWorkspaceAdmission().workspace?.path;
      accept(await api.review(operation, reason), operation, hadFocus);
    } catch (failure) {
      if (readResolvedConflict && failure instanceof ProblemError && failure.problem.code === 'PENDING_CHANGE_RESOLVED') {
        await readResult(hadFocus);
      } else {
        setError(failure);
        if (!(failure instanceof TransportError && failure.uncertain)) onRejected?.();
        if (!readResolvedConflict && failure instanceof ProblemError && failure.problem.status === 409) api.refresh();
      }
    } finally {
      inFlight.current = false;
      setBusy(undefined);
    }
  }

  async function read() {
    if (inFlight.current || readOnly) return;
    inFlight.current = true;
    const hadFocus = captureFocus?.() ?? false;
    setBusy('READ');
    try {
      await readResult(hadFocus);
    } finally {
      inFlight.current = false;
      setBusy(undefined);
    }
  }

  return { busy, disconnected, error, uncertain, unavailable, readFailed, submit, read };
}
