import { ChevronDown, Pencil, X } from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { FieldConflictChoices } from '../../../components/common/ContractFormFeedback';
import { DesignAlert } from '../../../components/common/DesignFeedback';
import { Feedback } from '../../../components/common/Feedback';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { checkEditorPlanningSpace, readEditorSelection, restoreEditorSelection, useEditorPlanningSpace, type EditorSelection } from '../../../lib/editorDraft';
import { useServiceUnavailable } from '../../../app/service-health';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { ProblemError } from '../../../lib/http';
import type { Problem } from '../../../types/api';
import { priorities, type Priority } from '../../goal/types/goal';
import { useListActivityTags } from '../../schedule/api/schedule';
import { taskDetailsSchema, updateTaskDetails, type TaskDetailsInput } from '../api/tasks';
import type { TaskField, TaskView } from '../types/task';
import './task-edit-overrides.css';

const detailsFields = [
  ['completionCriteria', 'COMPLETION_CRITERIA', '完成标准'],
  ['executionScope', 'EXECUTION_SCOPE', '范围'],
  ['materials', 'MATERIALS', '资料与出处'],
  ['steps', 'STEPS', '步骤'],
] as const;

const attributeFields = [
  ['name', 'NAME', '名称'],
  ['activityTagId', 'ACTIVITY_TAG', '类型'],
  ['priority', 'PRIORITY', '优先级'],
  ['description', 'DESCRIPTION', '说明'],
  ['dueDate', 'DUE_DATE', '期限'],
  ['estimatedMinutes', 'ESTIMATED_MINUTES', '预计耗时（分钟）'],
  ['needsReview', 'NEEDS_REVIEW', '需要复习'],
] as const;

type Field = Exclude<keyof TaskDetailsInput, 'baseVersion'>;
type Values = Partial<Record<Field, string>>;
type Conflict = NonNullable<Problem['versionConflict']>;
type Draft = { baseVersion: number; baseline: Values; changes: Values };
type SavedEditor = { open: boolean; draft: Draft; conflict?: Conflict; retryFields?: Field[]; focus?: EditorSelection };
const drafts = new Map<string, SavedEditor>();

function fieldValue(task: TaskView, name: Field) {
  if (name === 'activityTagId') return task.activityTag?.activityTagId ?? '';
  return String(task[name] ?? '');
}

function conflictValue(value: unknown): string {
  if (value == null || typeof value !== 'object') return '';
  const field = value as Record<string, unknown>;
  for (const key of ['text', 'date', 'integer', 'boolean', 'enumValue']) {
    const raw = field[key];
    if (typeof raw === 'string' || typeof raw === 'number' || typeof raw === 'boolean') return String(raw);
  }
  const ref = field.reference;
  return ref && typeof ref === 'object' && 'id' in ref && typeof ref.id === 'string' ? ref.id : '';
}

type Props = {
  task: TaskView;
  section: 'execution' | 'attributes';
  standalone?: boolean;
  refresh: () => Promise<unknown>;
  readLatest: () => Promise<unknown>;
};

export function TaskEditDialog(props: Props) {
  const space = useEditorPlanningSpace();
  if (!space) return null;
  const draftKey = JSON.stringify([space, props.task.taskId, props.section]);
  return <TaskEditor {...props} key={draftKey} draftKey={draftKey} space={space} />;
}

function TaskEditor({ task, section, standalone, refresh, readLatest, draftKey, space }: Props & { draftKey: string; space: string }) {
  const formId = useId();
  const form = useRef<HTMLFormElement>(null);
  const firstConflictField = useRef<string>(undefined);
  const fields = section === 'execution' ? detailsFields : attributeFields;
  const title = section === 'execution' ? '编辑执行详情' : '编辑任务属性';
  const [saved] = useState(() => drafts.get(draftKey));
  const [open, setOpen] = useState(saved?.open ?? false);
  const [draft, setDraft] = useState<Draft | undefined>(saved?.draft);
  const [conflict, setConflict] = useState<Conflict | undefined>(saved?.conflict);
  const [retryFields, setRetryFields] = useState<Field[] | undefined>(saved?.retryFields);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const selection = useRef(saved?.focus);
  const restoreSelection = useRef(saved?.open ? saved.focus : undefined);
  const [error, setError] = useState<unknown>();
  const disconnected = useServiceUnavailable();
  const recovery = useWriteReadBack(readLatest);
  const uncertain = isUncertainWrite(error);
  const original = useRef<TaskDetailsInput>(undefined);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const idempotency = useIdempotencyKey();
  const tags = useListActivityTags({ category: 'TASK' });
  const tagItems = tags.data?.data.data.items ?? [];
  const locked = (field: TaskField) => task.lockedFields.includes(field);
  const dirty = Object.keys(draft?.changes ?? {}).length > 0;

  const canEdit = task.allowedActions.includes('UPDATE_DETAILS') && fields.some(([, field]) => !locked(field));
  useLayoutEffect(() => {
    if (draft && dirty) drafts.set(draftKey, { open, draft, conflict, retryFields, focus: selection.current });
    else drafts.delete(draftKey);
  }, [conflict, dirty, draft, draftKey, open, retryFields]);

  useLayoutEffect(() => {
    const next = conflict?.fields[0]?.field;
    if (saving) return;
    if (open && conflict && next && next !== firstConflictField.current) {
      for (const item of conflict.fields) {
        const field = document.getElementById(formId + item.field);
        const group = field?.closest('details');
        if (group) group.open = true;
      }
      const row = document.getElementById(formId + next)?.parentElement;
      row?.scrollIntoView({ block: 'nearest' });
      row?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
    }
    firstConflictField.current = open ? next : undefined;
  }, [conflict, formId, open, saving]);

  if (!canEdit && !open && !dirty) return null;

  function revealField(name: string) {
    const field = document.getElementById(formId + name);
    const group = field?.closest('details');
    if (group) group.open = true;
    return field;
  }

  function rememberSelection(target: EventTarget) {
    const next = readEditorSelection(target);
    if (next) selection.current = next;
    const previous = drafts.get(draftKey);
    if (previous) previous.focus = selection.current;
  }

  function closeEditor() {
    if (inFlight.current || recovery.reading) return;
    if (dirty && !uncertain) setConfirmLeave(true);
    else setOpen(false);
  }

  function discard() {
    drafts.delete(draftKey);
    setConfirmLeave(false);
    setDraft(undefined);
    setConflict(undefined);
    setRetryFields(undefined);
    setOpen(false);
  }

  function onOpenChange(next: boolean) {
    if (inFlight.current) return;
    if (next && !dirty && !conflict) {
      setDraft({ baseVersion: task.version, baseline: Object.fromEntries(fields.map(([name]) => [name, fieldValue(task, name)])), changes: {} });
      setRetryFields(undefined);
      setError(undefined);
      idempotency.clear();
      recovery.clear();
    }
    setOpen(next);
  }

  function currentValue(name: Field, basis?: Draft) {
    return basis && task.version < basis.baseVersion ? basis.baseline[name] ?? fieldValue(task, name) : fieldValue(task, name);
  }

  function change(name: Field, value: string) {
    setDraft(current => {
      if (!current) return current;
      const changes = { ...current.changes };
      const baseline = { ...current.baseline };
      if (changes[name] === undefined) baseline[name] = currentValue(name, current);
      if (baseline[name] === value) delete changes[name];
      else changes[name] = value;
      return { baseVersion: dirty ? current.baseVersion : task.version, baseline, changes };
    });
  }

  function resolve(name: Field, current: string, keepMine: boolean) {
    if (!draft || !conflict) return;
    idempotency.clear();
    const changes = { ...draft.changes };
    if (!keepMine || changes[name] === current) delete changes[name];
    const remaining = conflict.fields.filter(item => item.field !== name);
    setDraft({
      baseVersion: remaining.length ? draft.baseVersion : conflict.currentVersion,
      baseline: { ...draft.baseline, [name]: current },
      changes,
    });
    setConflict(remaining.length ? { ...conflict, fields: remaining } : undefined);
    if (!Object.keys(changes).length) setOpen(false);
  }

  function display(name: Field, value: string) {
    if (name === 'priority') return priorities[value as Priority] ?? value;
    if (name === 'needsReview') return value === 'true' ? '是' : '否';
    if (name === 'activityTagId') {
      return tagItems.find(tag => tag.activityTagId === value)?.name
        ?? (task.activityTag?.activityTagId === value ? task.activityTag.name : value || '未填写');
    }
    return value || '未填写';
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (disconnected || recovery.required || !draft || !dirty || (!canEdit && !original.current) || conflict || inFlight.current) return;
    const input: Record<string, unknown> = { baseVersion: draft.baseVersion };
    for (const [name, field] of fields) {
      const value = draft.changes[name];
      if (value === undefined || locked(field)) continue;
      if (name === 'estimatedMinutes') input[name] = value === '' ? null : Number(value);
      else if (name === 'needsReview') input[name] = value === 'true';
      else input[name] = value === '' && name !== 'name' ? null : value;
    }
    if (!original.current && Object.keys(input).length < 2) return;
    const checked = taskDetailsSchema.safeParse(original.current ?? input);
    if (!checked.success) {
      setError(new Error('请检查编辑字段。'));
      const name = checked.error.issues[0]?.path[0];
      if (typeof name === 'string') revealField(name)?.focus();
      return;
    }
    inFlight.current = true;
    setSaving(true);
    setError(undefined);
    try {
      await checkEditorPlanningSpace(space);
      await updateTaskDetails(task.taskId, checked.data, idempotency.headers(checked.data).headers);
      idempotency.clear();
      original.current = undefined;
      setDraft(undefined);
      setRetryFields(undefined);
      setOpen(false);
      await refresh();
    } catch (failure) {
      original.current = isUncertainWrite(failure) ? checked.data : undefined;
      const versionConflict = failure instanceof ProblemError && failure.problem.code === 'VERSION_CONFLICT'
        ? failure.problem.versionConflict : undefined;
      if (versionConflict?.fields.length) {
        setConflict(versionConflict);
        // 只有已提交的字段以该次服务器响应为基准进行重试。
        setRetryFields(fields.map(([name]) => name).filter(name => Object.hasOwn(checked.data, name)));
      } else {
        setError(failure);
        recovery.requireFor(failure);
      }
      if (failure instanceof ProblemError && ['VERSION_CONFLICT', 'FIELD_LOCKED', 'INVALID_STATUS_TRANSITION']
        .includes(failure.problem.code)) await refresh();
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  function renderField([name, field, label]: typeof fields[number]) {
    if (!draft) return null;
    const value = draft.changes[name] ?? currentValue(name, draft);
    const unavailable = uncertain || !canEdit || locked(field) || (retryFields != null && !retryFields.includes(name));
    const changedByOther = conflict?.fields.find(item => item.field === name);
    const current = conflictValue(changedByOther?.currentValue);
    const id = formId + name;
    return <div className={section === 'attributes' && (name === 'name' || name === 'description') ? 'task-form-wide' : undefined} key={name}>
      <label htmlFor={id}>{label}</label>
      {name === 'activityTagId' ? <select id={id} value={value} disabled={unavailable} onChange={event => change(name, event.target.value)}>
        <option value="" disabled>未设置</option>
        {task.activityTag && !tagItems.some(tag => tag.activityTagId === task.activityTag?.activityTagId)
          && <option value={task.activityTag.activityTagId}>{task.activityTag.name}</option>}
        {tagItems.map(tag => <option key={tag.activityTagId} value={tag.activityTagId}>{tag.name}</option>)}
      </select> : name === 'priority' ? <select id={id} value={value as Priority} disabled={unavailable} onChange={event => change(name, event.target.value)}>
        {Object.entries(priorities).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select> : name === 'needsReview' ? <select id={id} value={value} disabled={unavailable} onChange={event => change(name, event.target.value)}>
        <option value="false">否</option><option value="true">是</option>
      </select> : section === 'execution' || name === 'description' ? <textarea id={id} data-edit-field={name} rows={3} maxLength={4000} value={value} disabled={unavailable}
        onChange={event => change(name, event.target.value)} />
        : <input id={id} data-edit-field={name} className="form-input" type={name === 'dueDate' ? 'date' : name === 'estimatedMinutes' ? 'number' : 'text'}
          min={name === 'estimatedMinutes' ? 1 : undefined} maxLength={name === 'name' ? 200 : undefined}
          required={name === 'name'} value={value} disabled={unavailable} onChange={event => change(name, event.target.value)} />}
      {changedByOther && <FieldConflictChoices field={changedByOther} label={label}
        current={display(name, current)} mine={display(name, value)}
        choose={keepMine => resolve(name, current, keepMine)} />}
    </div>;
  }

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogTrigger asChild>
      <button type="button" className="button task-detail-edit" title={title} aria-label={dirty ? title + '（有未保存的修改）' : title} ref={trigger}>
        <Pencil size={13} aria-hidden="true" />{standalone ? title : '编辑'}
      </button>
    </DialogTrigger>
    <DialogContent className="task-create-dialog task-edit-dialog" data-section={section}
      aria-describedby={undefined} showCloseButton={false}
      onPointerDownOutside={event => {
        event.preventDefault();
        const pointer = event.detail.originalEvent;
        if (pointer.button === 0 && !pointer.ctrlKey && !confirmLeave) closeEditor();
      }}
      onInteractOutside={event => event.preventDefault()}
      onEscapeKeyDown={event => {
        event.preventDefault();
        if (!confirmLeave) closeEditor();
      }}
      onOpenAutoFocus={event => {
        const focus = restoreSelection.current;
        restoreSelection.current = undefined;
        if (focus) {
          revealField(focus.field);
          if (restoreEditorSelection(formId, focus)) event.preventDefault();
        }
      }}
      onCloseAutoFocus={event => { event.preventDefault(); trigger.current?.focus({ preventScroll: true }); }}>
      <header className="task-edit-heading">
        <DialogTitle>{title}</DialogTitle>
        <button type="button" aria-label="关闭" disabled={saving} onClick={closeEditor}>
          <X size={16} aria-hidden="true" />
        </button>
      </header>
      {draft && <form ref={form} onSubmit={event => void save(event)} onFocus={event => rememberSelection(event.target)}
        onSelect={event => rememberSelection(event.target)}>
        <div className="task-edit-scroll">
          <fieldset disabled={saving}>
            {section === 'execution' ? <>
              <details open>
                <summary>完成标准与范围 <ChevronDown size={16} aria-hidden="true" /></summary>
                <div className="task-edit-fields">{detailsFields.slice(0, 2).map(renderField)}</div>
              </details>
              <details>
                <summary>资料与步骤 <ChevronDown size={16} aria-hidden="true" /></summary>
                <div className="task-edit-fields">{detailsFields.slice(2).map(renderField)}</div>
              </details>
            </> : attributeFields.map(renderField)}
          </fieldset>
          {error != null && <Feedback error={error} />}
          <Feedback error={recovery.error} />
          {recovery.required && <button className="button" type="button" disabled={recovery.reading}
            onClick={() => void recovery.read()}>读取最新结果</button>}
        </div>
        <footer>
          <button type="button" className="button-secondary" disabled={saving} onClick={closeEditor}>取消</button>
          <button type="submit" className="button-primary" disabled={disconnected || recovery.required || !dirty || (!canEdit && !uncertain) || saving || Boolean(conflict)}>{saving ? '保存中…' : uncertain ? '按原请求重试' : '保存'}</button>
        </footer>
      </form>}
      {confirmLeave && <DesignAlert title="放弃未保存的修改？" action="放弃修改" confirm={discard}
        danger cancel="继续编辑" onCancel={() => setConfirmLeave(false)}
        fallbackFocus={() => {
          const focus = selection.current;
          if (focus && restoreEditorSelection(formId, focus)) return;
          form.current?.querySelector<HTMLButtonElement>('footer button')?.focus();
        }}>
        {title}
      </DesignAlert>}
    </DialogContent>
  </Dialog>;
}
