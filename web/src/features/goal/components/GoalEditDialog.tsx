import { useId, useRef, useState, type FormEvent } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { Input } from '../../../components/ui/input';
import { ProblemError } from '../../../lib/http';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import type { Problem } from '../../../types/api';
import { useSaveGoalEdit, type GoalEditTarget } from '../api/goals';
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
type Props = {
  target: GoalEditTarget;
  data: GoalHeader | Milestone | Phase;
  goalId: string;
  title: string;
  triggerText: string;
  onSaved?: (impact: GoalImpact | undefined, changed: Field[]) => void;
};

const impactFields: Field[] = ['deadlineDate', 'priority', 'completionCriteria'];

function initialValues(data: Props['data']): Draft {
  const core = { name: data.name, description: data.description ?? '' };
  if (!('goalId' in data)) return core;
  return {
    ...core,
    currentLevel: data.currentLevel ?? '',
    expectedOutcome: data.expectedOutcome ?? '',
    ...(data.status === 'COMPLETED' ? {} : { completionCriteria: data.completionCriteria ?? '' }),
    deadlineDate: data.deadlineDate ?? '',
    resourceLimits: data.resourceLimits ?? '',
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

export function GoalEditDialog({ target, data, goalId, title, triggerText, onSaved }: Props) {
  const formId = useId();
  const [open, setOpen] = useState(false);
  const [baseline, setBaseline] = useState<Draft>(() => initialValues(data));
  const [draft, setDraft] = useState<Draft>(() => initialValues(data));
  const [baseVersion, setBaseVersion] = useState(data.version);
  const [conflict, setConflict] = useState<Conflict>();
  const [retryFields, setRetryFields] = useState<Field[]>();
  const [error, setError] = useState<unknown>();
  const [pending, setPending] = useState(false);
  const writing = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const idempotency = useIdempotencyKey();
  const { save, refresh } = useSaveGoalEdit(goalId);
  const fields = Object.keys(baseline) as Field[];
  const changed = fields.filter(field => draft[field] !== baseline[field]);

  function reset() {
    const values = initialValues(data);
    setBaseline(values);
    setDraft(values);
    setBaseVersion(data.version);
    setConflict(undefined);
    setRetryFields(undefined);
    setError(undefined);
    idempotency.clear();
  }

  function changeOpen(next: boolean) {
    if (writing.current) return;
    if (next && changed.length === 0 && !conflict) reset();
    setOpen(next);
  }

  function resolve(field: Field, current: string, keepMine: boolean) {
    if (!conflict) return;
    const nextBaseline = { ...baseline, [field]: current };
    const nextDraft = keepMine ? draft : { ...draft, [field]: current };
    setBaseline(nextBaseline);
    setDraft(nextDraft);
    const remaining = conflict.fields.filter(item => item.field !== field);
    if (remaining.length) setConflict({ ...conflict, fields: remaining });
    else {
      setBaseVersion(conflict.currentVersion);
      setConflict(undefined);
      if (fields.every(field => nextBaseline[field] === nextDraft[field])) setOpen(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (writing.current || conflict || !changed.length) return;
    const payload = { baseVersion, ...Object.fromEntries(changed.map(field => [field, draft[field] || null])) };
    writing.current = true;
    setPending(true);
    setError(undefined);
    try {
      const impact = await save(target, payload, idempotency.headers(payload).headers);
      onSaved?.(impact, changed);
      setConflict(undefined);
      setRetryFields(undefined);
      setBaseline(draft);
      setOpen(false);
      idempotency.clear();
    } catch (cause) {
      if (cause instanceof ProblemError && cause.problem.code === 'VERSION_CONFLICT' && cause.problem.versionConflict?.fields.length) {
        setConflict(cause.problem.versionConflict);
        // 只有这批提交过的字段经过冲突检查，可以基于新版本重试。
        setRetryFields(changed);
        refresh();
      } else {
        setError(cause);
      }
    } finally {
      writing.current = false;
      setPending(false);
    }
  }

  return <Dialog open={open} onOpenChange={changeOpen}>
    <DialogTrigger asChild><Button ref={trigger} type="button" variant="outline" className="goal-edit-trigger">{triggerText}</Button></DialogTrigger>
    <DialogContent className="goal-edit-dialog" aria-describedby={undefined} showCloseButton={false}
      onCloseAutoFocus={event => {
        event.preventDefault();
        trigger.current?.focus({ preventScroll: true });
      }}>
      <DialogTitle>{title}</DialogTitle>
      <form className="goal-edit-form" onSubmit={event => void submit(event)} aria-busy={pending}>
        <Feedback error={error} />
        <fieldset disabled={pending}>
          {fields.map(field => {
            const changedByOther = conflict?.fields.find(item => item.field === field);
            const current = fieldValue(changedByOther?.currentValue);
            const label = labels[field];
            const id = formId + field;
            const disabled = retryFields != null && !retryFields.includes(field);
            return <div className="goal-edit-field" key={field}>
              <label htmlFor={id}>{label}</label>
              {field === 'priority' ? <select id={id} disabled={disabled} value={draft[field]} onChange={event => setDraft({ ...draft, [field]: event.target.value })}>
                {Object.entries(priorities).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
              </select> : field === 'name' || field === 'deadlineDate'
                ? <Input id={id} disabled={disabled} value={draft[field]} type={field === 'deadlineDate' ? 'date' : 'text'} required={field === 'name'}
                  maxLength={field === 'name' ? 200 : undefined} onChange={event => setDraft({ ...draft, [field]: event.target.value })} />
                : <textarea id={id} disabled={disabled} value={draft[field]} rows={2} maxLength={4000} onChange={event => setDraft({ ...draft, [field]: event.target.value })} />}
              {changedByOther && <div className="goal-field-conflict" role="status">
                <p>{label}已被其他渠道修改，请选择保留哪一个值</p>
                {changedByOther.lastChange && <small>
                  {changedByOther.lastChange.clientLabel || (changedByOther.lastChange.channel === 'MCP' ? 'AI 经 MCP' : changedByOther.lastChange.channel)}
                  {' · '}{new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(changedByOther.lastChange.changedAt))}
                </small>}
                <div>
                  <Button type="button" variant="outline" onClick={() => resolve(field, current, false)}>保留当前值：{displayValue(field, current)}</Button>
                  <Button type="button" variant="outline" onClick={() => resolve(field, current, true)}>保留我的值：{displayValue(field, draft[field] ?? '')}</Button>
                </div>
              </div>}
            </div>;
          })}
        </fieldset>
        <footer>
          {changed.length > 0 && <small className="muted">有未保存的修改</small>}
          <Button type="button" variant="outline" disabled={pending} onClick={() => changeOpen(false)}>取消</Button>
          <Button type="submit" disabled={pending || !changed.length || !!conflict}>{pending ? '正在保存…' : '保存'}</Button>
        </footer>
      </form>
    </DialogContent>
  </Dialog>;
}

export function goalImpactMessage(impact: GoalImpact, fields: Field[]): string {
  const edited = impactFields.filter(field => fields.includes(field)).map(field => labels[field]).join('、');
  return `已保存。${edited}变更可能影响未达成的里程碑 ${impact.openMilestoneCount} 个、待办任务 ${impact.todoTaskCount} 个。`;
}
