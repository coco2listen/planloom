import { useId, useImperativeHandle, useRef, useState, type FormEvent, type RefObject } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { DesignAlert, DesignToast, useDesignToast } from '../../../components/common/DesignFeedback';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { DateField } from '../../../components/common/DateField';
import { Field as FormField, FieldGroup, FieldLabel, FieldSet } from '../../../components/ui/field';
import { Input } from '../../../components/ui/input';
import { NativeSelect, NativeSelectOption } from '../../../components/ui/native-select';
import { Textarea } from '../../../components/ui/textarea';
import { useServiceUnavailable } from '../../../app/service-health';
import { ProblemError } from '../../../lib/http';
import { saveGoalEdit, type GoalEditTarget } from '../api/goals';
import { goalNatures, priorities, type GoalHeader, type Phase } from '../types/goal';

const labels = {
  name: '名称',
  description: '说明',
  currentLevel: '当前水平',
  expectedOutcome: '期望成果',
  completionCriteria: '完成标准',
  deadlineDate: '截止日期',
  expectedDate: '预计完成日期',
  resourceLimits: '资源限制',
  priority: '优先级',
  nature: '目标性质',
  recentFocus: '近期重点',
  progressNote: '实际进展',
} as const;

type Field = keyof typeof labels;

type EditFeedback = { message: string };
type Props = {
  target: GoalEditTarget;
  data: GoalHeader | Phase | undefined;
  title: string;
  triggerText: string;
  onSaved?: (feedback: EditFeedback) => void;
};
type EditFormProps = Omit<Props, 'triggerText'> & {
  leaveRef: RefObject<GoalEditFormHandle | null>;
  onDismiss: () => void;
};

export type GoalEditFormHandle = { requestLeave: () => void };

function initialValues(data: Props['data']): Partial<Record<Field, string>> {
  const core = { name: data?.name ?? '', description: data?.description ?? '' };
  if (!data || !('goalId' in data)) return { ...core, expectedDate: data?.expectedDate ?? '' };
  return {
    ...core,
    currentLevel: data.currentLevel ?? '',
    expectedOutcome: data.expectedOutcome ?? '',
    completionCriteria: data.completionCriteria ?? '',
    resourceLimits: data.resourceLimits ?? '',
    deadlineDate: data.deadlineDate ?? '',
    priority: data.priority,
    nature: data.nature ?? '',
    recentFocus: String(data.recentFocus ?? false),
    progressNote: data.progressNote ?? '',
  };
}

export function GoalEditDialog({ triggerText, onSaved, ...editor }: Props) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const form = useRef<GoalEditFormHandle>(null);
  const { toast, showToast, dismissToast } = useDesignToast();
  function dismiss() {
    setOpen(false);
  }
  function openEditor() {
    dismissToast();
    setOpen(true);
  }

  return <>
    <Dialog open={open} onOpenChange={next => {
      if (next) openEditor();
      else form.current?.requestLeave();
    }}>
      <DialogTrigger asChild><Button ref={trigger} type="button" variant="outline" className="goal-edit-trigger">{triggerText}</Button></DialogTrigger>
      <DialogContent className="ui-theme ui-dialog goal-edit-dialog" overlayClassName="ui-dialog-scrim"
        data-target={editor.target.kind} aria-describedby={undefined} showCloseButton={false}
        onCloseAutoFocus={event => {
          event.preventDefault();
          trigger.current?.focus({ preventScroll: true });
        }}>
        <GoalEditForm {...editor} leaveRef={form} onDismiss={dismiss} onSaved={feedback => {
          showToast({ kind: 'success', message: feedback.message });
          onSaved?.(feedback);
        }} />
      </DialogContent>
    </Dialog>
    <DesignToast toast={toast} dismiss={dismissToast} />
  </>;
}

export function GoalEditForm({ target, data, title, onSaved, leaveRef, onDismiss }: EditFormProps) {
  const formId = useId();
  const [error, setError] = useState<unknown>();
  const [pending, setPending] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const writing = useRef(false);
  const disconnected = useServiceUnavailable();
  const query = useQueryClient();
  const refresh = () => query.invalidateQueries({ queryKey: ['goals'] });
  const mutation = useMutation({ mutationFn: (payload: Record<string, unknown>) => saveGoalEdit(target, payload) });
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
      const name = await mutation.mutateAsync(payload);
      await refresh();
      void query.invalidateQueries({ queryKey: ['tasks'] });
      onSaved?.({ message: `已保存「${name}」` });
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
        <FieldSet disabled={pending}>
          <FieldGroup className="goal-edit-fields" data-target={target.kind}>
          {fields.map(field => {
            const label = labels[field];
            const id = formId + field;
            const shortField = (field === 'deadlineDate' || field === 'expectedDate') || field === 'priority' || field === 'nature' || field === 'recentFocus';
            const value = values[field] ?? '';
            return <FormField className="goal-edit-field" key={field} data-half={shortField || undefined}>
              <FieldLabel htmlFor={id}>{label}</FieldLabel>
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
                </NativeSelect> : (field === 'deadlineDate' || field === 'expectedDate')
                ? <DateField id={id} editField={field} value={value ?? ''} onChange={next => change(field, next)} />
                : field === 'name'
                ? <Input id={id} data-edit-field={field} value={value} type="text" required
                  autoFocus maxLength={200} onChange={event => change(field, event.target.value)} />
                : <Textarea id={id} data-edit-field={field} value={value} rows={target.kind === 'goal' && field !== 'progressNote' ? 1 : 3}
                  maxLength={4000} onChange={event => change(field, event.target.value)} />}
            </FormField>;
          })}
          </FieldGroup>
        </FieldSet>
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
