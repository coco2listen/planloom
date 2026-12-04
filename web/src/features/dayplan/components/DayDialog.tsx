import { useBlocker, useLocation } from '@tanstack/react-router';
import { CircleX, X } from 'lucide-react';
import { localPointForInstant } from '../../../lib/business-time';
import { useEffect, useEffectEvent, useId, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { FormProvider, useForm, useFormContext, useWatch } from 'react-hook-form';
import { ZodError } from 'zod';
import { Dialog } from '../../../components/common/Dialog';
import { DesignAlert } from '../../../components/common/DesignFeedback';
import { NativeSelect, NativeSelectOption } from '../../../components/ui/native-select';
import type { LocalDateTimeDTO, TimeRange } from '../../../types/business-time';
import type { ActivityTagVO } from '../../schedule/types/schedule';
import type { TimeRangeDTO } from '../types/dayplan';
import { useOnServiceRecovery, useServiceUnavailable } from '../../../app/service-health';
import { ProblemError, TransportError } from '../../../lib/http';
import { readEditorSelection, restoreEditorSelection, type EditorSelection } from '../../../lib/editorDraft';
import type { Problem } from '../../../types/api';
import { useTaskDetail } from '../../task/api/tasks';
import { taskStatuses } from '../../task/types/task';
import { displayBusinessTime, displayRange, displayTime, formatLocal } from '../../../lib/business-time';
import {
  checkDayRequestWorkspace, clearDayRequest, prepareDayRequest, trackDayRequest, useDayWorkspace,
  type DayCommandRecovery, type DayRequest,
} from '../hooks/useDayCommandRecovery';

export function idempotencyHeaders(key: string): HeadersInit {
  return { 'Idempotency-Key': key };
}

export function errorMessage(error: unknown) {
  return error instanceof TransportError ? '连接已中断，请检查本地服务。'
    : error instanceof Error ? error.message : '操作失败，请重试。';
}

export function isDeletedResource(error: unknown): error is ProblemError {
  return error instanceof ProblemError && error.status === 410 && error.problem.code === 'RESOURCE_DELETED';
}

export type DayFields = Partial<Record<'activityTagId' | 'end' | 'name' | 'note' | 'reason' | 'start' | 'kind' | 'taskId'
  | 'executionResult' | 'estimatedProgress' | 'executionPosition' | 'issue' | 'reasonableMinutes' | 'reconsiderDate' | 'reviewSequenceId' | 'reviewMarked' | 'reviewCoverage', string>>;
type DayFieldName = keyof DayFields;
type DayConflictField = NonNullable<Problem['versionConflict']>['fields'][number];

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
  editorWorkspace?: string;
  editorDraft?: { id: string; data?: DayFields; selection?: EditorSelection; error?: unknown; request?: DayRequest };
  variant?: 'activity-create' | 'timer-correction';
  invalidRangeMessage?: (input: DayFields) => string;
  prepare?: (data: DayFields, key: string) => void | Promise<void>;
  submit: (data: DayFields, key: string) => Promise<unknown>;
  readResult?: (data: DayFields, key: string) => Promise<boolean | 'segment-deleted'>;
  timerReceipt?: true;
  onTimerSegmentDeleted?: () => void;
  handleProblem?: (problem: Problem) => boolean;
  resolveConflict?: (problem: Problem) => Promise<boolean>;
  fieldResolution?: {
    fields: Partial<Record<string, { label: string; display: (value: unknown) => string; useCurrent: (value: unknown) => DayFields }>>;
    rebase: (version: number) => void;
  };
  afterSave?: () => void;
  confirmationNote?: string;
  dialogClassName?: string;
  refreshAfterConflict?: boolean;
  initialError?: unknown;
  initialRequest?: DayRequest;
  initialReadBack?: boolean;
  initialReadError?: string;
  resumeRead?: boolean;
  restoreFocus?: () => void;
};

export function DayRecoveryNotice({ recovery, resume }: { recovery: DayCommandRecovery; resume: () => void }) {
  return <div className="day-alert" role="status">
    <span>{recovery.busy ? '正在核实上次操作…' : `「${recovery.action.title}」的结果待核实。`}</span>
    <button className="day-link" type="button" disabled={recovery.busy} onClick={resume}>核实上次操作</button>
  </div>;
}

const openDaySurface = '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]';

export function DayDialog({ action, close, refresh, zone, correctTimer }: {
  action: DayForm;
  close: () => void;
  refresh: (throwOnError?: boolean, cancelRefetch?: boolean) => Promise<unknown>;
  zone: string;
  correctTimer?: (segmentId: string) => Promise<boolean>;
}) {
  const disconnected = useServiceUnavailable();
  const workspace = useDayWorkspace();
  const blocked = disconnected || Boolean(action.editorDraft && !workspace)
    || Boolean(action.editorWorkspace && action.editorWorkspace !== workspace);
  const scope = useLocation({ select: location => location.pathname });
  const dialogId = useId();
  const initialRequest = action.initialRequest ?? action.editorDraft?.request;
  const form = useForm<DayFields>({ defaultValues: initialRequest?.data ?? action.editorDraft?.data ?? action.defaultValues });
  const [kind, taskId] = useWatch({ control: form.control, name: ['kind', 'taskId'], disabled: !action.planItemContent });
  const readTaskScope = Boolean(action.planItemContent && kind === 'TASK' && taskId);
  const taskDetail = useTaskDetail(taskId ?? '', readTaskScope);
  const taskScopeReady = readTaskScope && taskDetail.isSuccess && !taskDetail.isFetching;
  const formElement = useRef<HTMLFormElement>(null);
  const savedSelection = useRef(action.editorDraft?.selection);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const busy = useRef(false);
  const resolvedEdits = useRef(false);
  const retry = useRef<DayRequest | null>(initialRequest ?? null);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const openDialogsAtCancel = useRef<Set<Element> | null>(null);
  const [dirty, setDirty] = useState(Boolean(action.editorDraft?.data));
  const [discard, setDiscard] = useState(false);
  const navigation = useBlocker({
    shouldBlockFn: ({ current, next }) => !busy.current && !resolvedEdits.current && current.pathname !== next.pathname,
    enableBeforeUnload: false,
    disabled: !dirty || leaving,
    withResolver: true,
  });
  const [readBack, setReadBack] = useState(action.initialReadBack ?? false);
  const [readError, setReadError] = useState(action.initialReadError ?? '');
  const [timerReplayRejected, setTimerReplayRejected] = useState(false);
  const [timerReadMessage, setTimerReadMessage] = useState('');
  const [error, setError] = useState<unknown>(action.initialError ?? action.editorDraft?.error ?? null);
  const problem: Problem | undefined = error instanceof ProblemError ? error.problem : undefined;
  const segmentOverlap = problem?.code === 'SEGMENT_OVERLAP';
  const fixedOverlaps = problem?.code === 'FIXED_OCCUPATION_OVERLAP'
    ? problem.schedulingConflicts?.flatMap(conflict => conflict.occupation ? [conflict.occupation] : []) ?? [] : [];
  const dependencyConflicts = problem?.schedulingConflicts?.flatMap(conflict => conflict.dependency ? [conflict.dependency] : []) ?? [];
  const unmetDependencies = [...new Map(dependencyConflicts.map(dependency => [dependency.taskId, dependency])).values()];
  const rangeError = action.invalidRangeMessage && problem?.code === 'INVALID_TIME_RANGE';
  const temporalEditor = action.variant != null;
  const resolvedFields = action.fieldResolution?.fields;
  const conflictFields = problem?.versionConflict?.fields;
  const hasFieldResolution = conflictFields?.length && conflictFields.every(({ field }) => resolvedFields?.[field]);
  const { subscribe } = form;
  useEffect(() => {
    const editor = action.editorDraft;
    if (!editor) return;
    return subscribe({ formState: { values: true }, callback: ({ values }) => {
      if (editor.data) editor.data = { ...values };
    } });
  }, [action.editorDraft, subscribe]);
  useEffect(() => {
    if (action.editorDraft) {
      action.editorDraft.error = error;
      action.editorDraft.request = retry.current ?? undefined;
    }
  }, [action.editorDraft, error]);

  function cancel() {
    if (busy.current || leaving) return;
    if (dirty && !discard && !action.discardChangesOnCancel) {
      setDiscard(true);
      return;
    }
    openDialogsAtCancel.current = new Set(document.querySelectorAll(openDaySurface));
    setLeaving(true);
  }

  async function finish(request: DayRequest, segmentDeleted = false) {
    await refresh(false, Boolean(action.readResult));
    clearDayRequest(scope, request);
    retry.current = null;
    resolvedEdits.current = true;
    close();
    if (segmentDeleted) action.onTimerSegmentDeleted?.();
    else action.afterSave?.();
  }

  async function checkLatest() {
    setReadError('');
    const request = retry.current;
    try {
      if (request && action.readResult) {
        trackDayRequest(scope, action, request, true);
        await checkDayRequestWorkspace(request);
        const result = await action.readResult(request.data, request.key);
        if (result) {
          await finish(request, result === 'segment-deleted');
          return true;
        }
        if (request.failedTimerReplay) {
          await refresh(false, true);
          clearDayRequest(scope, request);
          retry.current = null;
          setTimerReplayRejected(true);
          setError(new Error('原计时请求未提交。' + request.failedTimerReplay.message));
          return false;
        }
      }
      await refresh(!request || !action.readResult, Boolean(action.readResult));
      setReadBack(true);
      return true;
    } catch (cause) {
      setReadBack(false);
      if (request) setReadError(errorMessage(cause));
      return false;
    } finally {
      if (request && retry.current === request) {
        // 已确认的请求由 finish 清除。未确认的请求可以从原路由继续核实。
        trackDayRequest(scope, action, request, false);
      }
    }
  }

  async function submit(input: DayFields) {
    if (leaving || blocked || busy.current || timerReplayRejected || (retry.current && !readBack)) return;
    let request = retry.current;
    if (!request && action.planItemContent && input.kind === 'TASK' && (!taskScopeReady || input.taskId !== taskId)) return;
    busy.current = true;
    setSaving(true);
    setTimerReadMessage('');
    try {
      if (request && action.readResult) {
        try {
          await checkDayRequestWorkspace(request);
        } catch (cause) {
          setReadBack(false);
          setReadError(errorMessage(cause));
          return;
        }
      }
      setError(null);
      request ??= await prepareDayRequest(action, input, crypto.randomUUID());
      trackDayRequest(scope, action, request, true);
      await action.submit(request.data, request.key);
      await finish(request);
    } catch (cause) {
      if (request && request === retry.current && action.timerReceipt && isDeletedResource(cause)) {
        // 写端点也会因独立删除返回 410，先以原键回执判断是否提交。
        const replay = { ...request, failedTimerReplay: cause };
        retry.current = replay;
        setReadBack(false);
        await checkLatest();
        if (retry.current === replay) setError(new TransportError(true, cause));
        return;
      }
      const uncertain = request && cause instanceof TransportError && (cause.uncertain || retry.current);
      if (uncertain) {
        retry.current = request;
        setReadBack(false);
        // 自动核实时延续提交忙态，到需要用户介入时再显示核实入口。
        if (action.readResult) {
          await checkLatest();
          if (retry.current !== request) return;
        }
      } else {
        if (request) clearDayRequest(scope, request);
        retry.current = null;
      }
      if (cause instanceof ProblemError && action.handleProblem?.(cause.problem)) {
        await refresh(false, true);
        close();
        return;
      }
      if (cause instanceof ZodError) {
        for (const issue of cause.issues) {
          const field = inputName(issue.path);
          if (field) form.setError(field, { type: 'contract', message: '输入格式或长度无效' });
        }
        setError(new Error('请检查输入格式与长度。'));
      } else {
        setError(uncertain && cause instanceof TransportError && !cause.uncertain ? new TransportError(true, cause) : cause);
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
      return await checkLatest();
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

  function resolveDayField(field: DayConflictField, useCurrent: boolean) {
    const conflict = problem?.versionConflict;
    const editor = resolvedFields?.[field.field];
    if (!problem || !conflict || !editor || !action.fieldResolution) return;
    if (useCurrent) {
      for (const [name, value] of Object.entries(editor.useCurrent(field.currentValue))) {
        form.resetField(name as DayFieldName, { defaultValue: value ?? '' });
      }
      if (action.editorDraft) action.editorDraft.data = form.getValues();
    }
    const remaining = conflict.fields.filter(candidate => candidate !== field);
    if (remaining.length) {
      setError(new ProblemError(problem.status, { ...problem, versionConflict: { ...conflict, fields: remaining } }));
    } else {
      action.fieldResolution.rebase(conflict.currentVersion);
      setError(null);
    }
  }

  const uncertain = error instanceof TransportError && error.uncertain;
  const resumeRead = useEffectEvent(readLatest);
  const resumeOnMount = useRef(action.resumeRead || Boolean(action.editorDraft?.request));
  useEffect(() => { if (resumeOnMount.current) void resumeRead(); }, []);
  useEffect(() => {
    const editor = action.editorDraft;
    if (!editor) return;
    function rememberFocusedField() {
      const active = document.activeElement;
      if (!active || !formElement.current?.contains(active)) return;
      const selection = readEditorSelection(active);
      if (selection && editor) editor.selection = selection;
    }
    document.addEventListener('selectionchange', rememberFocusedField, true);
    return () => document.removeEventListener('selectionchange', rememberFocusedField, true);
  }, [action.editorDraft]);
  useOnServiceRecovery(() => { if (uncertain && !readBack) void readLatest(); });
  const overlaps = [...(problem?.segmentConflicts ?? [])].sort((a, b) => Number(b.state === 'RUNNING') - Number(a.state === 'RUNNING'));
  function rememberSelection(target: EventTarget) {
    const editor = action.editorDraft;
    if (!editor) return;
    const selected = readEditorSelection(target);
    if (selected) editor.selection = selected;
  }

  return <><Dialog title={action.title} open={!leaving} close={cancel} onClosed={close} busy={saving} className={action.dialogClassName}
    restoreFocus={() => {
      const previouslyOpen = openDialogsAtCancel.current;
      if (previouslyOpen && [...document.querySelectorAll(openDaySurface)].some(dialog => !previouslyOpen.has(dialog))) return false;
      if (!action.restoreFocus) return true;
      action.restoreFocus();
      return false;
    }}
    initialFocus={() => {
      if (action.confirmationNote) return cancelButton.current;
      const selected = savedSelection.current;
      savedSelection.current = undefined;
      const input = selected && formElement.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[data-edit-field="${selected.field}"]`);
      if (!input || !selected || input.disabled || document.activeElement !== document.body) return null;
      input.id = dialogId + selected.field;
      requestAnimationFrame(() => { if (document.activeElement === input) restoreEditorSelection(dialogId, selected); });
      return input;
    }}>
    <FormProvider {...form}>
    <form ref={formElement} className="day-dialog-form" data-variant={action.variant} data-correction-range={rangeError || undefined}
      data-draft-decision={action.confirmationNote != null || undefined} data-segment-overlap={segmentOverlap || undefined} onSubmit={form.handleSubmit(submit)}
      onFocus={event => rememberSelection(event.target)} onKeyUp={event => rememberSelection(event.target)}
      onChange={event => {
        setDirty(true);
        setDiscard(false);
        rememberSelection(event.target);
        if (action.editorDraft) action.editorDraft.data = form.getValues();
      }}>
      <fieldset className="contents" disabled={uncertain || (saving && !!action.readResult)}>
        {action.planItemContent ? action.planItemContent(taskDetail) : action.content}
      </fieldset>
      {discard && <div role="status" className="day-alert">有尚未保存的修改。再次取消将丢弃本次输入。</div>}
      {error != null && <section role="alert" className={segmentOverlap || rangeError ? 'day-alert day-conflict' : 'day-alert'}>
        {rangeError
          ? <p className="day-overlap-text"><CircleX size={16} aria-hidden />{action.invalidRangeMessage?.(form.getValues())}</p>
          : !segmentOverlap || !overlaps.some(segment => segment.state === 'RUNNING')
            ? <div>{uncertain ? '结果待核实。请先读取最新数据。' : segmentOverlap ? '未保存：执行时段重叠。' : errorMessage(error)}</div>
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
        {hasFieldResolution ? conflictFields?.map(field => {
          const editor = resolvedFields?.[field.field];
          if (!editor) return null;
          return <fieldset key={field.field} className="day-conflict-field" aria-label={editor.label + '冲突'}>
            <legend>{editor.label}已更新</legend>
            <dl>
              <dt>当前值</dt><dd>{editor.display(field.currentValue)}</dd>
              <dt>你的修改</dt><dd>{editor.display(field.proposedValue)}</dd>
            </dl>
            {field.lastChange && <p className="day-panel-note">{displayBusinessTime(field.lastChange.changedAt, zone)} · {field.lastChange.clientLabel
              ?? (field.lastChange.channel === 'WEB' ? 'Web' : field.lastChange.channel)}</p>}
            <div className="day-actions">
              <button type="button" className="button-secondary" disabled={blocked || saving} onClick={() => resolveDayField(field, true)}>使用当前值</button>
              <button type="button" className="button-secondary" disabled={blocked || saving} onClick={() => resolveDayField(field, false)}>保留我的修改</button>
            </div>
          </fieldset>;
        }) : conflictFields?.map(field => {
          const label = field.field === 'timeRange' ? '计划时段' : field.field;
          const display = field.field === 'timeRange' ? (value: unknown) => {
            const interval = (value as { timeRange?: TimeRange } | null)?.timeRange;
            return interval ? displayRange(interval, zone) : '未填写';
          } : JSON.stringify;
          return <p key={field.field}>
            {label} · 当前值 {display(field.currentValue)} · 提交值 {display(field.proposedValue)}
            {field.lastChange && ` · ${field.lastChange.clientLabel ?? field.lastChange.channel}`}
          </p>;
        })}
        {problem?.versionConflict && !hasFieldResolution && action.resolveConflict ? <div className="day-actions">
          <button type="button" disabled={saving} onClick={() => { void readLatest().then((success) => { if (success) close(); }); }}>使用当前值</button>
          <button type="button" disabled={saving} onClick={() => {
            void action.resolveConflict?.(problem).then((resolved) => { if (resolved) setError(null); });
          }}>保留我的修改</button>
        </div> : null}
        {((action.refreshAfterConflict && problem?.status === 409) || problem?.code === 'EXECUTION_DEPENDENCY_UNMET') && <button type="button" className="day-link"
          disabled={saving} onClick={() => { void readLatest().then(success => { if (success) close(); }); }}>读取最新反馈</button>}
        {uncertain && readError && <p>读取失败：{readError}</p>}
        {uncertain && <button type="button" className="day-link" disabled={saving} onClick={() => void readLatest()}>
          {readBack ? '已读取，可手动重试' : '读取最新结果'}
        </button>}
      </section>}
      {segmentOverlap && action.variant === 'activity-create' &&
        <small className="muted">修正结束时刻或停止计时后，再次保存时会重新校验本次时段。停止计时不会让重叠自动消除。</small>}
      {action.contentAfterFeedback}
      {segmentOverlap && !temporalEditor && <p className="day-inline-error">有未保存的修改</p>}
      <footer>
        {temporalEditor && (dirty || segmentOverlap || rangeError) &&
          <span className="day-temporal-unsaved">有未保存的修改</span>}
        {action.editorDraft && blocked && <span className="muted" role="status">连接并核对规划空间后可继续保存。</span>}
        {action.confirmationNote && <span className="muted">{action.confirmationNote}</span>}
        <button type="button" ref={cancelButton} className="button-secondary" onClick={cancel} disabled={saving}>{discard ? '放弃修改' : '取消'}</button>
        <button type="submit" className={action.danger ? 'button-danger' : 'button-primary'}
          aria-disabled={saving || undefined}
          disabled={!saving && (blocked || timerReplayRejected || (retry.current ? !readBack : readTaskScope && !taskScopeReady) || !!problem?.versionConflict)}>
          {saving ? '提交中…' : uncertain ? '按原请求重试' : action.submitLabel}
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
