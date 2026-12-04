import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { useServiceUnavailable } from '../../../app/service-health';
import { useRef, useState, type FormEvent, type RefObject } from 'react';
import { DateField } from '../../../components/common/DateField';
import { DesignAlert } from '../../../components/common/DesignFeedback';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { Field, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from '../../../components/ui/field';
import { Input } from '../../../components/ui/input';
import { Textarea } from '../../../components/ui/textarea';
import { checkEditorPlanningSpace, useEditorPlanningSpace } from '../../../lib/editorDraft';
import { ProblemError, request } from '../../../lib/http';
import type { Problem } from '../../../types/api';
import { priorities, type Priority } from '../../goal/types/goal';
import type { ActivityTagVO } from '../../schedule/types/schedule';
import { createRootTask, readTaskDetail } from '../api/tasks';
import type { RootTaskInput, TaskList } from '../types/task';

type Created = { taskId: string; name: string };
type Fields = Partial<Record<keyof RootTaskInput, string>>;
const emptyDraft = {
  name: '', goalIds: [] as string[], priority: 'MEDIUM', activityTagId: '', dueDate: '',
  estimatedMinutes: '', executionScope: '', completionCriteria: '',
};

export function CreateRootTaskDialog({ disabled, tags, goals, goalsPending, goalsError, retryGoals, onCreated, readLatest, trigger }: {
  disabled: boolean;
  tags: ActivityTagVO[];
  goals: { goalId: string; name: string }[];
  goalsPending: boolean;
  goalsError: Error | null;
  retryGoals: () => void;
  readLatest: () => Promise<unknown>;
  trigger: RefObject<HTMLButtonElement | null>;
  onCreated: (task: Created) => void;
}) {
  const [open, setOpen] = useState(false);
  const disconnected = useServiceUnavailable();
  const space = useEditorPlanningSpace();
  const original = useRef<{ name: string; space: string }>(undefined);
  const [observed, setObserved] = useState<{
    taskId: string; name: string; version: number; scope: string | null; paths: string[];
  }[]>();
  const [decision, setDecision] = useState<'DISCARD' | 'CREATE'>();
  const approvedSpace = useRef<string>(undefined);
  const recovery = useWriteReadBack(async () => {
    if (!original.current) return;
    const { name, space } = original.current;
    await checkEditorPlanningSpace(space);
    const search = new URLSearchParams({ q: name, status: 'ALL', includeArchived: 'true', includeScope: 'true' });
    const { data: { data } } = await request<TaskList>('/api/tasks?' + search);
    const matches = data.items.filter(task => task.name === name);
    const candidates = await Promise.all(matches.slice(0, 5).map(async task => {
      const detail = await readTaskDetail(task.taskId);
      return {
        taskId: task.taskId, name: detail.task.name, version: detail.task.version, scope: detail.task.executionScope,
        paths: detail.attributions.map(row => [row.goal, row.phase, row.milestone]
          .flatMap(part => part ? [part.name ?? part.id] : []).join(' / ')),
      };
    }));
    await readLatest();
    await checkEditorPlanningSpace(space);
    setObserved(candidates);
  }, { autoRead: true });
  const [pending, setPending] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [draft, setDraft] = useState(emptyDraft);
  const [fields, setFields] = useState<Fields>({});
  const [error, setError] = useState<unknown>();
  const writing = useRef(false);

  function clearRecovery() {
    setError(undefined);
    setObserved(undefined);
    original.current = undefined;
    recovery.clear();
  }

  function reset() {
    setDraft(emptyDraft);
    setDirty(false);
    setFields({});
    approvedSpace.current = undefined;
    clearRecovery();
  }

  function confirmDecision() {
    if (decision === 'CREATE') {
      approvedSpace.current = original.current?.space;
      clearRecovery();
    } else {
      reset();
      setOpen(false);
    }
    setDecision(undefined);
  }

  function update<K extends keyof typeof emptyDraft>(field: K, value: typeof emptyDraft[K]) {
    setDraft(previous => ({ ...previous, [field]: value }));
    setDirty(true);
  }

  function close(next: boolean) {
    if (writing.current || decision) return;
    if (next && !original.current) reset();
    setOpen(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disconnected || !space || recovery.required || writing.current || disabled || original.current) return;
    const values = new FormData(event.currentTarget);
    const field = (name: string) => String(values.get(name) ?? '').trim() || undefined;
    const name = field('name');
    if (!name) {
      setFields({ name: '请输入任务名称。' });
      return;
    }
    const attributions = values.getAll('goalId').map(goalId => ({ goalId: String(goalId) }));
    if (!attributions.length) {
      setFields({ attributions: '请选择至少一个目标。' });
      return;
    }
    const minutes = field('estimatedMinutes');
    const payload: RootTaskInput = {
      name,
      attributions,
      activityTagId: field('activityTagId'),
      priority: field('priority') as Priority,
      dueDate: field('dueDate'),
      estimatedMinutes: minutes ? Number(minutes) : undefined,
      completionCriteria: field('completionCriteria'),
      executionScope: field('executionScope'),
    };
    setFields({});
    setError(undefined);
    writing.current = true;
    setPending(true);
    const writeSpace = approvedSpace.current ?? space;
    try {
      await checkEditorPlanningSpace(writeSpace);
      const task = await createRootTask(payload);
      setOpen(false);
      onCreated(task);
    } catch (cause) {
      const fieldErrors = cause instanceof ProblemError ? (cause.problem as Problem).fieldErrors : undefined;
      if (fieldErrors?.length) {
        setFields(Object.fromEntries(fieldErrors.map(field => [field.field, field.message])));
      } else {
        original.current = isUncertainWrite(cause) ? { name, space: writeSpace } : undefined;
        recovery.requireFor(cause);
        setError(cause);
      }
    } finally {
      setPending(false);
      writing.current = false;
    }
  }

  return <>
    <Dialog open={open} onOpenChange={close}>
      <DialogTrigger ref={trigger} className="comparison-control task-create" disabled={disabled || disconnected}>新建任务</DialogTrigger>
      <DialogContent className="task-create-dialog" showCloseButton={false}>
        <DialogTitle>新建任务</DialogTitle>
        <DialogDescription className="muted">用名称说明要做的工作。需要时补充范围或预期结果。</DialogDescription>
        <form onSubmit={event => void submit(event)}>
          <fieldset disabled={pending || !!original.current}>
            <FieldGroup className="task-form-fields">
              <label className="task-form-wide">名称（必填）
                <Input name="name" value={draft.name} onChange={event => update('name', event.target.value)} required maxLength={200} placeholder="输入任务名称" aria-invalid={!!fields.name} />
                {fields.name && <small role="alert">{fields.name}</small>}
              </label>
              <FieldSet className="task-form-wide" aria-invalid={!!fields.attributions}
                aria-describedby={fields.attributions ? 'task-create-goal-error' : undefined}>
                <FieldLegend variant="label">目标（必选）</FieldLegend>
                {goals.length > 0 && <FieldGroup data-slot="checkbox-group" className="task-create-goals">
                  {goals.map(goal => <Field key={goal.goalId} orientation="horizontal" data-invalid={!!fields.attributions}>
                    <input type="checkbox" name="goalId" value={goal.goalId} id={`task-create-goal-${goal.goalId}`}
                      aria-invalid={!!fields.attributions} checked={draft.goalIds.includes(goal.goalId)}
                      onChange={event => update('goalIds', event.target.checked
                        ? [...draft.goalIds, goal.goalId] : draft.goalIds.filter(id => id !== goal.goalId))} />
                    <FieldLabel htmlFor={`task-create-goal-${goal.goalId}`}>{goal.name}</FieldLabel>
                  </Field>)}
                </FieldGroup>}
                {goalsError && <Feedback error={goalsError} retry={retryGoals} />}
                {goals.length === 0 && !goalsError && <p className="muted">{goalsPending ? '正在读取目标…' : '请先创建可归属的目标。'}</p>}
                {fields.attributions && <FieldError id="task-create-goal-error">{fields.attributions}</FieldError>}
              </FieldSet>
              <label>类型<select name="activityTagId" value={draft.activityTagId} onChange={event => update('activityTagId', event.target.value)}>
                <option value="">不选类型</option>
                {tags.filter(tag => tag.disabledAt === null).map(tag => <option key={tag.activityTagId} value={tag.activityTagId}>{tag.name}</option>)}
              </select></label>
              <label>优先级<select name="priority" value={draft.priority} onChange={event => update('priority', event.target.value)}>
                {Object.entries(priorities).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select></label>
              <label>期限<DateField name="dueDate" value={draft.dueDate} onChange={value => update('dueDate', value)} /></label>
              <label>预计耗时（分钟）<Input name="estimatedMinutes" value={draft.estimatedMinutes}
                onChange={event => update('estimatedMinutes', event.target.value)} type="number" min={1} max={2147483647} step={1} />
                {fields.estimatedMinutes && <small role="alert">{fields.estimatedMinutes}</small>}
              </label>
              <Field className="task-form-wide" data-invalid={!!fields.executionScope}>
                <FieldLabel htmlFor="task-create-scope">工作范围与开工条件</FieldLabel>
                <Textarea id="task-create-scope" name="executionScope" value={draft.executionScope}
                  onChange={event => update('executionScope', event.target.value)} maxLength={4000}
                  aria-invalid={!!fields.executionScope} aria-describedby={fields.executionScope ? 'task-create-scope-error' : undefined} />
                {fields.executionScope && <FieldError id="task-create-scope-error">{fields.executionScope}</FieldError>}
              </Field>
              <Field className="task-form-wide" data-invalid={!!fields.completionCriteria}>
                <FieldLabel htmlFor="task-create-criteria">预期结果</FieldLabel>
                <Textarea id="task-create-criteria" name="completionCriteria" value={draft.completionCriteria}
                  onChange={event => update('completionCriteria', event.target.value)} maxLength={4000}
                  aria-invalid={!!fields.completionCriteria} aria-describedby={fields.completionCriteria ? 'task-create-criteria-error' : undefined} />
                {fields.completionCriteria && <FieldError id="task-create-criteria-error">{fields.completionCriteria}</FieldError>}
              </Field>
            </FieldGroup>
          </fieldset>
          {error != null && !observed && <Feedback error={error} retry={recovery.required ? () => void recovery.read() : undefined} />}
          <Feedback error={recovery.error} />
          {observed && <div role="status" className="wrap-anywhere">
            <p>{observed.length ? '找到同名任务，请核对其范围和归属。' : '当前未找到同名任务。'} 原请求仍待核实，再新建可能产生重复任务。</p>
            {observed.length > 0 && <ul>{observed.map(row => <li key={row.taskId}>
              <a href={'/tasks/' + row.taskId} target="_blank" rel="noopener">{row.name}（在新标签页打开）</a>
              <div>版本 {row.version} · 当前归属：{row.paths.join('、') || '无'}</div>
              {row.scope && <div>工作范围：{row.scope}</div>}
            </li>)}</ul>}
          </div>}
          {Object.entries(fields).filter(([field]) =>
            !['name', 'estimatedMinutes', 'attributions', 'executionScope', 'completionCriteria'].includes(field))
            .map(([field, message]) => <p key={field} role="alert">{message}</p>)}
          <footer className="flex-wrap">
            {dirty && !original.current && <small className="muted">{pending ? '正在保存…' : '有未保存的修改'}</small>}
            <Button type="button" variant="outline" onClick={() => close(false)} disabled={pending}>{original.current ? '关闭并保留' : '取消'}</Button>
            {original.current && <Button type="button" variant="outline" disabled={recovery.reading}
              onClick={() => setDecision('DISCARD')}>放弃草稿</Button>}
            {original.current && observed && <Button type="button" variant="outline" disabled={disconnected}
              onClick={() => setDecision('CREATE')}>用草稿另建</Button>}
            <Button type="submit" disabled={disconnected || recovery.required || pending || !!original.current || goals.length === 0}>{pending ? '新建中…' : '新建'}</Button>
          </footer>
        </form>
      </DialogContent>
    </Dialog>
    {decision && <DesignAlert
      title={decision === 'DISCARD' ? '放弃待核实的草稿？' : '用草稿另建任务？'}
      action={decision === 'DISCARD' ? '放弃草稿' : '确认另建'} cancel="保留草稿" danger={decision === 'DISCARD'}
      onCancel={() => setDecision(undefined)} confirm={confirmDecision}
      fallbackFocus={() => trigger.current?.focus({ preventScroll: true })}>
      {decision === 'DISCARD' ? '原请求可能已经创建任务。放弃草稿会清除输入和本次核对记录。'
        : '原请求可能已经创建任务，另建可能产生重复任务。确认后保留输入，核对后再点击「新建」。'}
    </DesignAlert>}
  </>;
}
