import { useEffectEvent, useId, useImperativeHandle, useLayoutEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { FieldConflictChoices } from '../../../components/common/ContractFormFeedback';
import { DesignAlert, DesignToast, useDesignToast } from '../../../components/common/DesignFeedback';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { DateField } from '../../../components/common/DateField';
import { Input } from '../../../components/ui/input';
import { NativeSelect, NativeSelectOption } from '../../../components/ui/native-select';
import { Textarea } from '../../../components/ui/textarea';
import { useServiceUnavailable } from '../../../app/service-health';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { ProblemError } from '../../../lib/http';
import { checkEditorPlanningSpace, readEditorSelection, restoreEditorSelection, useEditorPlanningSpace, type EditorSelection } from '../../../lib/editorDraft';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import type { Problem } from '../../../types/api';
import { useSaveGoalEdit, type GoalEditTarget } from '../api/goals';
import { useGoalMenuDialog, type GoalMenuDialog } from './GoalActionsMenu';
import { priorities, type GoalHeader, type GoalImpact, type Milestone, type Phase } from '../types/goal';

const labels = {
  name: '名称',
  description: '说明',
  currentLevel: '当前水平',
  expectedOutcome: '期望成果',
  completionCriteria: '完成标准',
  deadlineDate: '截止日期',
  resourceLimits: '资源限制',
  priority: '优先级',
} as const;

type Field = keyof typeof labels;
type Draft = Partial<Record<Field, string>>;
type Conflict = NonNullable<Problem['versionConflict']>;
type PersistedGoalEdit = {
  baseline: Draft;
  draft: Draft;
  baseVersion: number;
  conflict?: Conflict;
  retryFields?: Field[];
  focus?: EditorSelection;
};
const goalDrafts = new Map<string, PersistedGoalEdit>();

type EditAttempt = {
  payload: { baseVersion: number } & Partial<Record<Field, string | null>>;
  headers: HeadersInit;
  fields: Field[];
};
type EditFeedback = { message: string; impact?: string };
type Props = {
  target: GoalEditTarget;
  data: GoalHeader | Milestone | Phase;
  goalId: string;
  title: string;
  triggerText: string;
  menu?: GoalMenuDialog;
  onSaved?: (feedback: EditFeedback) => void;
  triggerHidden?: boolean;
  onResume?: () => void;
};
type EditFormProps = Omit<Props, 'triggerText' | 'menu' | 'triggerHidden' | 'onResume'> & {
  leaveRef: RefObject<GoalEditFormHandle | null>;
  onDismiss: () => void;
  space?: string;
  draftKey?: string;
};

export type GoalEditFormHandle = { requestLeave: () => void; restoreFocus: () => boolean };

const impactFields: Field[] = ['deadlineDate', 'priority', 'completionCriteria'];

function initialValues(data: Props['data']): Draft {
  const core = { name: data.name, description: data.description ?? '' };
  if (!('goalId' in data)) return core;
  return {
    ...core,
    currentLevel: data.currentLevel ?? '',
    expectedOutcome: data.expectedOutcome ?? '',
    ...(data.status === 'COMPLETED' ? {} : { completionCriteria: data.completionCriteria ?? '' }),
    resourceLimits: data.resourceLimits ?? '',
    deadlineDate: data.deadlineDate ?? '',
    priority: data.priority,
  };
}

function displayValue(field: Field, value: string) {
  if (field === 'priority' && value in priorities) return priorities[value as keyof typeof priorities];
  return value || '未填写';
}

function fieldValue(value: unknown): string {
  if (!value || typeof value !== 'object') return '';
  for (const key of ['text', 'date', 'enumValue'] as const) {
    if (key in value && typeof (value as Record<string, unknown>)[key] === 'string') {
      return (value as Record<typeof key, string>)[key];
    }
  }
  return '';
}

export function GoalEditDialog(props: Props) {
  const space = useEditorPlanningSpace();
  if (!space) return null;
  const draftKey = JSON.stringify([space, props.target.kind, props.target.id]);
  return <GoalPropertyEditor {...props} key={draftKey} draftKey={draftKey} space={space} />;
}

function GoalPropertyEditor({ triggerText, menu, onSaved, triggerHidden, onResume, draftKey, space, ...editor }:
  Props & { draftKey: string; space: string }) {
  const [resumed] = useState(() => goalDrafts.has(draftKey));
  const [open, setOpen] = useState(resumed);
  const trigger = useRef<HTMLButtonElement>(null);
  const form = useRef<GoalEditFormHandle>(null);
  const { toast, showToast, dismissToast } = useDesignToast();
  const resumeEditor = useEffectEvent(() => onResume?.());
  useLayoutEffect(() => { if (resumed) resumeEditor(); }, [resumed]);
  function dismiss() {
    goalDrafts.delete(draftKey);
    setOpen(false);
    menu?.close();
  }
  function openEditor() {
    dismissToast();
    setOpen(true);
  }

  useGoalMenuDialog(menu, openEditor);
  return <>
    <Dialog open={open} onOpenChange={next => {
      if (next) openEditor();
      else form.current?.requestLeave();
    }}>
      {!menu && <DialogTrigger asChild><Button ref={trigger} hidden={triggerHidden} type="button" variant="outline" className="goal-edit-trigger">{triggerText}</Button></DialogTrigger>}
      <DialogContent className="ui-theme ui-dialog goal-edit-dialog" overlayClassName="ui-dialog-scrim"
        data-target={editor.target.kind} aria-describedby={undefined} showCloseButton={false}
        onOpenAutoFocus={event => { if (form.current?.restoreFocus()) event.preventDefault(); }}
        onCloseAutoFocus={event => {
          event.preventDefault();
          (menu?.trigger ?? trigger).current?.focus({ preventScroll: true });
        }}>
        <GoalEditForm {...editor} draftKey={draftKey} space={space} leaveRef={form} onDismiss={dismiss} onSaved={feedback => {
          showToast({ kind: 'success', message: feedback.message, detail: onSaved ? undefined : feedback.impact });
          onSaved?.(feedback);
        }} />
      </DialogContent>
    </Dialog>
    <DesignToast toast={toast} dismiss={dismissToast} />
  </>;
}

export function GoalEditForm({ target, data, goalId, title, onSaved, leaveRef, onDismiss, draftKey, space }: EditFormProps) {
  const formId = useId();
  const [saved] = useState(() => draftKey ? goalDrafts.get(draftKey) : undefined);
  const [baseline, setBaseline] = useState<Draft>(() => saved?.baseline ?? initialValues(data));
  const [draft, setDraft] = useState<Draft>(() => saved?.draft ?? initialValues(data));
  const [baseVersion, setBaseVersion] = useState(saved?.baseVersion ?? data.version);
  const [conflict, setConflict] = useState<Conflict | undefined>(saved?.conflict);
  const [retryFields, setRetryFields] = useState<Field[] | undefined>(saved?.retryFields);
  const [error, setError] = useState<unknown>();
  const [pending, setPending] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [unverified, setUnverified] = useState<EditAttempt>();
  const [readBack, setReadBack] = useState<{ version: number; valuesMatch: boolean }>();
  const writing = useRef(false);
  const recoveryAction = useRef<HTMLButtonElement>(null);
  const selection = useRef(saved?.focus);
  const restoredSelection = useRef(saved?.focus);
  const idempotency = useIdempotencyKey();
  const disconnected = useServiceUnavailable();
  const { save, refresh, readLatest } = useSaveGoalEdit(goalId);
  const recovery = useWriteReadBack(async () => {
    if (!unverified) return;
    if (space) await checkEditorPlanningSpace(space);
    const current = await readLatest(target);
    const values: Partial<Record<Field, string | null>> = current;
    setReadBack({ version: current.version, valuesMatch: unverified.fields.every(field => values[field] === unverified.payload[field]) });
  });
  const fields = Object.keys(baseline) as Field[];
  const changed = fields.filter(field => draft[field] !== baseline[field]);
  const dirty = changed.length > 0;
  const live = data.version < baseVersion ? baseline : initialValues(data);

  useLayoutEffect(() => {
    if (!draftKey) return;
    if (dirty) goalDrafts.set(draftKey, { baseline, draft, baseVersion, conflict, retryFields, focus: selection.current });
    else goalDrafts.delete(draftKey);
  }, [baseVersion, baseline, conflict, dirty, draft, draftKey, retryFields]);

  function rememberSelection(target: EventTarget) {
    selection.current = readEditorSelection(target);
    const previous = draftKey ? goalDrafts.get(draftKey) : undefined;
    if (previous) previous.focus = selection.current;
  }

  function restoreFocus() {
    const focus = restoredSelection.current;
    restoredSelection.current = undefined;
    return focus ? restoreEditorSelection(formId, focus) : false;
  }

  function change(field: Field, value: string) {
    if (!changed.includes(field)) setBaseline({ ...baseline, [field]: live[field] });
    if (!dirty && data.version > baseVersion) setBaseVersion(data.version);
    setDraft({ ...draft, [field]: value });
  }

  function requestLeave() {
    if (writing.current || recovery.reading || confirmLeave) return;
    if (changed.length > 0) setConfirmLeave(true);
    else onDismiss();
  }
  useImperativeHandle(leaveRef, () => ({ requestLeave, restoreFocus }));

  function resolve(field: Field, current: string, keepMine: boolean) {
    if (!conflict) return;
    idempotency.clear();
    const nextBaseline = { ...baseline, [field]: current };
    const nextDraft = keepMine ? draft : { ...draft, [field]: current };
    setBaseline(nextBaseline);
    setDraft(nextDraft);
    const remaining = conflict.fields.filter(item => item.field !== field);
    if (remaining.length) setConflict({ ...conflict, fields: remaining });
    else {
      setBaseVersion(conflict.currentVersion);
      setConflict(undefined);
      if (fields.every(field => nextBaseline[field] === nextDraft[field])) {
        onDismiss();
      }
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (unverified || conflict || !changed.length) return;
    const payload = { baseVersion, ...Object.fromEntries(changed.map(field => [field, draft[field] || null])) };
    void saveEdit({ payload, headers: idempotency.headers(payload).headers, fields: changed });
  }

  async function saveEdit(attempt: EditAttempt) {
    if (disconnected || recovery.required || writing.current) return;
    writing.current = true;
    setPending(true);
    setError(undefined);
    try {
      if (space) await checkEditorPlanningSpace(space);
      const { name, impact, stale } = await save(target, attempt.payload, attempt.headers);
      const detail = impact ? goalImpactMessage(impact, attempt.fields)
        : stale ? `${stale} 条待确认变更需重新校验。` : undefined;
      onSaved?.({ message: `已保存「${name}」`, impact: detail });
      onDismiss();
    } catch (cause) {
      if (isUncertainWrite(cause)) {
        setUnverified(attempt);
        setReadBack(undefined);
        recovery.requireFor(cause);
      } else {
        setUnverified(undefined);
        if (cause instanceof ProblemError && cause.problem.code === 'VERSION_CONFLICT' && cause.problem.versionConflict?.fields.length) {
          setConflict(cause.problem.versionConflict);
          // 只有这批提交过的字段经过冲突检查，可以基于新版本重试。
          setRetryFields(attempt.fields);
        } else setError(cause);
        if (cause instanceof ProblemError && cause.problem.status === 409) void refresh();
      }
    } finally {
      writing.current = false;
      setPending(false);
    }
  }

  const leaveConfirmation = confirmLeave && <DesignAlert title="放弃未保存的修改？" action="放弃修改" confirm={onDismiss}
    danger cancel="继续编辑" onCancel={() => setConfirmLeave(false)}
    fallbackFocus={() => (recoveryAction.current ?? document.getElementById(formId + 'name'))?.focus({ preventScroll: true })}>
    {title}
  </DesignAlert>;

  if (unverified) {
    const unchanged = readBack?.version === unverified.payload.baseVersion;
    const matching = readBack?.valuesMatch === true;
    const verificationTitle = recovery.required ? '保存结果待核实'
      : matching ? '保存结果仍待核实' : unchanged ? '改动尚未保存' : '当前值与本次修改不一致';
    const verificationMessage = recovery.required ? '请读取当前值，再按读回结果继续。'
      : matching ? '当前值与本次修改一致。可按原请求重试，确认服务是否处理了该请求。'
        : unchanged ? '你的修改已保留。' : '你的修改已保留。重试时会校验版本与字段冲突。';
    return <>
      <DialogTitle>{verificationTitle}</DialogTitle>
      <div className="goal-edit-recovery" aria-busy={recovery.reading || pending}>
        <p role="status">{verificationMessage}</p>
        <Feedback error={recovery.error} />
        <footer>
          <Button type="button" variant="outline" disabled={recovery.reading || pending} onClick={requestLeave}>关闭</Button>
          {recovery.required ? <Button key="read" ref={recoveryAction} type="button" autoFocus disabled={recovery.reading}
            onClick={() => void recovery.read()}>{recovery.reading ? '正在读取…' : '读取最新结果'}</Button>
            : <Button key="retry" ref={recoveryAction} type="button" autoFocus disabled={disconnected || pending}
              onClick={() => void saveEdit(unverified)}>{pending ? '正在保存…' : '按原请求重试'}</Button>}
        </footer>
      </div>
      {leaveConfirmation}
    </>;
  }

  return <>
    <DialogTitle>{title}</DialogTitle>
    <form className="goal-edit-form" onSubmit={submit} aria-busy={pending}
      onFocus={event => rememberSelection(event.target)} onSelect={event => rememberSelection(event.target)}>
      <Feedback error={error} />
      <div className="goal-edit-scroll">
        <fieldset className="goal-edit-fields" data-target={target.kind} disabled={pending}>
          {fields.map(field => {
            const changedByOther = conflict?.fields.find(item => item.field === field);
            const current = fieldValue(changedByOther?.currentValue);
            const label = labels[field];
            const id = formId + field;
            const disabled = retryFields != null && !retryFields.includes(field);
            const shortField = field === 'deadlineDate' || field === 'priority';
            const value = changed.includes(field) ? draft[field] : live[field];
            return <div className="goal-edit-field" key={field} data-half={shortField && !changedByOther || undefined}>
              <label htmlFor={id}>{label}</label>
              {field === 'priority' ? <NativeSelect id={id} disabled={disabled} value={value} onChange={event => change(field, event.target.value)}>
                {Object.entries(priorities).map(([value, name]) => <NativeSelectOption key={value} value={value}>{name}</NativeSelectOption>)}
              </NativeSelect> : field === 'deadlineDate'
                ? <DateField id={id} editField={field} disabled={disabled} value={value ?? ''} onChange={next => change(field, next)} />
                : field === 'name'
                ? <Input id={id} data-edit-field={field} disabled={disabled} value={value} type="text" required
                  autoFocus={!saved?.focus} maxLength={200} onChange={event => change(field, event.target.value)} />
                : <Textarea id={id} data-edit-field={field} disabled={disabled} value={value} rows={target.kind === 'goal' ? 1 : 3}
                  maxLength={4000} onChange={event => change(field, event.target.value)} />}
              {changedByOther && <FieldConflictChoices field={changedByOther} label={label}
                current={displayValue(field, current)} mine={displayValue(field, draft[field] ?? '')}
                choose={keepMine => resolve(field, current, keepMine)} />}
            </div>;
          })}
        </fieldset>
      </div>
      <footer>
        {changed.length > 0 && <small className="muted">
          {conflict ? `${conflict.fields.length} 个字段待处理` : '有未保存的修改'}
        </small>}
        <Button type="button" variant="outline" disabled={pending} onClick={requestLeave}>取消</Button>
        <Button type="submit" disabled={disconnected || pending || !changed.length || !!conflict}>{pending ? '正在保存…' : '保存'}</Button>
      </footer>
    </form>
    {leaveConfirmation}
  </>;
}

function goalImpactMessage(impact: GoalImpact, fields: Field[]): string {
  const edited = impactFields.filter(field => fields.includes(field)).map(field => labels[field]).join('、');
  return `已保存。${edited}变更可能影响未达成的里程碑 ${impact.openMilestoneCount} 个、待办任务 ${impact.todoTaskCount} 个。`;
}
