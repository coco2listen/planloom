import { useServiceUnavailable } from '../../../app/service-health';
import { useRef, useState, type FormEvent, type RefObject } from 'react';
import { DateField } from '../../../components/common/DateField';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { Field, FieldError, FieldGroup, FieldLabel } from '../../../components/ui/field';
import { Input } from '../../../components/ui/input';
import { Textarea } from '../../../components/ui/textarea';
import { ProblemError } from '../../../lib/http';
import type { Problem } from '../../../types/api';
import { priorities, type Priority } from '../../goal/types/goal';
import type { ActivityTagVO } from '../../schedule/types/schedule';
import { createRootTask } from '../api/tasks';
import { TaskPhaseField } from './TaskPhaseField';
import type { RootTaskInput } from '../types/task';

type Created = { taskId: string; name: string };
type Fields = Partial<Record<keyof RootTaskInput, string>>;
const emptyDraft = {
  name: '', phaseId: '', priority: 'MEDIUM', activityTagId: '', dueDate: '',
  estimatedMinutes: '', executionScope: '', completionCriteria: '',
};
const selCls = 'px-2 py-1.5 border border-[var(--color-input)] rounded-[var(--radius-md)] bg-[var(--color-card)]';

export function CreateRootTaskDialog({ disabled, tags, onCreated, trigger }: {
  disabled: boolean; tags: ActivityTagVO[]; trigger: RefObject<HTMLButtonElement | null>; onCreated: (task: Created) => void;
}) {
  const [open, setOpen] = useState(false), [pending, setPending] = useState(false), [dirty, setDirty] = useState(false);
  const [draft, setDraft] = useState(emptyDraft), [fields, setFields] = useState<Fields>({}), [error, setError] = useState<unknown>();
  const disconnected = useServiceUnavailable(), writing = useRef(false);

  const update = <K extends keyof typeof emptyDraft>(field: K, value: typeof emptyDraft[K]) => { setDraft(p => ({ ...p, [field]: value })); setDirty(true); };
  const close = (next: boolean) => { if (writing.current) return; if (next) { setDraft(emptyDraft); setDirty(false); setFields({}); } setOpen(next); };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disconnected || writing.current || disabled) return;
    const values = new FormData(event.currentTarget);
    const field = (n: string) => String(values.get(n) ?? '').trim() || undefined;
    const name = field('name');
    if (!name) return setFields({ name: '请输入任务名称。' });
    const minutes = field('estimatedMinutes');
    const payload: RootTaskInput = {
      name, phaseId: draft.phaseId || undefined, activityTagId: field('activityTagId'),
      priority: field('priority') as Priority, dueDate: field('dueDate'),
      estimatedMinutes: minutes ? Number(minutes) : undefined,
      completionCriteria: field('completionCriteria'), executionScope: field('executionScope'),
    };
    setFields({}); setError(undefined); writing.current = true; setPending(true);
    try {
      const task = await createRootTask(payload);
      setOpen(false);
      onCreated(task);
    } catch (cause) {
      const fe = cause instanceof ProblemError ? (cause.problem as Problem).fieldErrors : undefined;
      if (fe?.length) setFields(Object.fromEntries(fe.map(f => [f.field, f.message])));
      else setError(cause);
    } finally { setPending(false); writing.current = false; }
  }

  return <Dialog open={open} onOpenChange={close}>
    <DialogTrigger ref={trigger} className="comparison-control task-create" disabled={disabled || disconnected}>新建任务</DialogTrigger>
    <DialogContent className="w-[min(560px,calc(100%-32px))] max-h-[calc(100dvh-32px)] overflow-y-auto p-5 text-[var(--text-sm)]" showCloseButton={false}>
      <DialogTitle className="mb-2 text-[var(--text-xl)] leading-[var(--leading-xl)]">新建任务</DialogTitle>
      <DialogDescription className="muted">用名称说明要做的工作。需要时补充范围或预期结果。</DialogDescription>
      <form onSubmit={e => void submit(e)}>
        <fieldset disabled={pending}>
          <FieldGroup className="grid grid-cols-2 gap-3 my-4 mb-2">
            <label className="col-span-full grid gap-1 min-w-0">名称（必填）
              <Input name="name" value={draft.name} onChange={e => update('name', e.target.value)} required maxLength={200} placeholder="输入任务名称" aria-invalid={!!fields.name} />
              {fields.name && <small className="text-[var(--color-warning)]" role="alert">{fields.name}</small>}
            </label>
            <TaskPhaseField value={draft.phaseId} onChange={v => update('phaseId', v)} />
            <label className="grid gap-1 min-w-0">类型<select className={selCls} name="activityTagId" value={draft.activityTagId} onChange={e => update('activityTagId', e.target.value)}>
              <option value="">不选类型</option>
              {tags.filter(t => t.disabledAt === null).map(t => <option key={t.activityTagId} value={t.activityTagId}>{t.name}</option>)}
            </select></label>
            <label className="grid gap-1 min-w-0">优先级<select className={selCls} name="priority" value={draft.priority} onChange={e => update('priority', e.target.value)}>
              {Object.entries(priorities).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select></label>
            <label className="grid gap-1 min-w-0">期限<DateField name="dueDate" value={draft.dueDate} onChange={v => update('dueDate', v)} /></label>
            <label className="grid gap-1 min-w-0">预计耗时（分钟）<Input name="estimatedMinutes" value={draft.estimatedMinutes}
              onChange={e => update('estimatedMinutes', e.target.value)} type="number" min={1} max={2147483647} step={1} />
              {fields.estimatedMinutes && <small className="text-[var(--color-warning)]" role="alert">{fields.estimatedMinutes}</small>}
            </label>
            <Field className="col-span-full" data-invalid={!!fields.executionScope}>
              <FieldLabel htmlFor="task-create-scope">工作范围与开工条件</FieldLabel>
              <Textarea id="task-create-scope" name="executionScope" className="[--color-input:var(--color-border-control)]" value={draft.executionScope}
                onChange={e => update('executionScope', e.target.value)} maxLength={4000} aria-invalid={!!fields.executionScope}
                aria-describedby={fields.executionScope ? 'task-create-scope-error' : undefined} />
              {fields.executionScope && <FieldError id="task-create-scope-error">{fields.executionScope}</FieldError>}
            </Field>
            <Field className="col-span-full" data-invalid={!!fields.completionCriteria}>
              <FieldLabel htmlFor="task-create-criteria">预期结果</FieldLabel>
              <Textarea id="task-create-criteria" name="completionCriteria" className="[--color-input:var(--color-border-control)]" value={draft.completionCriteria}
                onChange={e => update('completionCriteria', e.target.value)} maxLength={4000} aria-invalid={!!fields.completionCriteria}
                aria-describedby={fields.completionCriteria ? 'task-create-criteria-error' : undefined} />
              {fields.completionCriteria && <FieldError id="task-create-criteria-error">{fields.completionCriteria}</FieldError>}
            </Field>
          </FieldGroup>
        </fieldset>
        {Object.entries(fields).filter(([f]) => !['name', 'estimatedMinutes', 'executionScope', 'completionCriteria'].includes(f))
          .map(([f, m]) => <p key={f} role="alert">{m}</p>)}
        <Feedback error={error} />
        <footer className="flex flex-wrap justify-end items-center gap-2 mt-4">
          {dirty && <small className="muted mr-auto">{pending ? '正在保存…' : '有未保存的修改'}</small>}
          <Button type="button" variant="outline" onClick={() => close(false)} disabled={pending}>取消</Button>
          <Button type="submit" disabled={disconnected || pending}>{pending ? '新建中…' : '新建'}</Button>
        </footer>
      </form>
    </DialogContent>
  </Dialog>;
}
