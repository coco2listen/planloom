import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useServiceUnavailable } from '../../../app/service-health';
import { deletionNeedsPreview, deletionPreviewError, useDeletionDialog } from '../../../hooks/useDeletionDialog';
import { ProblemError } from '../../../lib/http';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { routeDeletion, type DeletionTarget } from '../api/route-deletion';
import { useGoalMenuDialog, type GoalMenuDialog } from './GoalActionsMenu';

type PreparedDeletion = Awaited<ReturnType<ReturnType<typeof routeDeletion>['preview']>>;
export type PendingDeletion = { preview: PreparedDeletion; error?: unknown };
type RetainedDeletion = {
  pending: PendingDeletion | null | undefined;
  read: (space: string) => PendingDeletion | null | undefined;
  update: (space: string, value: PendingDeletion | null) => void;
};

export function useRouteDeletionSession({ goalId, target, menu, retained, safeFocus, onDeleted }: {
  goalId?: string;
  target: DeletionTarget;
  menu?: GoalMenuDialog;
  retained?: RetainedDeletion;
  safeFocus?: () => void;
  onDeleted: (name: string) => void;
}) {
  const api = routeDeletion(goalId);
  const disconnected = useServiceUnavailable();
  const deleted = useRef(false);
  const reopened = useRef(false);
  const [open, setOpen] = useState(false);
  const [outdated, setOutdated] = useState(false);
  const [failure, setFailure] = useState<{ stage: 'preview' | 'delete'; error: unknown }>();
  const [observed, setObserved] = useState<Awaited<ReturnType<typeof api.observe>>>();
  const { abortPreview, prepare, preparing, preview: freshPreview, send, sending, sent, setPreview } =
    useDeletionDialog(signal => api.preview(target, signal), {
      beforePreview: () => { setOutdated(false); setFailure(undefined); },
      previewFailed: error => setFailure({ stage: 'preview', error: deletionPreviewError(error) }),
      previewReady: safeFocus,
    });
  const pending = retained?.pending;
  const preview = pending?.preview ?? freshPreview;
  const error = pending?.error ?? failure?.error;
  const recovery = useWriteReadBack(async () => {
    if (preview) setObserved(await api.observe(target, preview));
    safeFocus?.();
  }, { autoRead: true });
  const name = preview?.name ?? target.name;
  const blocked = preview?.result.deletable === false;
  const uncertain = isUncertainWrite(error);
  const missing = error instanceof ProblemError && (error.status === 404 || error.status === 410);
  const writing = sending || Boolean(pending && !pending.error);
  const busy = writing || recovery.reading;
  const readBack = uncertain && (recovery.required || (retained !== undefined && observed === undefined));
  const confirmable = preview?.result.deletable && !missing && !uncertain;
  const requireFor = useEffectEvent(recovery.requireFor);
  const pendingError = pending?.error;
  useEffect(() => { if (pendingError) requireFor(pendingError); }, [pendingError]);
  useEffect(() => {
    if (pending !== null || !reopened.current) return;
    reopened.current = false;
    setOpen(false);
    menu?.close();
  }, [menu, pending]);

  function toggle(next: boolean) {
    if ((!next || !retained) && (sent.current || busy)) return;
    setOpen(next);
    if (next) {
      reopened.current = Boolean(pending && !pending.error);
      if (!pending) void prepare();
    } else {
      menu?.close();
      abortPreview();
      if (!retained || !uncertain) {
        recovery.clear();
        setObserved(undefined);
      }
    }
  }

  async function confirm() {
    if (disconnected || !confirmable || !preview || sent.current || busy || recovery.required) return;
    const prior = retained?.read(preview.space);
    if (prior) return;
    const prepared = preview;
    const { version, result: { previewBasis: basis }, space } = prepared;
    await send(async () => {
      if (retained) {
        setFailure(undefined);
        setObserved(undefined);
        retained.update(space, { preview: prepared });
      }
      try {
        await api.remove(target, version, basis, space);
        retained?.update(space, null);
        deleted.current = true;
        setOpen(false);
        menu?.close();
        onDeleted(name);
      } catch (failure) {
        if (retained) retained.update(space, isUncertainWrite(failure) ? { preview: prepared, error: failure } : null);
        if (deletionNeedsPreview(failure)) {
            setOutdated(true);
          setPreview(undefined);
          setFailure(undefined);
          recovery.clear();
          safeFocus?.();
        } else {
          setFailure({ stage: 'delete', error: failure });
          setObserved(undefined);
          recovery.requireFor(failure);
        }
      }
    });
  }

  async function prepareFresh() {
    if (uncertain) {
      if (!observed?.present || !preview) return;
      retained?.update(preview.space, null);
      setObserved(undefined);
      recovery.clear();
    }
    await prepare();
  }

  useGoalMenuDialog(menu, () => toggle(true));
  return {
    open, toggle, prepare: prepareFresh, confirm, preview, preparing, sending, deleted, outdated, observed, error, recovery,
    blocked, uncertain, missing, writing, busy, readBack, confirmable, name, disconnected,
    hasFailure: failure !== undefined,
    previewFailed: failure?.stage === 'preview',
    failed: failure?.stage === 'delete' && !uncertain,
    retryPreview: outdated || (uncertain && observed?.present) || (!preview && error !== undefined && !missing),
  };
}
