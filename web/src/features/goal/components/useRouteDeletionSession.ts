import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useServiceUnavailable } from '../../../app/service-health';
import { deletionNeedsPreview, deletionPreviewError, useDeletionDialog } from '../../../hooks/useDeletionDialog';
import { ProblemError } from '../../../lib/http';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { routeDeletion, type DeletionTarget } from '../api/route-deletion';
import { useGoalMenuDialog, type GoalMenuDialog } from './GoalActionsMenu';

type PreparedDeletion = Awaited<ReturnType<ReturnType<typeof routeDeletion>['preview']>>;
export type PendingDeletion = { preview: PreparedDeletion; headers: HeadersInit; error?: unknown };
type RetainedReceipt = {
  pending: PendingDeletion | null | undefined;
  read: (space: string) => PendingDeletion | null | undefined;
  update: (space: string, value: PendingDeletion | null) => void;
};

export function useRouteDeletionSession({ goalId, target, menu, receipt, safeFocus, onDeleted }: {
  goalId?: string;
  target: DeletionTarget;
  menu?: GoalMenuDialog;
  receipt?: RetainedReceipt;
  safeFocus?: () => void;
  onDeleted: (name: string) => void;
}) {
  const api = routeDeletion(goalId);
  const idempotency = useIdempotencyKey();
  const disconnected = useServiceUnavailable();
  const deleted = useRef(false);
  const reopened = useRef(false);
  const [open, setOpen] = useState(false);
  const [outdated, setOutdated] = useState(false);
  const [failure, setFailure] = useState<{ stage: 'preview' | 'delete'; error: unknown }>();
  const [exists, setExists] = useState<boolean>();
  const { abortPreview, prepare, preparing, preview: freshPreview, send, sending, sent, setPreview } =
    useDeletionDialog(signal => api.preview(target, signal), {
      beforePreview: () => { setOutdated(false); setFailure(undefined); },
      previewFailed: error => setFailure({ stage: 'preview', error: deletionPreviewError(error) }),
      previewReady: safeFocus,
    });
  const pending = receipt?.pending;
  const preview = pending?.preview ?? freshPreview;
  const error = pending?.error ?? failure?.error;
  const recovery = useWriteReadBack(async () => {
    if (preview) setExists(await api.targetExists(target, preview.space));
    safeFocus?.();
  });
  const name = preview?.name ?? target.name;
  const blocked = preview?.result.deletable === false;
  const uncertain = isUncertainWrite(error);
  const missing = error instanceof ProblemError && (error.status === 404 || error.status === 410);
  const writing = sending || Boolean(pending && !pending.error);
  const busy = writing || recovery.reading;
  const readBack = uncertain && (recovery.required || (receipt !== undefined && exists === undefined));
  const confirmable = preview?.result.deletable && !missing && !readBack;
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
    if ((!next || !receipt) && (sent.current || busy)) return;
    setOpen(next);
    if (next) {
      reopened.current = Boolean(pending && !pending.error);
      if (!pending) void prepare();
    } else {
      menu?.close();
      abortPreview();
      if (!receipt || !uncertain) {
        idempotency.clear();
        recovery.clear();
        setExists(undefined);
      }
    }
  }

  async function confirm() {
    if (disconnected || !confirmable || !preview || sent.current || busy || recovery.required) return;
    const prior = receipt?.read(preview.space);
    if (prior && (!prior.error || exists === undefined)) return;
    const prepared = prior?.preview ?? preview;
    const { version, result: { previewBasis: basis }, space } = prepared;
    const headers = prior?.headers ?? idempotency.headers({ version, basis }).headers;
    await send(async () => {
      if (receipt) {
        setFailure(undefined);
        setExists(undefined);
        receipt.update(space, { preview: prepared, headers });
      }
      try {
        await api.remove(target, version, basis, space, headers);
        receipt?.update(space, null);
        deleted.current = true;
        setOpen(false);
        menu?.close();
        idempotency.clear();
        onDeleted(name);
      } catch (failure) {
        if (receipt) receipt.update(space, isUncertainWrite(failure) ? { preview: prepared, headers, error: failure } : null);
        if (deletionNeedsPreview(failure)) {
          idempotency.clear();
          setOutdated(true);
          setPreview(undefined);
          setFailure(undefined);
          recovery.clear();
          safeFocus?.();
        } else {
          setFailure({ stage: 'delete', error: failure });
          setExists(undefined);
          recovery.requireFor(failure);
        }
      }
    });
  }

  useGoalMenuDialog(menu, () => toggle(true));
  return {
    open, toggle, prepare, confirm, preview, preparing, sending, deleted, outdated, exists, error, recovery,
    blocked, uncertain, missing, writing, busy, readBack, confirmable, name, disconnected,
    hasFailure: failure !== undefined,
    previewFailed: failure?.stage === 'preview',
    failed: failure?.stage === 'delete' && !uncertain,
    retryPreview: outdated || (!preview && error !== undefined && !missing),
  };
}
