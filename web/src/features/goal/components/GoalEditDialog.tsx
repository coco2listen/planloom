import { X } from 'lucide-react';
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
  name: '名称', description: '说明', currentLevel: '当前水平', expectedOutcome: '期望成果', completionCriteria: '完成标准',
  deadlineDate: '截止日期', expectedDate: '预计完成日期', resourceLimits: '资源限制', priority: '优先级',
  nature: '目标性质', recentFocus: '近期重点', progressNote: '实际进展',
} as const;
type Field = keyof typeof labels;
const goalCoreFields: Field[] = ['name', 'priority', 'nature', 'recentFocus', 'deadlineDate'];
const goalDetailFields: Field[] = ['description', 'expectedOutcome', 'completionCriteria', 'currentLevel', 'resourceLimits', 'progressNote'];
const shortFields = new Set<Field>(['priority', 'nature', 'recentFocus', 'deadlineDate', 'expectedDate']);

type Props = {
  target: GoalEditTarget; data: GoalHeader | Phase | undefined; title: string;
  triggerText: string; triggerClassName?: string; triggerAriaLabel?: string; onSaved?: (f: { message: string }) => void;
};
export type GoalEditFormHandle = { requestLeave: () => void };

function initialValues(data: Props['data']): Partial<Record<Field, string>> {
  const core = { name: data?.name ?? '', description: data?.description ?? '' };
  if (!data || !('goalId' in data)) return { ...core, expectedDate: data?.expectedDate ?? '' };
  return {
    ...core, currentLevel: data.currentLevel ?? '', expectedOutcome: data.expectedOutcome ?? '',
    completionCriteria: data.completionCriteria ?? '', resourceLimits: data.resourceLimits ?? '',
    deadlineDate: data.deadlineDate ?? '', priority: data.priority, nature: data.nature ?? '',
    recentFocus: String(data.recentFocus ?? false), progressNote: data.progressNote ?? '',
  };
}

export function GoalEditDialog({ triggerText, triggerClassName, triggerAriaLabel, onSaved, ...editor }: Props) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null), form = useRef<GoalEditFormHandle>(null);
  const { toast, showToast, dismissToast } = useDesignToast();
  return <>
    <Dialog open={open} onOpenChange={next => { if (next) { dismissToast(); setOpen(true); } else form.current?.requestLeave(); }}>
      <DialogTrigger asChild>
        <Button ref={trigger} type="button" variant="outline" className={triggerClassName ?? 'goal-edit-trigger'} aria-label={triggerAriaLabel}>{triggerText}</Button>
      </DialogTrigger>
      <DialogContent className="ui-theme ui-dialog goal-edit-dialog" overlayClassName="ui-dialog-scrim" data-target={editor.target.kind}
        aria-describedby={undefined} showCloseButton={false} onCloseAutoFocus={e => { e.preventDefault(); trigger.current?.focus({ preventScroll: true }); }}>
        <GoalEditForm {...editor} leaveRef={form} onDismiss={() => setOpen(false)}
          onSaved={f => { showToast({ kind: 'success', message: f.message }); onSaved?.(f); }} />
      </DialogContent>
    </Dialog>
    <DesignToast toast={toast} dismiss={dismissToast} />
  </>;
}

export function GoalEditForm({ target, data, title, onSaved, leaveRef, onDismiss }: Omit<Props, 'triggerText' | 'triggerClassName' | 'triggerAriaLabel'> & {
  leaveRef: RefObject<GoalEditFormHandle | null>; onDismiss: () => void;
}) {
  const formId = useId(), disconnected = useServiceUnavailable(), query = useQueryClient();
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [baseline] = useState(() => initialValues(data));
  const form = useForm({ defaultValues: baseline });
  const values = useWatch({ control: form.control });
  const fields = Object.keys(baseline) as Field[];
  const changed = fields.filter(f => values[f] !== baseline[f]);
  const change = (f: Field, v: string) => form.setValue(f, v, { shouldDirty: true });

  const mutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => saveGoalEdit(target, payload),
    onSuccess: async name => {
      await query.invalidateQueries({ queryKey: ['goals'] });
      void query.invalidateQueries({ queryKey: ['tasks'] });
      onSaved?.({ message: `已保存「${name}」` });
      onDismiss();
    },
    onError: cause => { if (cause instanceof ProblemError && cause.status === 409) void query.invalidateQueries({ queryKey: ['goals'] }); },
  });

  const requestLeave = () => {
    if (mutation.isPending || confirmLeave) return;
    if (changed.length > 0) setConfirmLeave(true); else onDismiss();
  };
  useImperativeHandle(leaveRef, () => ({ requestLeave }));

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!changed.length || disconnected || mutation.isPending) return;
    mutation.mutate(Object.fromEntries(changed.map(f => [f, f === 'recentFocus' ? values[f] === 'true' : values[f] || null])));
  }

  function renderField(field: Field) {
    const label = labels[field], id = formId + field, value = values[field] ?? '';
    const selectOpts: [string, string][] | null = field === 'priority' ? Object.entries(priorities)
      : field === 'nature' ? [['', '未设置'], ...Object.entries(goalNatures)]
      : field === 'recentFocus' ? [['false', '否'], ['true', '是']] : null;
    return (
      <FormField className="goal-edit-field" key={field} data-half={shortFields.has(field) || undefined} data-field={field}>
        <FieldLabel htmlFor={id}>{label}{field === 'name' && <span className="goal-field-required" aria-hidden="true"> *</span>}</FieldLabel>
        {selectOpts ? (
          <NativeSelect id={id} value={value} onChange={e => change(field, e.target.value)}>
            {selectOpts.map(([v, n]) => <NativeSelectOption key={v} value={v}>{n}</NativeSelectOption>)}
          </NativeSelect>
        ) : field === 'deadlineDate' || field === 'expectedDate' ? (
          <DateField inline id={id} editField={field} ariaLabel={label} value={value} onChange={next => change(field, next)} />
        ) : field === 'name' ? (
          <Input id={id} data-edit-field={field} value={value} type="text" required aria-required="true" autoFocus maxLength={200} onChange={e => change(field, e.target.value)} />
        ) : (
          <Textarea id={id} data-edit-field={field} value={value} rows={target.kind === 'goal' && field !== 'progressNote' ? 2 : 3} maxLength={4000} onChange={e => change(field, e.target.value)} />
        )}
      </FormField>
    );
  }

  return <>
    <header className="ui-dialog-header goal-edit-modal-head">
      <DialogTitle>{title}</DialogTitle>
      <Button type="button" variant="ghost" size="icon-sm" aria-label="关闭" disabled={mutation.isPending} onClick={requestLeave}><X size={16} aria-hidden="true" /></Button>
    </header>
    <form className="goal-edit-form" onSubmit={submit} aria-busy={mutation.isPending}>
      <Feedback error={mutation.error} />
      <div className="goal-edit-scroll">
        <FieldSet disabled={mutation.isPending}>
          {target.kind === 'goal' ? (
            <div className="goal-edit-sections">
              <section className="goal-edit-section" aria-label="核心属性">
                <h3 className="goal-edit-section-title">核心属性</h3>
                <FieldGroup className="goal-edit-fields" data-target="goal">{goalCoreFields.filter(f => fields.includes(f)).map(renderField)}</FieldGroup>
              </section>
              <section className="goal-edit-section" aria-label="目标说明与进展">
                <h3 className="goal-edit-section-title">目标说明与进展</h3>
                <FieldGroup className="goal-edit-fields goal-edit-fields-single">{goalDetailFields.filter(f => fields.includes(f)).map(renderField)}</FieldGroup>
              </section>
            </div>
          ) : (
            <FieldGroup className="goal-edit-fields" data-target={target.kind}>{fields.map(renderField)}</FieldGroup>
          )}
        </FieldSet>
      </div>
      <footer className="goal-edit-footer">
        <div className="goal-edit-dirty-slot">{changed.length > 0 && <small className="goal-edit-dirty-note">有未保存的修改</small>}</div>
        <div className="goal-edit-footer-actions">
          <Button type="button" variant="outline" disabled={mutation.isPending} onClick={requestLeave}>取消</Button>
          <Button type="submit" disabled={disconnected || mutation.isPending || !changed.length}>{mutation.isPending ? '正在保存…' : '保存'}</Button>
        </div>
      </footer>
    </form>
    {confirmLeave && <DesignAlert title="放弃未保存的修改？" action="放弃修改" confirm={onDismiss} danger cancel="继续编辑" onCancel={() => setConfirmLeave(false)}
      fallbackFocus={() => document.getElementById(`${formId}name`)?.focus({ preventScroll: true })}>关闭「{title}」后，当前尚未保存的修改将会丢失。</DesignAlert>}
  </>;
}
