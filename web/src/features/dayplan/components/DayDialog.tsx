import { useBlocker } from '@tanstack/react-router';
import { CircleX } from 'lucide-react';
import { displayBusinessTime, displayTime, formatLocal, localPointForInstant } from '../../../lib/business-time';
import { useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { FormProvider, useController, useForm, useFormContext, useWatch } from 'react-hook-form';
import { ZodError } from 'zod';
import { Dialog } from '../../../components/common/Dialog';
import { ChineseBusinessTimeInput } from '../../../components/common/ChineseBusinessTimeInput';
import { DesignAlert } from '../../../components/common/DesignFeedback';
import { NativeSelect, NativeSelectOption } from '../../../components/ui/native-select';
import type { LocalDateTimeDTO, TimeRange } from '../../../types/business-time';
import type { ActivityTagVO } from '../../schedule/types/schedule';
import type { TimeRangeDTO } from '../types/dayplan';
import { useServiceUnavailable } from '../../../app/service-health';
import { ProblemError, TransportError } from '../../../lib/http';
import type { Problem } from '../../../types/api';
import { useTaskDetail } from '../../task/api/tasks';
import { executionDependencyMessage, goalPrecedenceMessage, phasePrecedenceMessage } from '../../task/components/TaskDependencyLock';

export const errorMessage = (error: unknown) =>
  error instanceof TransportError ? '连接已中断，请检查本地服务。' : error instanceof Error ? error.message : '操作失败，请重试。';

export type DayFields = Partial<Record<'activityTagId' | 'end' | 'name' | 'note' | 'reason' | 'start' | 'kind' | 'taskId'
  | 'estimatedProgress' | 'executionPosition' | 'issue' | 'reasonableMinutes' | 'reconsiderDate' | 'reviewSequenceId' | 'reviewMarked' | 'reviewCoverage', string>>;
type DayFieldName = keyof DayFields;

const KNOWN_FIELDS = new Set<string>(['activityTagId', 'name', 'note', 'reason', 'taskId', 'kind', 'estimatedProgress', 'executionPosition', 'issue', 'reasonableMinutes', 'reconsiderDate']);
const inputName = (path: PropertyKey[]): DayFieldName | undefined => {
  const f = path[0];
  if (f === 'timeRange' && (path[1] === 'start' || path[1] === 'end')) return path[1];
  if (f === 'review') return 'reviewSequenceId';
  if (f === 'endedAt') return 'end';
  return typeof f === 'string' && KNOWN_FIELDS.has(f) ? f as DayFieldName : undefined;
};

export type DayForm = {
  title: string; submitLabel: string; danger?: boolean; discardChangesOnCancel?: boolean;
  content?: ReactNode; planItemContent?: (taskDetail: ReturnType<typeof useTaskDetail>) => ReactNode;
  contentAfterFeedback?: ReactNode; defaultValues?: DayFields; variant?: 'activity-create' | 'timer-correction';
  invalidRangeMessage?: (input: DayFields) => string; submit: (data: DayFields) => Promise<unknown>;
  afterSave?: () => void; confirmationNote?: string; dialogClassName?: string;
  refreshAfterConflict?: boolean; initialError?: unknown; restoreFocus?: () => void;
};

const openDaySurface = '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]';

export function DayDialog({ action, close, refresh, zone, correctTimer }: {
  action: DayForm; close: () => void; refresh: (throwOnError?: boolean, cancelRefetch?: boolean) => Promise<unknown>;
  zone: string; correctTimer?: (segmentId: string) => Promise<boolean>;
}) {
  const blocked = useServiceUnavailable();
  const form = useForm<DayFields>({ defaultValues: action.defaultValues });
  const [kind, taskId] = useWatch({ control: form.control, name: ['kind', 'taskId'], disabled: !action.planItemContent });
  const readTaskScope = Boolean(action.planItemContent && (kind === 'TASK' || kind === 'REVIEW') && taskId);
  const taskDetail = useTaskDetail(taskId ?? '', readTaskScope);
  const taskScopeReady = readTaskScope && taskDetail.isSuccess && !taskDetail.isFetching;
  const cancelBtn = useRef<HTMLButtonElement>(null), firstTimeInput = useRef<HTMLFieldSetElement>(null);
  const busy = useRef(false), resolvedEdits = useRef(false), openAtCancel = useRef<Set<Element> | null>(null);
  const [saving, setSaving] = useState(false), [leaving, setLeaving] = useState(false), [discard, setDiscard] = useState(false);
  const [timerReadMsg, setTimerReadMsg] = useState(''), [error, setError] = useState<unknown>(action.initialError ?? null);
  const dirty = Object.keys(form.formState.dirtyFields).some(n => n !== 'kind');
  const nav = useBlocker({
    shouldBlockFn: ({ current, next }) => !busy.current && !resolvedEdits.current && current.pathname !== next.pathname,
    enableBeforeUnload: false, disabled: !dirty || leaving, withResolver: true,
  });

  const problem: Problem | undefined = error instanceof ProblemError ? error.problem : undefined;
  const segmentOverlap = problem?.code === 'SEGMENT_OVERLAP';
  const unmetDeps = [...new Map((problem?.schedulingConflicts ?? []).flatMap(({ dependency }) => {
    if (!dependency) return [];
    const key = dependency.phase ? `phase:${dependency.phase.id}` : `task:${dependency.taskId}`;
    return [[key, dependency] as const];
  })).values()];
  const executionLock = executionDependencyMessage(problem?.dependencyLock, problem?.executionDependencies);
  const rangeError = action.invalidRangeMessage && problem?.code === 'INVALID_TIME_RANGE';
  const temporal = action.variant != null;
  const overlaps = [...(problem?.segmentConflicts ?? [])].sort((a, b) => Number(b.state === 'RUNNING') - Number(a.state === 'RUNNING'));

  const cancel = () => {
    if (busy.current || leaving) return;
    if (dirty && !discard && !action.discardChangesOnCancel) { setDiscard(true); return; }
    openAtCancel.current = new Set(document.querySelectorAll(openDaySurface));
    setLeaving(true);
  };

  async function withBusy<T>(fn: () => Promise<T>): Promise<T | undefined> {
    if (busy.current) return undefined;
    busy.current = true; setSaving(true);
    try { return await fn(); } finally { busy.current = false; setSaving(false); }
  }

  const submit = (input: DayFields) => {
    if (leaving || blocked || (action.planItemContent && input.kind === 'TASK' && (!taskScopeReady || input.taskId !== taskId))) return;
    void withBusy(async () => {
      setTimerReadMsg('');
      try {
        setError(null);
        await action.submit(input);
        await refresh();
        resolvedEdits.current = true;
        close();
        action.afterSave?.();
      } catch (cause) {
        if (cause instanceof ZodError) {
          cause.issues.forEach(i => { const f = inputName(i.path); if (f) form.setError(f, { type: 'contract', message: '输入格式或长度无效' }); });
          setError(new Error('请检查输入格式与长度。'));
        } else setError(cause);
      }
    });
  };

  const readLatest = () => withBusy(async () => {
    try { await refresh(true, true); close(); } catch (cause) { setError(cause); }
  });

  const openTimerCorrection = (segmentId: string) => correctTimer && withBusy(async () => {
    setTimerReadMsg('');
    try { if (!(await correctTimer(segmentId))) setTimerReadMsg('该计时已结束，请重新提交本次修改以核对重叠时段。'); }
    catch (cause) { setTimerReadMsg(errorMessage(cause)); }
  });

  return <><Dialog title={action.title} open={!leaving} close={cancel} onClosed={close} busy={saving} className={action.dialogClassName}
    restoreFocus={() => {
      if (openAtCancel.current && [...document.querySelectorAll(openDaySurface)].some(d => !openAtCancel.current!.has(d))) return false;
      if (!action.restoreFocus) return true;
      action.restoreFocus(); return false;
    }}
    initialFocus={() => action.confirmationNote ? cancelBtn.current
      : firstTimeInput.current?.querySelector<HTMLElement>('input:not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled)') ?? cancelBtn.current}>
    <FormProvider {...form}>
      <form className="day-dialog-form" data-variant={action.variant} data-correction-range={rangeError || undefined}
        data-draft-decision={action.confirmationNote != null || undefined} data-segment-overlap={segmentOverlap || undefined}
        onSubmit={form.handleSubmit(submit)} onChange={() => setDiscard(false)}>
        <fieldset ref={firstTimeInput} className="contents" disabled={saving}>
          {action.planItemContent ? action.planItemContent(taskDetail) : action.content}
        </fieldset>
        {discard && <div role="status" className="day-alert">有尚未保存的修改。再次取消将丢弃本次输入。</div>}
        {error != null && <section role="alert" className={segmentOverlap || rangeError ? 'day-alert day-conflict' : 'day-alert'}>
          {rangeError ? <p className="day-overlap-text"><CircleX size={16} aria-hidden />{action.invalidRangeMessage?.(form.getValues())}</p>
            : !segmentOverlap || !overlaps.some(s => s.state === 'RUNNING') ? <div>{segmentOverlap ? '未保存：执行时段重叠。' : errorMessage(error)}</div> : null}
          {unmetDeps.length > 0 && <ul>{unmetDeps.map(d => d.goal
            ? <li key={`goal:${d.goal.id}`}>{goalPrecedenceMessage([d.goal])}</li>
            : d.phase
            ? <li key={`phase:${d.phase.id}`}>{phasePrecedenceMessage([d.phase])}</li>
            : <li key={`task:${d.taskId}`}>前置任务「{d.taskName}」{d.predecessorCancelled ? '已取消' : '尚未完成'}</li>)}</ul>}
          {executionLock && <p>{executionLock}</p>}
          {overlaps.length > 0 && <ul className="day-overlap-list">{overlaps.map(s => <li key={s.segmentId}>
            <div className="day-overlap-text"><CircleX size={16} aria-hidden />
              <span>{s.state === 'RUNNING'
                ? `未保存： 「${s.ownerName}」的计时从 ${displayBusinessTime(s.startedAt, zone)} 起仍在运行，与本次记录的时段重叠。`
                : `与${s.ownerType === 'PLAN_ITEM' ? '计划项' : '计划外活动'}「${s.ownerName}」的执行时段 ${displayTime(s.startedAt, zone)}—${s.endedAt ? displayTime(s.endedAt, zone) : ''} 重叠。首尾相接不算重叠。`}</span>
            </div>
            {segmentOverlap && s.state === 'RUNNING' && correctTimer && <button type="button" className={temporal ? 'button-secondary' : 'day-link'} disabled={saving}
              onClick={() => void openTimerCorrection(s.segmentId)}>修正结束时刻</button>}
          </li>)}</ul>}
          {timerReadMsg && <p role="status">{timerReadMsg}</p>}
          {((action.refreshAfterConflict && problem?.status === 409) || problem?.code === 'EXECUTION_DEPENDENCY_UNMET') &&
            <button type="button" className="day-link" disabled={saving} onClick={() => void readLatest()}>读取最新反馈</button>}
        </section>}
        {segmentOverlap && action.variant === 'activity-create' && <small className="muted">修正结束时刻或停止计时后，再次保存时会重新校验本次时段。停止计时不会让重叠自动消除。</small>}
        {action.contentAfterFeedback}
        {segmentOverlap && !temporal && <p className="day-inline-error">有未保存的修改</p>}
        <footer>
          {temporal && (dirty || segmentOverlap || rangeError) && <span className="day-temporal-unsaved">有未保存的修改</span>}
          {action.confirmationNote && <span className="muted">{action.confirmationNote}</span>}
          <button type="button" ref={cancelBtn} className="button-secondary" onClick={cancel} disabled={saving}>{discard ? '放弃修改' : '取消'}</button>
          <button type="submit" className={action.danger ? 'button-danger' : 'button-primary'} aria-disabled={saving || undefined}
            disabled={!saving && (blocked || (readTaskScope && !taskScopeReady))}>{saving ? '提交中…' : action.submitLabel}</button>
        </footer>
      </form>
    </FormProvider>
  </Dialog>
    <DesignAlert title="有未保存的修改" open={nav.status === 'blocked'} cancel="继续编辑"
      onCancel={nav.status === 'blocked' ? nav.reset : undefined} action="放弃并离开"
      confirm={() => { if (nav.status === 'blocked') { resolvedEdits.current = true; close(); nav.proceed(); } }} danger>
      离开后，本次输入将丢失。
    </DesignAlert>
  </>;
}

export function TagField({ tags, value }: { tags: ActivityTagVO[]; value?: string }) {
  const { register, formState } = useFormContext<DayFields>();
  return <label>活动标签<NativeSelect className="w-full" aria-label="活动标签" aria-invalid={!!formState.errors.activityTagId} {...register('activityTagId')} required defaultValue={value ?? ''}>
    <NativeSelectOption value="" disabled>请选择活动标签</NativeSelectOption>
    {tags.map(t => <NativeSelectOption key={t.activityTagId} value={t.activityTagId}>{t.name}</NativeSelectOption>)}
  </NativeSelect></label>;
}

export function DayInput({ label, displayLabel = label, name, ...props }: Omit<ComponentProps<'input'>, 'name'> & { label: string; displayLabel?: string; name: DayFieldName }) {
  const { register, formState } = useFormContext<DayFields>();
  return <label>{displayLabel}<input {...props} data-edit-field={name} aria-label={label} aria-invalid={!!formState.errors[name]} {...register(name)} /></label>;
}

export function TemporalInput({ name, label, required, businessDate, latestDate }: { name: 'start' | 'end'; label: string; required?: boolean; businessDate: string; latestDate?: string }) {
  const { field, fieldState } = useController<DayFields>({ name, defaultValue: '' });
  return <div className="field flex flex-col gap-1.5"><span className="text-sm font-medium">{label}</span>
    <ChineseBusinessTimeInput name={name} inputRef={field.ref} label={label} businessDate={businessDate} latestDate={latestDate} value={field.value} required={required} invalid={fieldState.invalid} showQuickPicks onChange={field.onChange} />
  </div>;
}

export function DayTextarea({ label, name, ...props }: Omit<ComponentProps<'textarea'>, 'name'> & { label: string; name: DayFieldName }) {
  const { register, formState } = useFormContext<DayFields>();
  return <label>{label}<textarea {...props} data-edit-field={name} aria-label={label} aria-invalid={!!formState.errors[name]} {...register(name)} /></label>;
}

export const RangeFields = ({ required = true, businessDate }: { required?: boolean; businessDate: string }) => <>
  <TemporalInput label="开始" name="start" required={required} businessDate={businessDate} />
  <TemporalInput label="结束" name="end" required={required} businessDate={businessDate} />
</>;

const timeInput = (local: string, instant?: string, zone?: string): LocalDateTimeDTO =>
  !instant || !zone || local !== formatLocal(instant, zone) ? { local } : localPointForInstant(local, instant);

export function readRange(data: DayFields, original?: TimeRange, zone?: string): TimeRangeDTO {
  if (!data.start || !data.end) throw new Error('请填写完整的起止时刻。');
  return { start: timeInput(data.start, original?.startAt, zone), end: timeInput(data.end, original?.endAt, zone) };
}
