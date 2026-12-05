import { useBlocker } from '@tanstack/react-router';
import { CircleX, X } from 'lucide-react';
import { localPointForInstant } from '../../../lib/business-time';
import { useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { FormProvider, useForm, useFormContext, useWatch } from 'react-hook-form';
import { ZodError } from 'zod';
import { Dialog } from '../../../components/common/Dialog';
import { DesignAlert } from '../../../components/common/DesignFeedback';
import { NativeSelect, NativeSelectOption } from '../../../components/ui/native-select';
import type { LocalDateTimeDTO, TimeRange } from '../../../types/business-time';
import type { ActivityTagVO } from '../../schedule/types/schedule';
import type { TimeRangeDTO } from '../types/dayplan';
import { useServiceUnavailable } from '../../../app/service-health';
import { ProblemError, TransportError } from '../../../lib/http';
import type { Problem } from '../../../types/api';
import { useTaskDetail } from '../../task/api/tasks';
import { taskStatuses } from '../../task/types/task';
import { displayBusinessTime, displayRange, displayTime, formatLocal } from '../../../lib/business-time';
export function errorMessage(error: unknown) {
  return error instanceof TransportError ? '连接已中断，请检查本地服务。'
    : error instanceof Error ? error.message : '操作失败，请重试。';
}

export type DayFields = Partial<Record<'activityTagId' | 'end' | 'name' | 'note' | 'reason' | 'start' | 'kind' | 'taskId'
  | 'executionResult' | 'estimatedProgress' | 'executionPosition' | 'issue' | 'reasonableMinutes' | 'reconsiderDate' | 'reviewSequenceId' | 'reviewMarked' | 'reviewCoverage', string>>;
type DayFieldName = keyof DayFields;

function inputName(path: PropertyKey[]): DayFieldName | undefined {
  const field = path[0];
  if (field === 'timeRange') {
    if (path[1] === 'start' || path[1] === 'end') return path[1];
  }
  if (field === 'review') return 'reviewSequenceId';
  if (field === 'endedAt') return 'end';
  if (field === 'activityTagId' || field === 'name' || field === 'note' || field === 'reason' || field === 'taskId' || field === 'kind') return field;
  if (field === 'estimatedProgress' || field === 'executionPosition' || field === 'issue'
    || field === 'reasonableMinutes' || field === 'reconsiderDate') return field;
  return undefined;
}


export type DayForm = {
  title: string;
  submitLabel: string;
  danger?: boolean;
  discardChangesOnCancel?: boolean;
  content?: ReactNode;
  planItemContent?: (taskDetail: ReturnType<typeof useTaskDetail>) => ReactNode;
  contentAfterFeedback?: ReactNode;
  defaultValues?: DayFields;
  variant?: 'activity-create' | 'timer-correction';
  invalidRangeMessage?: (input: DayFields) => string;
  prepare?: (data: DayFields, attempt: symbol) => void | Promise<void>;
  submit: (data: DayFields, attempt: symbol) => Promise<unknown>;
  afterSave?: () => void;
  confirmationNote?: string;
  dialogClassName?: string;
  refreshAfterConflict?: boolean;
  initialError?: unknown;
  restoreFocus?: () => void;
};

const openDaySurface = '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]';

export function DayDialog({ action, close, refresh, zone, correctTimer }: {
  action: DayForm;
  close: () => void;
  refresh: (throwOnError?: boolean, cancelRefetch?: boolean) => Promise<unknown>;
  zone: string;
  correctTimer?: (segmentId: string) => Promise<boolean>;
}) {
  const blocked = useServiceUnavailable();
  const form = useForm<DayFields>({ defaultValues: action.defaultValues });
  const [kind, taskId] = useWatch({ control: form.control, name: ['kind', 'taskId'], disabled: !action.planItemContent });
  const readTaskScope = Boolean(action.planItemContent && kind === 'TASK' && taskId);
  const taskDetail = useTaskDetail(taskId ?? '', readTaskScope);
  const taskScopeReady = readTaskScope && taskDetail.isSuccess && !taskDetail.isFetching;
  const cancelButton = useRef<HTMLButtonElement>(null);
  const busy = useRef(false);
  const resolvedEdits = useRef(false);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const openDialogsAtCancel = useRef<Set<Element> | null>(null);
  const [dirty, setDirty] = useState(false);
  const [discard, setDiscard] = useState(false);
  const navigation = useBlocker({
    shouldBlockFn: ({ current, next }) => !busy.current && !resolvedEdits.current && current.pathname !== next.pathname,
    enableBeforeUnload: false,
    disabled: !dirty || leaving,
    withResolver: true,
  });
  const [timerReadMessage, setTimerReadMessage] = useState('');
  const [error, setError] = useState<unknown>(action.initialError ?? null);
  const problem: Problem | undefined = error instanceof ProblemError ? error.problem : undefined;
  const segmentOverlap = problem?.code === 'SEGMENT_OVERLAP';
  const fixedOverlaps = problem?.code === 'FIXED_OCCUPATION_OVERLAP'
    ? problem.schedulingConflicts?.flatMap(conflict => conflict.occupation ? [conflict.occupation] : []) ?? [] : [];
  const dependencyConflicts = problem?.schedulingConflicts?.flatMap(conflict => conflict.dependency ? [conflict.dependency] : []) ?? [];
  const unmetDependencies = [...new Map(dependencyConflicts.map(dependency => [dependency.taskId, dependency])).values()];
  const rangeError = action.invalidRangeMessage && problem?.code === 'INVALID_TIME_RANGE';
  const temporalEditor = action.variant != null;
  function cancel() {
    if (busy.current || leaving) return;
    if (dirty && !discard && !action.discardChangesOnCancel) {
      setDiscard(true);
      return;
    }
    openDialogsAtCancel.current = new Set(document.querySelectorAll(openDaySurface));
    setLeaving(true);
  }

  async function submit(input: DayFields) {
    if (leaving || blocked || busy.current) return;
    if (action.planItemContent && input.kind === 'TASK' && (!taskScopeReady || input.taskId !== taskId)) return;
    busy.current = true;
    setSaving(true);
    setTimerReadMessage('');
    try {
      setError(null);
      const attempt = Symbol();
      await action.prepare?.(input, attempt);
      await action.submit(input, attempt);
      await refresh();
      resolvedEdits.current = true;
      close();
      action.afterSave?.();
    } catch (cause) {
      if (cause instanceof ZodError) {
        for (const issue of cause.issues) {
          const field = inputName(issue.path);
          if (field) form.setError(field, { type: 'contract', message: '输入格式或长度无效' });
        }
        setError(new Error('请检查输入格式与长度。'));
      } else {
        setError(cause);
      }
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  async function readLatest() {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      await refresh(true, true);
      return true;
    } catch (cause) {
      setError(cause);
      return false;
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  async function openTimerCorrection(segmentId: string) {
    if (busy.current || !correctTimer) return;
    busy.current = true;
    setSaving(true);
    setTimerReadMessage('');
    try {
      if (!(await correctTimer(segmentId))) setTimerReadMessage('该计时已结束，请重新提交本次修改以核对重叠时段。');
    } catch (cause) {
      setTimerReadMessage(errorMessage(cause));
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  const overlaps = [...(problem?.segmentConflicts ?? [])].sort((a, b) => Number(b.state === 'RUNNING') - Number(a.state === 'RUNNING'));

  return <><Dialog title={action.title} open={!leaving} close={cancel} onClosed={close} busy={saving} className={action.dialogClassName}
    restoreFocus={() => {
      const previouslyOpen = openDialogsAtCancel.current;
      if (previouslyOpen && [...document.querySelectorAll(openDaySurface)].some(dialog => !previouslyOpen.has(dialog))) return false;
      if (!action.restoreFocus) return true;
      action.restoreFocus();
      return false;
    }}
    initialFocus={action.confirmationNote ? () => cancelButton.current : undefined}>
    <FormProvider {...form}>
    <form className="day-dialog-form" data-variant={action.variant} data-correction-range={rangeError || undefined}
      data-draft-decision={action.confirmationNote != null || undefined} data-segment-overlap={segmentOverlap || undefined} onSubmit={form.handleSubmit(submit)}
      onChange={() => {
        setDirty(true);
        setDiscard(false);
      }}>
      <fieldset className="contents" disabled={saving}>
        {action.planItemContent ? action.planItemContent(taskDetail) : action.content}
      </fieldset>
      {discard && <div role="status" className="day-alert">有尚未保存的修改。再次取消将丢弃本次输入。</div>}
      {error != null && <section role="alert" className={segmentOverlap || rangeError ? 'day-alert day-conflict' : 'day-alert'}>
        {rangeError
          ? <p className="day-overlap-text"><CircleX size={16} aria-hidden />{action.invalidRangeMessage?.(form.getValues())}</p>
          : !segmentOverlap || !overlaps.some(segment => segment.state === 'RUNNING')
            ? <div>{segmentOverlap ? '未保存：执行时段重叠。' : errorMessage(error)}</div>
            : null}
        {fixedOverlaps.length > 0 && <ul>{fixedOverlaps.map(({ activityTag, timeRange }) =>
          <li key={timeRange.startAt}>「{activityTag.name}」 {displayRange(timeRange, zone)}</li>)}</ul>}
        {unmetDependencies.length > 0 && <ul>{unmetDependencies.map(dependency =>
          <li key={dependency.taskId}>前置任务「{dependency.taskName}」{dependency.predecessorCancelled ? '已取消' : '尚未完成'}</li>)}</ul>}
        {!!problem?.executionDependencies?.length && <ul>{problem.executionDependencies.map(({ task, status }) =>
          <li key={task.id}>前置任务「{task.name}」（{taskStatuses[status]}）</li>)}</ul>}
        {overlaps.length > 0 && <ul className="day-overlap-list">{overlaps.map((segment) => <li key={segment.segmentId}>
          <div className="day-overlap-text">
            <CircleX size={16} aria-hidden />
            <span>{segment.state === 'RUNNING'
              ? `未保存： 「${segment.ownerName}」的计时从 ${displayBusinessTime(segment.startedAt, zone)} 起仍在运行，与本次记录的时段重叠。`
              : `与${segment.ownerType === 'PLAN_ITEM' ? '计划项' : '计划外活动'}「${segment.ownerName}」的执行时段 ${displayTime(segment.startedAt, zone)}—${segment.endedAt ? displayTime(segment.endedAt, zone) : ''} 重叠。首尾相接不算重叠。`}</span>
          </div>
          {segmentOverlap && segment.state === 'RUNNING' && correctTimer && <button type="button" className={temporalEditor ? 'button-secondary' : 'day-link'} disabled={saving}
            onClick={() => void openTimerCorrection(segment.segmentId)}>修正结束时刻</button>}
        </li>)}</ul>}
        {timerReadMessage && <p role="status">{timerReadMessage}</p>}
        {((action.refreshAfterConflict && problem?.status === 409) || problem?.code === 'EXECUTION_DEPENDENCY_UNMET') && <button type="button" className="day-link"
          disabled={saving} onClick={() => { void readLatest().then(success => { if (success) close(); }); }}>读取最新反馈</button>}
      </section>}
      {segmentOverlap && action.variant === 'activity-create' &&
        <small className="muted">修正结束时刻或停止计时后，再次保存时会重新校验本次时段。停止计时不会让重叠自动消除。</small>}
      {action.contentAfterFeedback}
      {segmentOverlap && !temporalEditor && <p className="day-inline-error">有未保存的修改</p>}
      <footer>
        {temporalEditor && (dirty || segmentOverlap || rangeError) &&
          <span className="day-temporal-unsaved">有未保存的修改</span>}
        {action.confirmationNote && <span className="muted">{action.confirmationNote}</span>}
        <button type="button" ref={cancelButton} className="button-secondary" onClick={cancel} disabled={saving}>{discard ? '放弃修改' : '取消'}</button>
          <button type="submit" className={action.danger ? 'button-danger' : 'button-primary'}
            aria-disabled={saving || undefined}
            disabled={!saving && (blocked || (readTaskScope && !taskScopeReady))}>
            {saving ? '提交中…' : action.submitLabel}
          </button>

      </footer>
      {(action.confirmationNote || temporalEditor) && <button type="button" className={temporalEditor ? 'day-temporal-close' : 'draft-decision-close'}
        aria-label={temporalEditor ? '关闭' : '关闭确认'} onClick={cancel}
        disabled={saving}><X aria-hidden size={16} /></button>}
    </form>
    </FormProvider>
  </Dialog>
    <DesignAlert title="有未保存的修改" open={navigation.status === 'blocked'}
      cancel="继续编辑" onCancel={navigation.status === 'blocked' ? navigation.reset : undefined}
      action="放弃并离开" confirm={() => {
        if (navigation.status !== 'blocked') return;
        resolvedEdits.current = true;
        close();
        navigation.proceed();
      }} danger>
      离开后，本次输入将丢失。
    </DesignAlert>
  </>;
}

export function TagField({ tags, value }: { tags: ActivityTagVO[]; value?: string }) {
  const { register, formState } = useFormContext<DayFields>();
  return <label>活动标签
    <NativeSelect className="w-full" aria-label="活动标签" aria-invalid={!!formState.errors.activityTagId}
      {...register('activityTagId')} required defaultValue={value ?? ''}>
      <NativeSelectOption value="" disabled>请选择活动标签</NativeSelectOption>
      {tags.map(tag => <NativeSelectOption key={tag.activityTagId} value={tag.activityTagId}>{tag.name}</NativeSelectOption>)}
    </NativeSelect>
  </label>;
}

export function DayInput({ label, displayLabel = label, name, ...props }: Omit<ComponentProps<'input'>, 'name'> & {
  label: string;
  displayLabel?: string;
  name: DayFieldName;
}) {
  const { register, formState } = useFormContext<DayFields>();
  return <label>{displayLabel}<input {...props} data-edit-field={name} aria-label={label} aria-invalid={!!formState.errors[name]} {...register(name)} /></label>;
}

export function TemporalInput({ name, label, defaultValue, required }: {
  name: 'start' | 'end';
  label: string;
  defaultValue?: string;
  required?: boolean;
}) {
  const { control, register, formState } = useFormContext<DayFields>();
  const value = useWatch({ control, name, defaultValue });
  const [date, time] = value?.split('T') ?? [];
  const [, month, day] = date?.split('-').map(Number) ?? [];
  return <label>{label}
    <span className="day-local-time">
      <input type="datetime-local" data-edit-field={name} required={required} defaultValue={defaultValue} aria-label={label + '时刻'}
        aria-invalid={!!formState.errors[name]} {...register(name)} />
      {date && time && <span aria-hidden>{month}月{day}日 {time}</span>}
    </span>
  </label>;
}

export function DayTextarea({ label, name, ...props }: Omit<ComponentProps<'textarea'>, 'name'> & {
  label: string;
  name: DayFieldName;
}) {
  const { register, formState } = useFormContext<DayFields>();
  return <label>{label}<textarea {...props} data-edit-field={name} aria-label={label} aria-invalid={!!formState.errors[name]} {...register(name)} /></label>;
}

export function RangeFields({ start, end, required = true }: { start?: string; end?: string; required?: boolean }) {
  return <>
    <DayInput label="开始时刻" name="start" type="datetime-local" required={required} defaultValue={start} />
    <DayInput label="结束时刻" name="end" type="datetime-local" required={required} defaultValue={end} />
  </>;
}

function timeInput(local: string, instant?: string, zone?: string): LocalDateTimeDTO {
  if (!instant || !zone || local !== formatLocal(instant, zone)) return { local };
  return localPointForInstant(local, instant);
}

export function readRange(data: DayFields, original?: TimeRange, zone?: string): TimeRangeDTO {
  const { start, end } = data;
  if (!start || !end) throw new Error('请填写完整的起止时刻。');
  return { start: timeInput(start, original?.startAt, zone), end: timeInput(end, original?.endAt, zone) };
}
