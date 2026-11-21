import { Pencil } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { ProblemError } from '../../../lib/http';
import { priorities, type Priority } from '../../goal/types/goal';
import { useListActivityTags } from '../../schedule/api/schedule';
import { taskDetailsSchema, updateTaskDetails, type TaskDetailsInput } from '../api/tasks';
import type { TaskField, TaskView } from '../types/task';

const detailsFields = [
  ['completionCriteria', 'COMPLETION_CRITERIA', '完成标准'],
  ['executionScope', 'EXECUTION_SCOPE', '范围'],
  ['materials', 'MATERIALS', '资料与出处'],
  ['steps', 'STEPS', '步骤'],
] as const;

const attributeFields = [
  ['name', 'NAME', '名称'],
  ['activityTagId', 'ACTIVITY_TAG', '类型'],
  ['description', 'DESCRIPTION', '说明'],
  ['priority', 'PRIORITY', '优先级'],
  ['dueDate', 'DUE_DATE', '期限'],
  ['estimatedMinutes', 'ESTIMATED_MINUTES', '预计耗时（分钟）'],
  ['needsReview', 'NEEDS_REVIEW', '需要复习'],
] as const;

function fieldValue(task: TaskView, name: Exclude<keyof TaskDetailsInput, 'baseVersion'>) {
  if (name === 'activityTagId') return task.activityTag?.activityTagId ?? '';
  return String(task[name] ?? '');
}

export function TaskEditDialog({ task, section, refresh }: {
  task: TaskView;
  section: 'execution' | 'attributes';
  refresh: () => Promise<unknown>;
}) {
  const fields = section === 'execution' ? detailsFields : attributeFields;
  const title = section === 'execution' ? '编辑执行详情' : '编辑任务属性';
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<{ base: TaskView; changes: Record<string, string> }>();
  const [error, setError] = useState<unknown>();
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const idempotency = useIdempotencyKey();
  const tags = useListActivityTags({ category: 'TASK' });
  const tagItems = tags.data?.data.data.items ?? [];
  const locked = (field: TaskField) => task.lockedFields.includes(field);
  const dirty = Object.keys(draft?.changes ?? {}).length > 0;

  if (!task.allowedActions.includes('UPDATE_DETAILS') || fields.every(([, field]) => locked(field))) return null;

  function onOpenChange(next: boolean) {
    if (inFlight.current) return;
    if (next && !dirty) {
      setDraft({ base: task, changes: {} });
      setError(undefined);
    }
    setOpen(next);
  }

  function change(name: Exclude<keyof TaskDetailsInput, 'baseVersion'>, value: string) {
    setDraft(current => {
      if (!current) return current;
      const changes = { ...current.changes };
      if (fieldValue(current.base, name) === value) delete changes[name];
      else changes[name] = value;
      return { ...current, changes };
    });
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft || !dirty || inFlight.current) return;
    const input: Record<string, unknown> = { baseVersion: draft.base.version };
    for (const [name, field] of fields) {
      const value = draft.changes[name];
      if (value === undefined || locked(field)) continue;
      if (name === 'estimatedMinutes') input[name] = value === '' ? null : Number(value);
      else if (name === 'needsReview') input[name] = value === 'true';
      else input[name] = value === '' && name !== 'name' ? null : value;
    }
    if (Object.keys(input).length < 2) return;
    const checked = taskDetailsSchema.safeParse(input);
    if (!checked.success) {
      setError(new Error('请检查编辑字段。'));
      return;
    }
    inFlight.current = true;
    setSaving(true);
    setError(undefined);
    try {
      await updateTaskDetails(task.taskId, checked.data, idempotency.headers(checked.data).headers);
      idempotency.clear();
      setDraft(undefined);
      setOpen(false);
      await refresh();
    } catch (failure) {
      setError(failure);
      if (failure instanceof ProblemError && failure.problem.code === 'VERSION_CONFLICT') await refresh();
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogTrigger asChild>
      <button type="button" className="button task-detail-edit" title={title} ref={trigger}>
        <Pencil size={13} aria-hidden="true" />{title}{dirty && <span className="sr-only">（有未保存的修改）</span>}
      </button>
    </DialogTrigger>
    <DialogContent className="task-create-dialog task-edit-dialog" aria-describedby={undefined} showCloseButton={false}
      onInteractOutside={event => event.preventDefault()}
      onCloseAutoFocus={event => { event.preventDefault(); trigger.current?.focus({ preventScroll: true }); }}>
      <DialogTitle>{title}</DialogTitle>
      {draft && <form onSubmit={event => void save(event)}>
        <fieldset disabled={saving}>
          {fields.map(([name, field, label]) => {
            const value = draft.changes[name] ?? fieldValue(draft.base, name);
            const unavailable = locked(field);
            return <label className={section === 'execution' || name === 'description' ? 'task-form-wide' : undefined} key={name}>
              {label}
              {name === 'activityTagId' ? <select value={value} disabled={unavailable} onChange={event => change(name, event.target.value)}>
                <option value="" disabled>未设置</option>
                {task.activityTag && !tagItems.some(tag => tag.activityTagId === task.activityTag?.activityTagId)
                  && <option value={task.activityTag.activityTagId}>{task.activityTag.name}</option>}
                {tagItems.map(tag => <option key={tag.activityTagId} value={tag.activityTagId}>{tag.name}</option>)}
              </select> : name === 'priority' ? <select value={value as Priority} disabled={unavailable} onChange={event => change(name, event.target.value)}>
                {Object.entries(priorities).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
              </select> : name === 'needsReview' ? <select value={value} disabled={unavailable} onChange={event => change(name, event.target.value)}>
                <option value="false">否</option><option value="true">是</option>
              </select> : section === 'execution' || name === 'description' ? <textarea rows={3} maxLength={4000} value={value} disabled={unavailable}
                onChange={event => change(name, event.target.value)} />
                : <input className="form-input" type={name === 'dueDate' ? 'date' : name === 'estimatedMinutes' ? 'number' : 'text'}
                  min={name === 'estimatedMinutes' ? 1 : undefined} maxLength={name === 'name' ? 200 : undefined}
                  required={name === 'name'} value={value} disabled={unavailable} onChange={event => change(name, event.target.value)} />}
            </label>;
          })}
        </fieldset>
        {error != null && <Feedback error={error} />}
        <footer>
          {dirty && <small className="muted">有未保存的修改</small>}
          <button type="button" className="button" disabled={saving} onClick={() => onOpenChange(false)}>关闭</button>
          <button type="submit" className="button primary" disabled={!dirty || saving}>{saving ? '保存中…' : '保存'}</button>
        </footer>
      </form>}
    </DialogContent>
  </Dialog>;
}
