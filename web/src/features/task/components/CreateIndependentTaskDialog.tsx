import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { useServiceUnavailable } from '../../../app/service-health';
import { useRef, useState, type FormEvent, type RefObject } from 'react';
import { DateField } from '../../../components/common/DateField';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { Input } from '../../../components/ui/input';
import { ProblemError } from '../../../lib/http';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import type { Problem } from '../../../types/api';
import { priorities, type Priority } from '../../goal/types/goal';
import type { ActivityTagVO } from '../../schedule/types/schedule';
import { createIndependentTask } from '../api/tasks';
import type { IndependentTaskInput } from '../types/task';

type Created = { taskId: string; name: string };
type Fields = Partial<Record<keyof IndependentTaskInput, string>>;

export function CreateIndependentTaskDialog({ disabled, tags, onCreated, readLatest, trigger }: {
  disabled: boolean;
  tags: ActivityTagVO[];
  readLatest: () => Promise<unknown>;
  trigger: RefObject<HTMLButtonElement | null>;
  onCreated: (task: Created) => void;
}) {
  const [open, setOpen] = useState(false);
  const disconnected = useServiceUnavailable();
  const recovery = useWriteReadBack(readLatest);
  const original = useRef<IndependentTaskInput>(undefined);
  const [pending, setPending] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [dueDate, setDueDate] = useState('');
  const [fields, setFields] = useState<Fields>({});
  const [error, setError] = useState<unknown>();
  const writing = useRef(false);
  const idempotency = useIdempotencyKey();

  function close(next: boolean) {
    if (writing.current) return;
    if (next) {
      setDirty(false);
      setFields({});
      setError(undefined);
      idempotency.clear();
      original.current = undefined;
      recovery.clear();
    }
    setOpen(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disconnected || recovery.required || writing.current || (disabled && !original.current)) return;
    const values = new FormData(event.currentTarget);
    const field = (name: string) => String(values.get(name) ?? '').trim() || undefined;
    const name = original.current?.name ?? field('name');
    if (!name) {
      setFields({ name: '请输入任务名称。' });
      return;
    }
    const minutes = field('estimatedMinutes');
    const payload: IndependentTaskInput = original.current ?? {
      name,
      activityTagId: field('activityTagId'),
      priority: field('priority') as Priority,
      dueDate: field('dueDate'),
      estimatedMinutes: minutes ? Number(minutes) : undefined,
      completionCriteria: field('completionCriteria'),
    };
    setFields({});
    setError(undefined);
    writing.current = true;
    setPending(true);
    try {
      const task = await createIndependentTask(payload, idempotency.headers(payload).headers);
      setOpen(false);
      idempotency.clear();
      onCreated(task);
    } catch (cause) {
      const fieldErrors = cause instanceof ProblemError ? (cause.problem as Problem).fieldErrors : undefined;
      if (fieldErrors?.length) {
        setFields(Object.fromEntries(fieldErrors.map(field => [field.field, field.message])));
      } else {
        original.current = isUncertainWrite(cause) ? payload : undefined;
        recovery.requireFor(cause);
        setError(cause);
      }
    } finally {
      setPending(false);
      writing.current = false;
    }
  }

  return <Dialog open={open} onOpenChange={close}>
    <DialogTrigger ref={trigger} className="comparison-control task-create" disabled={disabled || disconnected}>新建独立任务</DialogTrigger>
    <DialogContent className="task-create-dialog" showCloseButton={false}>
      <DialogTitle>新建独立任务</DialogTitle>
      <DialogDescription className="muted">独立任务不归属任何目标。目标、子任务与依赖在目标页维护。</DialogDescription>
      <form onSubmit={event => void submit(event)} onChange={() => setDirty(true)}>
        <fieldset disabled={pending || !!original.current}>
          <label className="task-form-wide">名称（必填）
            <Input name="name" required maxLength={200} placeholder="输入任务名称" aria-invalid={!!fields.name} />
            {fields.name && <small role="alert">{fields.name}</small>}
          </label>
          <label>类型<select name="activityTagId" defaultValue="">
            <option value="">不选类型</option>
            {tags.filter(tag => tag.disabledAt === null).map(tag => <option key={tag.activityTagId} value={tag.activityTagId}>{tag.name}</option>)}
          </select></label>
          <label>优先级<select name="priority" defaultValue="MEDIUM">
            {Object.entries(priorities).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <label>期限<DateField name="dueDate" value={dueDate} onChange={setDueDate} /></label>
          <label>预计耗时（分钟）<Input name="estimatedMinutes" type="number" min={1} max={2147483647} step={1} />
            {fields.estimatedMinutes && <small role="alert">{fields.estimatedMinutes}</small>}
          </label>
          <label className="task-form-wide">完成标准<textarea name="completionCriteria" rows={3} maxLength={4000} /></label>
        </fieldset>
        {error != null && <Feedback error={error} retry={recovery.required ? () => void recovery.read() : undefined} />}
        <Feedback error={recovery.error} />
        {Object.entries(fields).filter(([field]) => field !== 'name' && field !== 'estimatedMinutes')
          .map(([field, message]) => <p key={field} role="alert">{message}</p>)}
        <footer>
          {dirty && <small className="muted">{pending ? '正在保存…' : '有未保存的修改'}</small>}
          <Button type="button" variant="outline" onClick={() => close(false)} disabled={pending}>取消</Button>
          <Button type="submit" disabled={disconnected || recovery.required || pending}>{pending ? '新建中…' : original.current ? '按原请求重试' : '新建'}</Button>
        </footer>
      </form>
    </DialogContent>
  </Dialog>;
}
