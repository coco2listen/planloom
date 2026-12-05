import { useState } from 'react';
import { useServiceUnavailable } from '../../../app/service-health';
import { ProblemError } from '../../../lib/http';
import { useGoalMenuDialog, type GoalMenuDialog } from './GoalActionsMenu';

type Preview<T, Impact> = { target: T; data?: Impact };
type Operand<T> = { target: T; version: number; basis?: string };

export function useGoalTransition<T extends { version: number }, Impact extends { previewBasis?: string }>({
  target, menu, previewAction, apply, applied, completion = false,
}: {
  target: T;
  menu?: GoalMenuDialog;
  previewAction?: (latest: boolean) => Promise<Preview<T, Impact>>;
  apply: (request: Operand<T>) => Promise<unknown>;
  applied: (preview: Preview<T, Impact>) => void;
  completion?: boolean;
}) {
  const disconnected = useServiceUnavailable();
  const [open, setOpen] = useState(false);
  const [prepared, setPrepared] = useState<Preview<T, Impact>>();
  const [displayTarget, setTarget] = useState(target);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState<unknown>();
  const busy = loading || saving;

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
    if (disconnected || busy || (previewAction && !prepared)) return;
    setSaving(true);
    setError(undefined);
    const data = prepared ?? { target: displayTarget };
    const request = { target: data.target, version: data.target.version, basis: data.data?.previewBasis };
    try {
      await apply(request);
      setOpen(false);
      menu?.close();
      applied(data);
    } catch (failure) {
      if (failure instanceof ProblemError && failure.problem.code === 'PREVIEW_OUTDATED') {
          setStale(true);
        setPrepared(undefined);
      } else setError(failure);
    } finally {
      setSaving(false);
    }
  }

  function toggle(next: boolean) {
    if (!next && busy) return;
    setOpen(next);
    if (next) {
      setTarget(target);
      setStale(false);
      setError(undefined);
      if (previewAction) void prepare();
    } else {
      menu?.close();
    }
  }

  useGoalMenuDialog(menu, () => toggle(true));
  return { open, toggle, displayTarget, preview: prepared?.data, loading, saving, stale, error,
    busy, disconnected, prepare, confirm };
}
