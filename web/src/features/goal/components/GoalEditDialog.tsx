import { useId, useImperativeHandle, useRef, useState, type FormEvent, type RefObject } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useMutation } from '@tanstack/react-query';
import { DesignAlert, DesignToast, useDesignToast } from '../../../components/common/DesignFeedback';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { DateField } from '../../../components/common/DateField';
import { Input } from '../../../components/ui/input';
import { NativeSelect, NativeSelectOption } from '../../../components/ui/native-select';
import { Textarea } from '../../../components/ui/textarea';
import { useServiceUnavailable } from '../../../app/service-health';
import { ProblemError } from '../../../lib/http';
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
};
type EditFormProps = Omit<Props, 'triggerText' | 'menu' | 'triggerHidden'> & {
  leaveRef: RefObject<GoalEditFormHandle | null>;
  onDismiss: () => void;
};

export type GoalEditFormHandle = { requestLeave: () => void };

const impactFields: Field[] = ['deadlineDate', 'priority', 'completionCriteria'];

function initialValues(data: Props['data']): Partial<Record<Field, string>> {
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

export function GoalEditDialog({ triggerText, menu, onSaved, triggerHidden, ...editor }: Props) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const form = useRef<GoalEditFormHandle>(null);
  const { toast, showToast, dismissToast } = useDesignToast();
  function dismiss() {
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
        onCloseAutoFocus={event => {
          event.preventDefault();
          (menu?.trigger ?? trigger).current?.focus({ preventScroll: true });
        }}>
        <GoalEditForm {...editor} leaveRef={form} onDismiss={dismiss} onSaved={feedback => {
          showToast({ kind: 'success', message: feedback.message, detail: onSaved ? undefined : feedback.impact });
          onSaved?.(feedback);
        }} />
      </DialogContent>
    </Dialog>
    <DesignToast toast={toast} dismiss={dismissToast} />
  </>;
}

export function GoalEditForm({ target, data, goalId, title, onSaved, leaveRef, onDismiss }: EditFormProps) {
  const formId = useId();
  const [error, setError] = useState<unknown>();
  const [pending, setPending] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const writing = useRef(false);
  const disconnected = useServiceUnavailable();
  const { save, refresh } = useSaveGoalEdit(goalId);
  const mutation = useMutation({ mutationFn: (payload: Record<string, unknown>) => save(target, payload) });
  const [baseline] = useState(() => initialValues(data));
  const form = useForm({ defaultValues: baseline });
  const values = useWatch({ control: form.control });
  const fields = Object.keys(baseline) as Field[];
  const changed = fields.filter(field => values[field] !== baseline[field]);
  const change = (field: Field, value: string) => form.setValue(field, value, { shouldDirty: true });

  function requestLeave() {
    if (writing.current || confirmLeave) return;
    if (changed.length > 0) setConfirmLeave(true);
    else onDismiss();
  }
  useImperativeHandle(leaveRef, () => ({ requestLeave }));

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!changed.length) return;
    const payload = Object.fromEntries(changed.map(field => [
      field, field === 'recentFocus' ? values[field] === 'true' : values[field] || null,
    ]));
    void saveEdit(payload);
  }

  async function saveEdit(payload: Record<string, unknown>) {
    if (disconnected || writing.current) return;
    writing.current = true;
    setPending(true);
    setError(undefined);
    try {
      const { name, impact } = await mutation.mutateAsync(payload);
      const detail = impact ? goalImpactMessage(impact, changed) : undefined;
      onSaved?.({ message: `已保存「${name}」`, impact: detail });
      onDismiss();
    } catch (cause) {
      setError(cause);
      if (cause instanceof ProblemError && cause.status === 409) void refresh();
    } finally {
      writing.current = false;
      setPending(false);
    }
  }

  const leaveConfirmation = confirmLeave && <DesignAlert title="放弃未保存的修改？" action="放弃修改" confirm={onDismiss}
    danger cancel="继续编辑" onCancel={() => setConfirmLeave(false)}
    fallbackFocus={() => document.getElementById(formId + 'name')?.focus({ preventScroll: true })}>
    {title}
  </DesignAlert>;

  return <>
    <DialogTitle>{title}</DialogTitle>
    <form className="goal-edit-form" onSubmit={submit} aria-busy={pending}>
      <Feedback error={error} />
      <div className="goal-edit-scroll">
        <fieldset className="goal-edit-fields" data-target={target.kind} disabled={pending}>
          {fields.map(field => {
            const label = labels[field];
            const id = formId + field;
            const shortField = field === 'deadlineDate' || field === 'priority' || field === 'nature' || field === 'recentFocus';
            const value = values[field] ?? '';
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
                  autoFocus maxLength={200} onChange={event => change(field, event.target.value)} />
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
        <Button type="submit" disabled={disconnected || pending || !changed.length}>{pending ? '正在保存…' : '保存'}</Button>
      </footer>
    </form>
    {leaveConfirmation}
  </>;
}

function goalImpactMessage(impact: GoalImpact, fields: Field[]): string {
  const edited = impactFields.filter(field => fields.includes(field)).map(field => labels[field]).join('、');
  return `已保存。${edited}变更可能影响未达成的里程碑 ${impact.openMilestoneCount} 个、待办任务 ${impact.todoTaskCount} 个。`;
}
