import { useRef, useState } from 'react';
import { useServiceUnavailable } from '../../../app/service-health';
import { useGoalMenuDialog, type GoalMenuDialog } from './GoalActionsMenu';

export function useGoalTransition({ menu, apply, applied }: {
  menu?: GoalMenuDialog;
  apply: () => Promise<unknown>;
  applied: () => void;
}) {
  const disconnected = useServiceUnavailable();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>();
  const applying = useRef(false);

  async function confirm() {
    if (disconnected || applying.current) return;
    applying.current = true;
    setSaving(true);
    setError(undefined);
    try {
      await apply();
    } catch (failure) {
      setError(failure);
      return;
    } finally {
      applying.current = false;
      setSaving(false);
    }
    setOpen(false);
    menu?.close();
    applied();
  }

  function toggle(next: boolean) {
    if (applying.current) return;
    setOpen(next);
    if (next) setError(undefined);
    else menu?.close();
  }

  useGoalMenuDialog(menu, () => toggle(true));
  return { open, toggle, saving, error, disconnected, confirm };
}
