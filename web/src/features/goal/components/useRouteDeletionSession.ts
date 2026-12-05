import { useRef, useState } from 'react';
import { useServiceUnavailable } from '../../../app/service-health';
import { deletionNeedsPreview, deletionPreviewError, useDeletionDialog } from '../../../hooks/useDeletionDialog';
import { ProblemError } from '../../../lib/http';
import { routeDeletion, type DeletionTarget } from '../api/route-deletion';
import { useGoalMenuDialog, type GoalMenuDialog } from './GoalActionsMenu';

export function useRouteDeletionSession({ goalId, target, menu, safeFocus, onDeleted }: {
  goalId?: string;
  target: DeletionTarget;
  menu?: GoalMenuDialog;
  safeFocus?: () => void;
  onDeleted: (name: string) => void;
}) {
  const api = routeDeletion(goalId);
  const disconnected = useServiceUnavailable();
  const deleted = useRef(false);
  const [open, setOpen] = useState(false);
  const [outdated, setOutdated] = useState(false);
  const [failure, setFailure] = useState<{ stage: 'preview' | 'delete'; error: unknown }>();
  const { abortPreview, prepare, preparing, preview, send, sending, sent, setPreview } =
    useDeletionDialog(signal => api.preview(target, signal), {
      beforePreview: () => { setOutdated(false); setFailure(undefined); },
      previewFailed: error => setFailure({ stage: 'preview', error: deletionPreviewError(error) }),
      previewReady: safeFocus,
    });
  const name = preview?.name ?? target.name;
  const blocked = preview?.result.deletable === false;
  const error = failure?.error;
  const missing = error instanceof ProblemError && (error.status === 404 || error.status === 410);
  const confirmable = preview?.result.deletable && !missing;

  function toggle(next: boolean) {
    if (sent.current) return;
    setOpen(next);
    if (next) {
      deleted.current = false;
      void prepare();
    } else {
      menu?.close();
      abortPreview();
    }
  }

  async function confirm() {
    if (disconnected || !confirmable || !preview) return;
    await send(async () => {
      setFailure(undefined);
      try {
        await api.remove(target, preview.version, preview.result.previewBasis);
        deleted.current = true;
        setOpen(false);
        menu?.close();
        onDeleted(name);
      } catch (error) {
        if (deletionNeedsPreview(error)) {
          setOutdated(true);
          setPreview(undefined);
          safeFocus?.();
        } else {
          setFailure({ stage: 'delete', error });
        }
      }
    });
  }

  useGoalMenuDialog(menu, () => toggle(true));
  return {
    open, toggle, prepare, confirm, preview, preparing, sending, deleted, outdated, error, blocked, missing,
    busy: sending, confirmable, name, disconnected, hasFailure: failure !== undefined,
    previewFailed: failure?.stage === 'preview', failed: failure?.stage === 'delete',
    retryPreview: outdated || (!preview && error !== undefined && !missing),
  };
}
