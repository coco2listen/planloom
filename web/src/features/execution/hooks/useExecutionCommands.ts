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

type OpenDayForm = DayForm & { dialogId: string };
type FormStack = { scope: string; workspace?: string; forms: OpenDayForm[] };
const editorForms = new Map<string, OpenDayForm[]>();
const emptyForms: OpenDayForm[] = [];

function editorFormKey(scope: string, workspace: string) {
  return JSON.stringify([scope, workspace]);
}

export function useExecutionCommands(
  refresh: (throwOnError?: boolean, cancelRefetch?: boolean) => Promise<unknown>,
  readTimer: () => Promise<DayPlanVO | undefined>,
) {
  const { scope, workspace, recovery, checkingWorkspace } = useDayCommandRecovery(true);
  const [stack, setStack] = useState<FormStack>();
  const currentStack = stack?.scope === scope && (!workspace || !stack.workspace || stack.workspace === workspace) ? stack : undefined;
  const editorKey = workspace ? editorFormKey(scope, workspace) : undefined;
  const forms = currentStack?.forms ?? (editorKey ? editorForms.get(editorKey) : undefined) ?? emptyForms;
  const liveStack = useRef<FormStack>({ scope, workspace, forms });
  liveStack.current = { scope, workspace: workspace ?? currentStack?.workspace, forms };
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
  useLayoutEffect(() => {
    if (!workspace || !editorKey || !currentStack || currentStack.workspace) return;
    const scoped = currentStack.forms.map(form => form.editorDraft ? { ...form, editorWorkspace: workspace } : form);
    const editors = scoped.filter(form => form.editorDraft);
    if (editors.length) editorForms.set(editorKey, editors);
    setStack({ scope, workspace, forms: scoped });
  }, [currentStack, editorKey, scope, workspace]);
  function changeForms(update: (current: FormStack) => OpenDayForm[]) {
    const current = liveStack.current;
    if (current.scope !== scope) return;
    const next = { ...current, forms: update(current) };
    if (current.workspace) {
      const key = editorFormKey(scope, current.workspace);
      const editors = next.forms.filter(form => form.editorDraft);
      if (editors.length) editorForms.set(key, editors);
      else editorForms.delete(key);
    }
    liveStack.current = next;
    setStack(next);
  }

  function openForm(action: DayForm) {
    changeForms(current => {
      if (action.editorWorkspace && current.workspace && action.editorWorkspace !== current.workspace) return current.forms;
      const editor = action.content && (action.prepare || action.variant === 'timer-correction');
      const form = { ...action, dialogId: crypto.randomUUID(), onTimerSegmentDeleted: reportDeletedTimerSegment };
      return [...current.forms, editor ? {
        ...form, editorWorkspace: action.editorWorkspace ?? current.workspace, editorDraft: action.editorDraft ?? { id: crypto.randomUUID() },
      } : form];
    });
  }

  function closeForm(dialogId: string) {
    const ownerWorkspace = workspace ?? currentStack?.workspace;
    if (liveStack.current.scope === scope && liveStack.current.workspace === ownerWorkspace) {
      changeForms(current => current.forms.filter(form => form.dialogId !== dialogId));
    } else if (ownerWorkspace) {
      const key = editorFormKey(scope, ownerWorkspace);
      const editors = editorForms.get(key)?.filter(form => form.dialogId !== dialogId);
      if (editors?.length) editorForms.set(key, editors);
      else editorForms.delete(key);
    }
  }
  const resumeRecovery = () => { if (recovery && !recovery.busy) openForm(restoreDayCommand(recovery)); };

  function reportDeletedTimerSegment() {
    setTimerReadError('原执行时段已永久删除。');
  }

  async function run(form: DayForm) {
    if (commandRunning.current || (form.readResult && checkingWorkspace)) return;
    if (form.readResult && recovery) {
      resumeRecovery();
      return;
    }
    const action = form.prepare ? { ...form, editorWorkspace: workspace } : form;
    commandRunning.current = true;
    setPending(true);
    setTimerReadError('');
    const key = crypto.randomUUID();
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
    const restoreFocus = () => { requestAnimationFrame(focusAction); };
    async function finish(request: DayRequest, segmentDeleted = false) {
      await refresh(false, Boolean(action.readResult));
      clearDayRequest(scope, request);
      if (segmentDeleted) reportDeletedTimerSegment();
      else action.afterSave?.();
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
          const result = await action.readResult(request.data, request.key);
          if (result) {
            await finish(request, result === 'segment-deleted');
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
