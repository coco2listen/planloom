import { useRef, useState } from 'react';
import { useServiceUnavailable } from '../../../app/service-health';
import { ProblemError } from '../../../lib/http';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { useGoalMenuDialog, type GoalMenuDialog } from './GoalActionsMenu';

type Preview<T, Impact> = { target: T; data?: Impact };
type Operand<T> = { target: T; version: number; basis?: string };

export function useGoalTransition<T extends { version: number }, Impact extends { previewBasis?: string }>({
  target, menu, previewAction, readLatest, apply, applied, completion = false,
}: {
  target: T;
  menu?: GoalMenuDialog;
  previewAction?: (latest: boolean) => Promise<Preview<T, Impact>>;
  readLatest: () => Promise<unknown>;
  apply: (request: Operand<T>, headers: HeadersInit) => Promise<unknown>;
  applied: (preview: Preview<T, Impact>) => void;
  completion?: boolean;
}) {
  const idempotency = useIdempotencyKey();
  const disconnected = useServiceUnavailable();
  const [open, setOpen] = useState(false);
  const [prepared, setPrepared] = useState<Preview<T, Impact>>();
  const [displayTarget, setTarget] = useState(target);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<unknown>();
  const recovery = useWriteReadBack(readLatest);
  const original = useRef<Operand<T>>(undefined);
  const uncertain = isUncertainWrite(error);
  const busy = loading || saving || (completion && recovery.reading);

  async function prepare(latest = false) {
    if (!previewAction) return;
    setLoading(true);
    setError(undefined);
    setPrepared(undefined);
    try {
      const next = await previewAction(latest);
      setTarget(next.target);
      setPrepared(next);
      if (completion) setStale(false);
    } catch (failure) {
      if (completion && failure instanceof ProblemError && failure.problem.code === 'VERSION_CONFLICT') setStale(true);
      else setError(failure);
    } finally {
      setLoading(false);
    }
  }

  async function confirm() {
    if (disconnected || recovery.required || busy || (previewAction && !prepared)) return;
    setSaving(true);
    setError(undefined);
    const data = prepared ?? { target: displayTarget };
    const request = original.current ?? { target: data.target, version: data.target.version, basis: data.data?.previewBasis };
    try {
      await apply(request, idempotency.headers({ version: request.version, basis: request.basis }).headers);
      setOpen(false);
      menu?.close();
      idempotency.clear();
      applied(data);
    } catch (failure) {
      original.current = isUncertainWrite(failure) ? request : undefined;
      recovery.requireFor(failure);
      if (failure instanceof ProblemError && failure.problem.code === 'PREVIEW_OUTDATED') {
        idempotency.clear();
        setStale(true);
        setPrepared(undefined);
      } else setError(failure);
    } finally {
      setSaving(false);
    }
  }

  function toggle(next: boolean) {
    if (!next && busy) return;
    if (completion || next) recovery.clear();
    setOpen(next);
    if (next) {
      original.current = undefined;
      setTarget(target);
      setStale(false);
      setError(undefined);
      if (previewAction) void prepare();
    } else {
      menu?.close();
      idempotency.clear();
    }
  }

  useGoalMenuDialog(menu, () => toggle(true));
  return { open, toggle, displayTarget, preview: prepared?.data, loading, saving, stale, error, recovery,
    uncertain, busy, disconnected, prepare, confirm };
}
