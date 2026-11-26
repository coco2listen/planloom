import { useLayoutEffect, useRef, useState } from 'react';
import { ProblemError, TransportError } from '../../../lib/http';
import { getDayPlan } from '../../dayplan/api/dayplan';
import { errorMessage, type DayForm } from '../../dayplan/components/DayDialog';
import {
  checkDayRequestWorkspace, clearDayRequest, prepareDayRequest, restoreDayCommand, trackDayRequest, useDayCommandRecovery,
  type DayRequest,
} from '../../dayplan/hooks/useDayCommandRecovery';
import type { DayPlanVO } from '../../dayplan/types/dayplan';
import { stopTimerForm } from '../components/ExecutionDetails';

export function useExecutionCommands(
  refresh: (throwOnError?: boolean, cancelRefetch?: boolean) => Promise<unknown>,
  readTimer: () => Promise<DayPlanVO | undefined>,
) {
  const { scope, recovery, checkingWorkspace } = useDayCommandRecovery();
  const [forms, setForms] = useState<DayForm[]>([]);
  const [pending, setPending] = useState(false);
  const [timerReadPending, setTimerReadPending] = useState(false);
  const [timerReadError, setTimerReadError] = useState('');
  const commandRunning = useRef(false);
  const timerReading = useRef(false);
  const focusAfterCommand = useRef<() => void>(undefined);
  useLayoutEffect(() => {
    if (pending || recovery) return;
    const focus = focusAfterCommand.current;
    focusAfterCommand.current = undefined;
    focus?.();
  }, [pending, recovery]);
  const openForm = (action: DayForm) => setForms(current => [...current, action]);
  const closeForm = () => setForms(current => current.slice(0, -1));
  const resumeRecovery = () => { if (recovery && !recovery.busy) openForm(restoreDayCommand(recovery)); };

  async function run(action: DayForm) {
    if (commandRunning.current || (action.readResult && (recovery || checkingWorkspace))) return;
    commandRunning.current = true;
    setPending(true);
    const key = crypto.randomUUID();
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    const heading = trigger?.closest('.day-page')?.querySelector('h1');
    const focusAction = () => {
      if (document.activeElement !== document.body && document.activeElement !== trigger) return;
      const target = trigger?.isConnected && !trigger.matches(':disabled') ? trigger : heading;
      if (target?.isConnected) target.focus({ preventScroll: true });
    };
    const restoreFocus = () => { requestAnimationFrame(focusAction); };
    async function finish(request: DayRequest) {
      await refresh(false, Boolean(action.readResult));
      clearDayRequest(scope, request);
      action.afterSave?.();
      if (action.readResult) focusAfterCommand.current = focusAction;
    }

    let request: DayRequest | undefined;
    try {
      request = await prepareDayRequest(action, {}, key);
      trackDayRequest(scope, action, request, true);
      await action.submit(request.data, request.key);
      await finish(request);
    } catch (cause) {
      const uncertain = cause instanceof TransportError && cause.uncertain;
      const retry = { ...action, initialError: cause, initialRequest: uncertain ? request : undefined };
      if (request && action.readResult && uncertain) {
        try {
          await checkDayRequestWorkspace(request);
          if (await action.readResult({}, key)) {
            await finish(request);
            return;
          }
          await refresh(false, true);
          openForm({ ...retry, initialReadBack: true, restoreFocus });
        } catch (readError) {
          openForm({ ...retry, initialReadError: errorMessage(readError), restoreFocus });
        }
        trackDayRequest(scope, action, request, false);
      } else {
        if (request) clearDayRequest(scope, request);
        if (cause instanceof ProblemError && action.handleProblem?.(cause.problem)) await refresh(false, true);
        else openForm(retry);
      }
    } finally {
      commandRunning.current = false;
      setPending(false);
    }
  }

  async function correctTimer(segmentId: string) {
    const latest = await readTimer();
    const running = latest?.runningTimer;
    if (!running || running.segmentId !== segmentId) return false;
    if (latest.day.businessDate === running.businessDate) {
      openForm(stopTimerForm(running, latest.day.zoneId));
      return true;
    }
    const origin = (await getDayPlan(running.businessDate)).data.data;
    if (origin.runningTimer?.segmentId !== segmentId) return false;
    openForm(stopTimerForm(origin.runningTimer, origin.day.zoneId));
    return true;
  }

  async function correctReminder(segmentId: string) {
    if (timerReading.current) return;
    timerReading.current = true;
    setTimerReadPending(true);
    setTimerReadError('');
    try {
      if (!(await correctTimer(segmentId))) {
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

  return { forms, pending, recovery, checkingWorkspace, resumeRecovery, openForm, closeForm, run, correctTimer, correctReminder, timerReadPending, timerReadError };
}
