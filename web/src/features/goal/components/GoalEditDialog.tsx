import { useEffectEvent, useId, useImperativeHandle, useLayoutEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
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
import { readEntityHistory } from '../../audit/api/history';
import { editField, startFieldDraft, type FieldDraft, type FieldValues } from '../../../lib/versioned-field-draft';
import { useSaveGoalEdit, type GoalEditTarget } from '../api/goals';
import { useGoalMenuDialog, type GoalMenuDialog } from './GoalActionsMenu';
import { goalNatures, priorities, type GoalHeader, type GoalImpact, type Milestone, type Phase } from '../types/goal';

const labels = {
  name: '名称',
  description: '说明',
  currentLevel: '当前水平',
  expectedOutcome: '期望成果',
  completionCriteria: '完成标准',
  deadlineDate: '截止日期',
  resourceLimits: '资源限制',
  priority: '优先级',
  nature: '目标性质',
  recentFocus: '近期重点',
  progressNote: '实际进展',
} as const;

type Field = keyof typeof labels;
type PersistedGoalEdit = { draft: FieldDraft<Field>; focus?: EditorSelection };
const goalDrafts = new Map<string, PersistedGoalEdit>();

type EditAttempt = {
  payload: Partial<Record<Field, string | boolean | null>>;
  versionAtSubmit: number;
  space: string;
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

function initialValues(data: Props['data']): FieldValues<Field> {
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
    nature: data.nature ?? '',
    recentFocus: String(data.recentFocus ?? false),
    progressNote: data.progressNote ?? '',
  };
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
  const [draft, setDraft] = useState(() => saved?.draft ?? startFieldDraft(data.version, initialValues(data)));
  const { baseVersion, baseline, changes } = draft;
  const [error, setError] = useState<unknown>();
  const [pending, setPending] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [unverified, setUnverified] = useState<EditAttempt>();
  const [readBack, setReadBack] = useState<{ version: number; valuesMatch: boolean; current: FieldValues<Field> }>();
  const writing = useRef(false);
  const recoveryAction = useRef<HTMLButtonElement>(null);
  const selection = useRef(saved?.focus);
  const restoredSelection = useRef(saved?.focus);
  const disconnected = useServiceUnavailable();
  const currentSpace = useEditorPlanningSpace();
  const editingSpace = space ?? currentSpace;
  const { save, refresh, readLatest } = useSaveGoalEdit(goalId);
  const recovery = useWriteReadBack(async () => {
    if (!unverified) return;
    await checkEditorPlanningSpace(unverified.space);
    const current = await readLatest(target);
    await readEntityHistory('GOAL', goalId);
    await checkEditorPlanningSpace(unverified.space);
    const values: Partial<Record<Field, string | boolean | null>> = current;
    setReadBack({ version: current.version, current: initialValues(current),
      valuesMatch: unverified.fields.every(field => values[field] === unverified.payload[field]) });
  }, { autoRead: true });
  const fields = Object.keys(baseline) as Field[];
  const changed = fields.filter(field => changes[field] !== undefined);
  const dirty = changed.length > 0;
  const live = data.version < baseVersion ? baseline : initialValues(data);

  useLayoutEffect(() => {
    if (!draftKey) return;
    if (dirty) goalDrafts.set(draftKey, { draft, focus: selection.current });
    else goalDrafts.delete(draftKey);
  }, [dirty, draft, draftKey]);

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
    setDraft(current => editField(current, field, value, live[field], Math.max(data.version, current.baseVersion)));
  }

  function requestLeave() {
    if (writing.current || recovery.reading || confirmLeave) return;
    if (changed.length > 0) setConfirmLeave(true);
    else onDismiss();
  }
  useImperativeHandle(leaveRef, () => ({ requestLeave, restoreFocus }));

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!editingSpace || unverified || !changed.length) return;
    const payload = Object.fromEntries(changed.map(field => [
      field, field === 'recentFocus' ? changes[field] === 'true' : changes[field] || null,
    ]));
    void saveEdit({ payload, versionAtSubmit: data.version, fields: changed, space: editingSpace });
  }

  async function saveEdit(attempt: EditAttempt) {
    if (disconnected || recovery.required || writing.current) return;
    writing.current = true;
    setPending(true);
    setError(undefined);
    try {
      await checkEditorPlanningSpace(attempt.space);
      const { name, impact, stale } = await save(target, attempt.payload);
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
        setError(cause);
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
    const unchanged = readBack?.version === unverified.versionAtSubmit;
    const matching = readBack?.valuesMatch === true;
    const verificationTitle = '保存结果待核实';
    const verificationMessage = recovery.required ? '请读取当前值与变更历史。'
      : matching ? '当前值已符合本次修改。你的输入已保留。'
        : unchanged ? '所读版本与提交时相同。你的输入已保留。'
          : '当前值与本次修改不同。你的输入已保留，继续编辑时请核对后续改动。';
    return <>
      <DialogTitle>{verificationTitle}</DialogTitle>
      <div className="goal-edit-recovery" aria-busy={recovery.reading || pending}>
        <p role="status">{verificationMessage}</p>
        <Feedback error={recovery.error} />
        <footer>
          <Button type="button" variant="outline" disabled={recovery.reading || pending} onClick={requestLeave}>关闭</Button>
          {recovery.required ? <Button key="read" ref={recoveryAction} type="button" autoFocus disabled={recovery.reading}
            onClick={() => void recovery.read()}>{recovery.reading ? '正在读取…' : '读取最新结果'}</Button>
            : <Button key="continue" ref={recoveryAction} type="button" autoFocus disabled={disconnected || pending}
              onClick={() => {
                if (!readBack) return;
                setDraft(previous => {
                  const next = startFieldDraft(readBack.version, readBack.current);
                  for (const field of unverified.fields) {
                    const input = previous.changes[field];
                    if (input !== undefined && input !== readBack.current[field] && Object.hasOwn(readBack.current, field)) {
                      next.changes[field] = input;
                    }
                  }
                  return next;
                });
                setUnverified(undefined);
                recovery.clear();
              }}>继续编辑</Button>}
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
            const label = labels[field];
            const id = formId + field;
            const shortField = field === 'deadlineDate' || field === 'priority' || field === 'nature' || field === 'recentFocus';
            const value = changes[field] ?? live[field];
            return <div className="goal-edit-field" key={field} data-half={shortField || undefined}>
              <label htmlFor={id}>{label}</label>
              {field === 'priority' ? <NativeSelect id={id} value={value} onChange={event => change(field, event.target.value)}>
                {Object.entries(priorities).map(([value, name]) => <NativeSelectOption key={value} value={value}>{name}</NativeSelectOption>)}
              </NativeSelect> : field === 'nature'
                ? <NativeSelect id={id} value={value} onChange={event => change(field, event.target.value)}>
                  <NativeSelectOption value="">未设置</NativeSelectOption>
                  {Object.entries(goalNatures).map(([value, name]) => <NativeSelectOption key={value} value={value}>{name}</NativeSelectOption>)}
                </NativeSelect> : field === 'recentFocus'
                ? <NativeSelect id={id} value={value} onChange={event => change(field, event.target.value)}>
                  <NativeSelectOption value="false">否</NativeSelectOption>
                  <NativeSelectOption value="true">是</NativeSelectOption>
                </NativeSelect> : field === 'deadlineDate'
                ? <DateField id={id} editField={field} value={value ?? ''} onChange={next => change(field, next)} />
                : field === 'name'
                ? <Input id={id} data-edit-field={field} value={value} type="text" required
                  autoFocus={!saved?.focus} maxLength={200} onChange={event => change(field, event.target.value)} />
                : <Textarea id={id} data-edit-field={field} value={value} rows={target.kind === 'goal' && field !== 'progressNote' ? 1 : 3}
                  maxLength={4000} onChange={event => change(field, event.target.value)} />}
            </div>;
          })}
        </fieldset>
      </div>
      <footer>
        {changed.length > 0 && <small className="muted">
          有未保存的修改
        </small>}
        <Button type="button" variant="outline" disabled={pending} onClick={requestLeave}>取消</Button>
        <Button type="submit" disabled={!editingSpace || disconnected || pending || !changed.length}>{pending ? '正在保存…' : '保存'}</Button>
      </footer>
    </form>
    {leaveConfirmation}
  </>;
}

function goalImpactMessage(impact: GoalImpact, fields: Field[]): string {
  const edited = impactFields.filter(field => fields.includes(field)).map(field => labels[field]).join('、');
  return `已保存。${edited}变更可能影响未达成的里程碑 ${impact.openMilestoneCount} 个、待办任务 ${impact.todoTaskCount} 个。`;
}
