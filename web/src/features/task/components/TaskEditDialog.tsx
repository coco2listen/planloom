import { Link } from '@tanstack/react-router';
import { ChevronDown, Pencil, X } from 'lucide-react';
import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { DesignAlert } from '../../../components/common/DesignFeedback';
import { Feedback } from '../../../components/common/Feedback';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { readEditorSelection, restoreEditorSelection, type EditorSelection } from '../../../lib/editorDraft';
import { useServiceUnavailable } from '../../../app/service-health';
import { ProblemError } from '../../../lib/http';
import { distinctGoalLabels, priorities, type Priority } from '../../goal/types/goal';
import { useListActivityTags } from '../../schedule/api/schedule';
import { taskDetailsSchema, updateTaskDetails, type TaskDetailsInput } from '../api/tasks';
import type { TaskDetail, TaskField, TaskView } from '../types/task';
import './task-edit-overrides.css';

const detailsGroups = [
  {
    title: '完成标准与范围',
    initiallyOpen: true,
    fields: [
      ['completionCriteria', 'COMPLETION_CRITERIA', '完成标准'],
      ['executionScope', 'EXECUTION_SCOPE', '范围'],
    ],
  },
  {
    title: '外部等待',
    initiallyOpen: false,
    fields: [['waitingFor', 'WAITING_FOR', '外部等待']],
  },
  {
    title: '资料与步骤',
    initiallyOpen: false,
    fields: [
      ['materials', 'MATERIALS', '资料与出处'],
      ['steps', 'STEPS', '步骤'],
    ],
  },
] as const;

type DetailField = (typeof detailsGroups)[number]['fields'][number];
const detailsFields = detailsGroups.flatMap<DetailField>(({ fields }) => fields);

const attributeFields = [
  ['name', 'NAME', '名称'],
  ['activityTagId', 'ACTIVITY_TAG', '类型'],
  ['priority', 'PRIORITY', '优先级'],
  ['description', 'DESCRIPTION', '说明'],
  ['dueDate', 'DUE_DATE', '期限'],
  ['estimatedMinutes', 'ESTIMATED_MINUTES', '预计耗时（分钟）'],
  ['needsReview', 'NEEDS_REVIEW', '需要复习'],
] as const;

type Field = keyof TaskDetailsInput;
type Impact = { attributions: TaskDetail['attributions']; needsConfirmation: boolean };
type SavedEditor = {
  open: boolean; draft: Partial<Record<Field, string>>; focus?: EditorSelection; impact?: Impact;
};
const drafts = new Map<string, SavedEditor>();

function taskValue(task: TaskView, name: Field) {
  return name === 'activityTagId' ? task.activityTag?.activityTagId ?? null : task[name];
}

function fieldValue(task: TaskView, name: Field) {
  return String(taskValue(task, name) ?? '');
}

function impactKey(attributions: TaskDetail['attributions']) {
  return attributions.map(({ goal, phase, milestone }) =>
    JSON.stringify([goal.id, goal.name, phase?.id, phase?.name, milestone?.id, milestone?.name])).sort().join('\n');
}

function currentAttributions(latest: TaskDetail, taskId: string) {
  if (latest.task?.taskId !== taskId || !Array.isArray(latest.attributions)) {
    throw new Error('服务未返回当前任务归属。');
  }
  return latest.attributions;
}

type Props = {
  task: TaskView;
  section: 'execution' | 'attributes';
  standalone?: boolean;
  refresh: () => Promise<unknown>;
  readLatest: (cancelRefetch?: boolean) => Promise<TaskDetail>;
};

export function TaskEditDialog(props: Props) {
  const draftKey = JSON.stringify([props.task.taskId, props.section]);
  return <TaskEditor {...props} key={draftKey} draftKey={draftKey} />;
}

function TaskEditor({ task, section, standalone, refresh, readLatest, draftKey }: Props & { draftKey: string }) {
  const formId = useId();
  const form = useRef<HTMLFormElement>(null);
  const fields = section === 'execution' ? detailsFields : attributeFields;
  const title = section === 'execution' ? '编辑执行详情' : '编辑任务属性';
  const [saved] = useState(() => drafts.get(draftKey));
  const [open, setOpen] = useState(saved?.open ?? false);
  const [draft, setDraft] = useState(saved?.draft);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const selection = useRef(saved?.focus);
  const restoreSelection = useRef(saved?.open ? saved.focus : undefined);
  const [error, setError] = useState<unknown>();
  const disconnected = useServiceUnavailable();
  const [impact, setImpact] = useState(saved?.impact);
  const [impactReadAttempt, setImpactReadAttempt] = useState(0);
  const [readingImpact, setReadingImpact] = useState(false);
  const impactNotice = useRef<HTMLParagraphElement>(null);
  const attributions = impact?.attributions ?? [];
  const goalLabels = distinctGoalLabels(new Map(attributions.map(({ goal }) => [goal.id, goal.name])));
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const tags = useListActivityTags({ category: 'TASK' });
  const tagItems = tags.data?.data.data.items ?? [];
  const locked = (field: TaskField) => task.lockedFields.includes(field);
  const dirty = Object.keys(draft ?? {}).length > 0;

  function retryImpact() {
    setImpactReadAttempt(attempt => attempt + 1);
  }

  const canEdit = task.allowedActions.includes('UPDATE_DETAILS') && fields.some(([, field]) => !locked(field));
  useLayoutEffect(() => {
    if (draft && dirty) drafts.set(draftKey, { open, draft, focus: selection.current, impact });
    else drafts.delete(draftKey);
  }, [dirty, draft, draftKey, impact, open]);

  useLayoutEffect(() => {
    if (open && impact?.needsConfirmation) impactNotice.current?.focus();
  }, [impact, open]);

  const readImpact = useEffectEvent(async (active: () => boolean) => {
    if (inFlight.current) return;
    setReadingImpact(true);
    setError(undefined);
    try {
      const latest = currentAttributions(await readLatest(true), task.taskId);
      if (active()) setImpact(previous => {
        if (!previous) return { attributions: latest, needsConfirmation: false };
        if (impactKey(previous.attributions) === impactKey(latest)) return previous;
        return { attributions: latest, needsConfirmation: true };
      });
    } catch (failure) {
      if (active()) setError(new Error('暂时无法读取当前任务归属。', { cause: failure }));
    } finally {
      if (active()) setReadingImpact(false);
    }
  });
  useEffect(() => {
    if (!open) return;
    let active = true;
    void readImpact(() => active);
    return () => { active = false; };
  }, [open, impactReadAttempt]);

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
    if (inFlight.current) return;
    if (dirty) setConfirmLeave(true);
    else setOpen(false);
  }

  function discard() {
    drafts.delete(draftKey);
    setConfirmLeave(false);
    setDraft(undefined);
    setOpen(false);
  }

  function onOpenChange(next: boolean) {
    if (inFlight.current) return;
    if (next && !dirty) {
      setDraft({});
      setImpact(undefined);
      setError(undefined);
    }
    setOpen(next);
  }

  function change(name: Field, value: string) {
    setDraft(current => {
      const next = { ...current };
      if (value === fieldValue(task, name)) delete next[name];
      else next[name] = value;
      return next;
    });
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (disconnected || !draft || !dirty || !canEdit || !impact
      || inFlight.current || readingImpact) return;
    const input: Record<string, unknown> = {};
    for (const [name] of fields) {
      const value = draft[name];
      if (value === undefined) continue;
      if (name === 'estimatedMinutes') input[name] = value === '' ? null : Number(value);
      else if (name === 'needsReview') input[name] = value === 'true';
      else input[name] = value === '' && name !== 'name' ? null : value;
    }
    const checked = taskDetailsSchema.safeParse(input);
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
      const latest = await readLatest(true);
      const latestAttributions = currentAttributions(latest, task.taskId);
      if (impactKey(impact.attributions) !== impactKey(latestAttributions)) {
        setImpact({ attributions: latestAttributions, needsConfirmation: true });
        return;
      }
      const reviewedImpact = { attributions: latestAttributions, needsConfirmation: false };
      if (impact.needsConfirmation) setImpact(reviewedImpact);
      await updateTaskDetails(task.taskId, checked.data);
      drafts.delete(draftKey);
      setDraft(undefined);
      setOpen(false);
      await refresh();
    } catch (failure) {
      setError(failure);
      if (failure instanceof ProblemError && ['FIELD_LOCKED', 'INVALID_STATUS_TRANSITION']
        .includes(failure.problem.code)) await refresh();
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  function renderField([name, field, label]: typeof fields[number]) {
    if (!draft) return null;
    const value = draft[name] ?? fieldValue(task, name);
    const unavailable = !canEdit || locked(field);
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
      </select> : section === 'execution' || name === 'description' ? <textarea id={id} data-edit-field={name} rows={3} maxLength={name === 'waitingFor' ? 2000 : 4000} value={value} disabled={unavailable}
        onChange={event => change(name, event.target.value)} />
        : <input id={id} data-edit-field={name} className="form-input" type={name === 'dueDate' ? 'date' : name === 'estimatedMinutes' ? 'number' : 'text'}
          min={name === 'estimatedMinutes' ? 1 : undefined} maxLength={name === 'name' ? 200 : undefined}
          required={name === 'name'} value={value} disabled={unavailable} onChange={event => change(name, event.target.value)} />}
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
          {!impact && !error && <p role="status">正在读取当前任务归属…</p>}
          {(attributions.length > 1 || impact?.needsConfirmation) && <section
            aria-labelledby={formId + 'shared-impact'} className="task-edit-shared-impact">
            {impact?.needsConfirmation && <p ref={impactNotice} tabIndex={-1} role="status">任务归属已变化，请核对当前影响。</p>}
            <p id={formId + 'shared-impact'}>{attributions.length > 1 ? '修改此共享任务会反映到以下目标'
              : attributions.length === 1 ? '修改此任务会反映到以下目标' : '此任务当前没有目标归属'}</p>
            {attributions.length > 0 && <ul aria-labelledby={formId + 'shared-impact'}>
              {attributions.map(({ goal, phase, milestone }) => <li key={goal.id}>
                <Link to="/goals/$goalId" params={{ goalId: goal.id }}>{goalLabels.get(goal.id)}</Link>
                {phase?.name && ' / ' + phase.name}{milestone?.name && ' / ' + milestone.name}
              </li>)}
            </ul>}
          </section>}
          <fieldset disabled={saving || (!impact && !error)}>
            {section === 'execution' ? detailsGroups.map(({ title, initiallyOpen, fields }) => (
              <details key={title} open={initiallyOpen}>
                <summary>{title} <ChevronDown size={16} aria-hidden="true" /></summary>
                <div className="task-edit-fields">{fields.map(renderField)}</div>
              </details>
            )) : attributeFields.map(renderField)}
          </fieldset>
          {error != null && <Feedback error={error}
            retry={!impact && !disconnected ? retryImpact : undefined} />}
        </div>
        <footer>
          <button type="button" className="button-secondary" disabled={saving}
            onClick={() => {
              if (dirty) setConfirmLeave(true);
              else closeEditor();
            }}>取消</button>
          <button type="submit" className="button-primary"
            disabled={disconnected || !impact || !dirty || !canEdit || saving || readingImpact}>
            {saving ? '保存中…' : impact?.needsConfirmation ? '确认影响并保存' : '保存'}
          </button>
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
