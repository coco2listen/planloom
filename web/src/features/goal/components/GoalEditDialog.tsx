import { useId, useRef, useState, type FormEvent } from 'react';
import { FieldConflictChoices } from '../../../components/common/ContractFormFeedback';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { Input } from '../../../components/ui/input';
import { useServiceUnavailable } from '../../settings/api/health';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { ProblemError } from '../../../lib/http';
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
type Props = {
  target: GoalEditTarget;
  data: GoalHeader | Milestone | Phase;
  goalId: string;
  title: string;
  triggerText: string;
  menu?: GoalMenuDialog;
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

export function GoalEditDialog({ target, data, goalId, title, triggerText, onSaved, menu }: Props) {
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
  const disconnected = useServiceUnavailable();
  const { save, refresh, readLatest } = useSaveGoalEdit(goalId);
  const recovery = useWriteReadBack(readLatest);
  const uncertain = isUncertainWrite(error);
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
    recovery.clear();
  }

  function changeOpen(next: boolean) {
    if (writing.current) return;
    if (next && changed.length === 0 && !conflict) reset();
    setOpen(next);
    if (!next) menu?.close();
  }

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
        setOpen(false);
        menu?.close();
      }
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (disconnected || recovery.required || writing.current || conflict || !changed.length) return;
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
      menu?.close();
      idempotency.clear();
    } catch (cause) {
      if (cause instanceof ProblemError && cause.problem.code === 'VERSION_CONFLICT' && cause.problem.versionConflict?.fields.length) {
        setConflict(cause.problem.versionConflict);
        // 只有这批提交过的字段经过冲突检查，可以基于新版本重试。
        setRetryFields(changed);
      } else {
        setError(cause);
        recovery.requireFor(cause);
      }
      if (cause instanceof ProblemError && cause.problem.status === 409) refresh();
    } finally {
      writing.current = false;
      setPending(false);
    }
  }

  useGoalMenuDialog(menu, () => changeOpen(true));
  return <Dialog open={open} onOpenChange={changeOpen}>
    {!menu && <DialogTrigger asChild><Button ref={trigger} type="button" variant="outline" className="goal-edit-trigger">{triggerText}</Button></DialogTrigger>}
    <DialogContent className="goal-edit-dialog" aria-describedby={undefined} showCloseButton={false}
      onCloseAutoFocus={event => {
        event.preventDefault();
        (menu?.trigger ?? trigger).current?.focus({ preventScroll: true });
      }}>
      <DialogTitle>{title}</DialogTitle>
      <form className="goal-edit-form" onSubmit={event => void submit(event)} aria-busy={pending}>
        <Feedback error={error} />
        <Feedback error={recovery.error} />
        {recovery.required && <Button type="button" variant="outline" disabled={recovery.reading}
          onClick={() => void recovery.read()}>读取最新结果</Button>}
        <fieldset disabled={pending || uncertain}>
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
              {changedByOther && <FieldConflictChoices field={changedByOther} label={label}
                current={displayValue(field, current)} mine={displayValue(field, draft[field] ?? '')}
                choose={keepMine => resolve(field, current, keepMine)} />}
            </div>;
          })}
        </fieldset>
        <footer>
          {changed.length > 0 && <small className="muted">有未保存的修改</small>}
          <Button type="button" variant="outline" disabled={pending} onClick={() => changeOpen(false)}>取消</Button>
          <Button type="submit" disabled={disconnected || recovery.required || pending || !changed.length || !!conflict}>{pending ? '正在保存…' : uncertain ? '按原请求重试' : '保存'}</Button>
        </footer>
      </form>
    </DialogContent>
  </Dialog>;
}

export function goalImpactMessage(impact: GoalImpact, fields: Field[]): string {
  const edited = impactFields.filter(field => fields.includes(field)).map(field => labels[field]).join('、');
  return `已保存。${edited}变更可能影响未达成的里程碑 ${impact.openMilestoneCount} 个、待办任务 ${impact.todoTaskCount} 个。`;
}
