import { useLayoutEffect, useRef, useState } from 'react';
import { getDayPlan } from '../../dayplan/api/dayplan';
import { errorMessage, type DayForm } from '../../dayplan/components/DayDialog';
import type { DayPlanVO } from '../../dayplan/types/dayplan';
import { stopTimerForm } from '../components/ExecutionDetails';

type OpenDayForm = DayForm & { dialogId: string };
export function useExecutionCommands(
  refresh: (throwOnError?: boolean, cancelRefetch?: boolean) => Promise<unknown>,
  readTimer: () => Promise<DayPlanVO | undefined>,
) {
  const [forms, setForms] = useState<OpenDayForm[]>([]);
  const [pending, setPending] = useState(false);
  const [timerReadPending, setTimerReadPending] = useState(false);
  const [timerReadError, setTimerReadError] = useState('');
  const commandRunning = useRef(false);
  const timerReading = useRef(false);
  const focusAfterCommand = useRef<() => void>(undefined);
  useLayoutEffect(() => {
    if (pending) return;
    const focus = focusAfterCommand.current;
    focusAfterCommand.current = undefined;
    focus?.();
  }, [pending]);
  function openForm(action: DayForm) {
    setForms(current => [...current, { ...action, dialogId: crypto.randomUUID() }]);
  }

  function closeForm(dialogId: string) {
    setForms(current => current.filter(form => form.dialogId !== dialogId));
  }

  async function run(form: DayForm) {
    if (commandRunning.current) return;
    const action = form;
    commandRunning.current = true;
    setPending(true);
    setTimerReadError('');
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    const heading = trigger?.closest('.day-page')?.querySelector('h1');
    const focusAction = () => {
      if (document.activeElement !== document.body && document.activeElement !== trigger) return;
      if (action.restoreFocus) {
        action.restoreFocus();
        return;
      }
      const target = trigger?.isConnected && !trigger.matches(':disabled') ? trigger : heading;
      if (target?.isConnected) target.focus({ preventScroll: true });
    };
    try {
      const input = {};
      const attempt = Symbol();
      await action.prepare?.(input, attempt);
      await action.submit(input, attempt);
      await refresh();
      action.afterSave?.();
      focusAfterCommand.current = focusAction;
    } catch (cause) {
      openForm({ ...action, initialError: cause, restoreFocus: () => requestAnimationFrame(focusAction) });
    } finally {
      commandRunning.current = false;
      setPending(false);
    }
  }

  async function correctTimer(segmentId: string, triggerEl?: HTMLElement | null) {
    const trigger = triggerEl ?? (document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null);
    const restoreFocus = trigger ? () => {
      if (trigger.isConnected) trigger.focus({ preventScroll: true });
    } : undefined;
    const latest = await readTimer();
    const running = latest?.runningTimer;
    if (!running || running.segmentId !== segmentId) return false;
    if (latest.day.businessDate === running.businessDate) {
      openForm({ ...stopTimerForm(running, latest.day.zoneId, latest.businessNow), restoreFocus });
      return true;
    }
    const origin = (await getDayPlan(running.businessDate)).data.data;
    if (origin.runningTimer?.segmentId !== segmentId) return false;
    openForm({ ...stopTimerForm(origin.runningTimer, origin.day.zoneId, origin.businessNow), restoreFocus });
    return true;
  }

  async function correctReminder(segmentId: string) {
    if (timerReading.current) return;
    const trigger = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    timerReading.current = true;
    setTimerReadPending(true);
    setTimerReadError('');
    try {
      if (!(await correctTimer(segmentId, trigger))) {
        await refresh(true);
        setTimerReadError('该计时已结束，执行记录已刷新。');
      }
    } catch (cause) {
      setTimerReadError(errorMessage(cause));
    } finally {
      timerReading.current = false;
      setTimerReadPending(false);
    }
  }

  return { forms, pending, openForm, closeForm, run, correctTimer, correctReminder, timerReadPending, timerReadError };
}
