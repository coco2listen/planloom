import { useRef, useState } from 'react';
import { getDayPlan } from '../../dayplan/api/dayplan';
import { errorMessage, type DayForm } from '../../dayplan/components/DayDialog';
import type { DayPlanVO } from '../../dayplan/types/dayplan';
import { stopTimerForm } from '../components/ExecutionDetails';

export function useExecutionCommands(
  refresh: (throwOnError?: boolean) => Promise<unknown>,
  readTimer: () => Promise<DayPlanVO | undefined>,
) {
  const [forms, setForms] = useState<DayForm[]>([]);
  const [pending, setPending] = useState(false);
  const [timerReadPending, setTimerReadPending] = useState(false);
  const [timerReadError, setTimerReadError] = useState('');
  const commandRunning = useRef(false);
  const timerReading = useRef(false);
  const openForm = (action: DayForm) => setForms(current => [...current, action]);
  const closeForm = () => setForms(current => current.slice(0, -1));

  async function run(action: DayForm) {
    if (commandRunning.current) return;
    commandRunning.current = true;
    setPending(true);
    const key = crypto.randomUUID();
    try {
      await action.submit({}, key);
      await refresh();
      action.afterSave?.();
    } catch (cause) {
      openForm({ ...action, initialError: cause, retryKey: key });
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

  return { forms, pending, openForm, closeForm, run, correctTimer, correctReminder, timerReadPending, timerReadError };
}
