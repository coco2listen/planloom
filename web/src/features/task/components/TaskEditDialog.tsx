import { ChevronDown, Pencil, X } from 'lucide-react';
import { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { DesignAlert } from '../../../components/common/DesignFeedback';
import { Feedback } from '../../../components/common/Feedback';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { checkEditorPlanningSpace, readEditorSelection, restoreEditorSelection, useEditorPlanningSpace, type EditorSelection } from '../../../lib/editorDraft';
import { useOnServiceRecovery, useServiceUnavailable } from '../../../app/service-health';
import { isUncertainWrite } from '../../../lib/useWriteReadBack';
import { ProblemError } from '../../../lib/http';
import { editField, startFieldDraft, type FieldDraft } from '../../../lib/versioned-field-draft';
import { priorities, type Priority } from '../../goal/types/goal';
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
type Observation = { matches: boolean; facts: { label: string; value: string }[] };
type UnknownWrite = { input: TaskDetailsInput; observation?: Observation };
type SavedEditor = { open: boolean; draft: FieldDraft<Field>; focus?: EditorSelection; unknownWrite?: UnknownWrite };
const drafts = new Map<string, SavedEditor>();

function taskValue(task: TaskView, name: Field) {
  return name === 'activityTagId' ? task.activityTag?.activityTagId ?? null : task[name];
}

function fieldValue(task: TaskView, name: Field) {
  return String(taskValue(task, name) ?? '');
}

function displayValue(task: TaskView, name: Field) {
  if (name === 'activityTagId') return task.activityTag?.name ?? '未设置';
  if (name === 'priority') return priorities[task.priority];
  if (name === 'needsReview') return task.needsReview ? '是' : '否';
  return fieldValue(task, name) || '未设置';
}

type Props = {
  task: TaskView;
  attributions: TaskDetail['attributions'];
  section: 'execution' | 'attributes';
  standalone?: boolean;
  refresh: () => Promise<unknown>;
  readLatest: (cancelRefetch?: boolean) => Promise<TaskDetail>;
};

export function TaskEditDialog(props: Props) {
  const space = useEditorPlanningSpace();
  if (!space) return null;
  const draftKey = JSON.stringify([space, props.task.taskId, props.section]);
  return <TaskEditor {...props} key={draftKey} draftKey={draftKey} space={space} />;
}

function TaskEditor({ task, attributions, section, standalone, refresh, readLatest, draftKey, space }: Props & { draftKey: string; space: string }) {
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
  const [unknownWrite, setUnknownWrite] = useState(saved?.unknownWrite);
  const [reading, setReading] = useState(false);
  const readInFlight = useRef(false);
  const observation = unknownWrite?.observation;
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const tags = useListActivityTags({ category: 'TASK' });
  const tagItems = tags.data?.data.data.items ?? [];
  const locked = (field: TaskField) => task.lockedFields.includes(field);
  const dirty = !observation?.matches && Object.keys(draft?.changes ?? {}).length > 0;

  const canEdit = task.allowedActions.includes('UPDATE_DETAILS') && fields.some(([, field]) => !locked(field));
  useLayoutEffect(() => {
    if (draft && dirty) drafts.set(draftKey, { open, draft, focus: selection.current, unknownWrite });
    else drafts.delete(draftKey);
  }, [dirty, draft, draftKey, open, unknownWrite]);

  const resumeRead = useEffectEvent(() => {
    if (open && unknownWrite && !observation) void readBack(unknownWrite);
  });
  useEffect(() => { resumeRead(); }, [open]);
  useOnServiceRecovery(() => {
    if (open && unknownWrite && !observation) void readBack(unknownWrite);
  });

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
    if (inFlight.current || readInFlight.current) return;
    if (dirty && !unknownWrite) setConfirmLeave(true);
    else {
      if (observation?.matches) {
        setDraft(undefined);
        setUnknownWrite(undefined);
      }
      setOpen(false);
    }
  }

  function discard() {
    drafts.delete(draftKey);
    setConfirmLeave(false);
    setDraft(undefined);
    setUnknownWrite(undefined);
    setOpen(false);
  }

  function onOpenChange(next: boolean) {
    if (inFlight.current) return;
    if (next && !dirty) {
      const baseline = Object.fromEntries(fields.map(([name]) => [name, fieldValue(task, name)]));
      setDraft(startFieldDraft<Field>(task.version, baseline));
      setError(undefined);
      setUnknownWrite(undefined);
    }
    setOpen(next);
  }

  function change(name: Field, value: string) {
    setDraft(current => current && editField(current, name, value, fieldValue(task, name), task.version));
  }

  async function readCurrent(input: TaskDetailsInput) {
    await checkEditorPlanningSpace(space);
    const { task: current } = await readLatest(true);
    const submitted = fields.filter(([name]) => input[name] !== undefined);
    if (current?.taskId !== task.taskId || submitted.some(([name]) =>
      !Object.hasOwn(current, name === 'activityTagId' ? 'activityTag' : name))) {
      throw new Error('服务未返回所需的任务字段。');
    }
    const matches = submitted.every(([name]) => taskValue(current, name) === input[name]);
    const facts = submitted.map(([name, , label]) => ({ label, value: displayValue(current, name) }));
    return { current, observation: { matches, facts } };
  }

  async function readBack(write: UnknownWrite) {
    if (readInFlight.current) return;
    readInFlight.current = true;
    setReading(true);
    setError(undefined);
    try {
      const { observation } = await readCurrent(write.input);
      setUnknownWrite({ ...write, observation });
    } catch (failure) {
      const missing = failure instanceof ProblemError && [404, 410].includes(failure.status);
      setError(new Error(missing ? '当前已找不到任务。原请求的结果仍待核实。' : '暂时无法读取当前任务。', {
        cause: failure,
      }));
    } finally {
      readInFlight.current = false;
      setReading(false);
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (disconnected || (unknownWrite && !observation) || !draft || !dirty || !canEdit || inFlight.current) return;
    const input: Record<string, unknown> = {};
    for (const [name] of fields) {
      const value = draft.changes[name];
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
    let sent = false;
    try {
      if (unknownWrite) {
        const latest = await readCurrent(checked.data);
        setUnknownWrite({ input: checked.data, observation: latest.observation });
        if (latest.observation.matches) return;
        if (!latest.current.allowedActions.includes('UPDATE_DETAILS') || fields.some(([name, field]) =>
          checked.data[name] !== undefined && latest.current.lockedFields.includes(field)
          && taskValue(latest.current, name) !== checked.data[name])) {
          setError(new Error('当前任务已不允许保存这些字段。修改已保留。'));
          return;
        }
      } else {
        await checkEditorPlanningSpace(space);
      }
      // 路由退出时仍保留可能已经发出的请求及其输入。
      const writing = { input: checked.data };
      const savedEditor = { open, draft, focus: selection.current };
      drafts.set(draftKey, { ...savedEditor, unknownWrite: writing });
      sent = true;
      try {
        await updateTaskDetails(task.taskId, checked.data, { 'Idempotency-Key': crypto.randomUUID() });
      } catch (failure) {
        if (!isUncertainWrite(failure)) drafts.set(draftKey, { ...savedEditor, unknownWrite });
        throw failure;
      }
      drafts.delete(draftKey);
      setUnknownWrite(undefined);
      setDraft(undefined);
      setOpen(false);
      await refresh();
    } catch (failure) {
      if (sent && isUncertainWrite(failure)) {
        const write = { input: checked.data };
        setUnknownWrite(write);
        await readBack(write);
      } else if (failure instanceof ProblemError && failure.writeOutcome === 'NOT_EXECUTED') {
        setError(new Error('请求未通过服务校验，写入未执行。修改已保留。', { cause: failure }));
      } else {
        setError(failure);
      }
      if (failure instanceof ProblemError && ['FIELD_LOCKED', 'INVALID_STATUS_TRANSITION']
        .includes(failure.problem.code)) await refresh();
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  function renderField([name, field, label]: typeof fields[number]) {
    if (!draft) return null;
    const value = draft.changes[name] ?? fieldValue(task, name);
    const unavailable = (!!unknownWrite && (!observation || observation.matches)) || !canEdit || locked(field);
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
          {attributions.length > 1 && <section aria-labelledby={formId + 'shared-impact'} className="task-edit-shared-impact">
            <p id={formId + 'shared-impact'}>修改此共享任务会反映到以下目标</p>
            <ul aria-labelledby={formId + 'shared-impact'}>
              {attributions.map(({ goal, phase, milestone }) => <li key={goal.id}>
                {[goal.name, phase?.name, milestone?.name].filter(Boolean).join(' / ')}
              </li>)}
            </ul>
          </section>}
          <fieldset disabled={saving}>
            {section === 'execution' ? detailsGroups.map(({ title, initiallyOpen, fields }) => (
              <details key={title} open={initiallyOpen}>
                <summary>{title} <ChevronDown size={16} aria-hidden="true" /></summary>
                <div className="task-edit-fields">{fields.map(renderField)}</div>
              </details>
            )) : attributeFields.map(renderField)}
          </fieldset>
          {error != null && <Feedback error={error} />}
          {unknownWrite && <Feedback>
            {observation?.matches ? <p>当前字段已符合本次修改。仅凭当前值无法确认原请求。</p>
              : <p>写入结果待核实。原请求可能已执行，再次保存可能覆盖后续修改。</p>}
            {observation && <p className="wrap-anywhere">最新任务中的{observation.facts
              .map(({ label, value }) => label + '为「' + value + '」').join('，')}。</p>}
          </Feedback>}
          {unknownWrite && !observation && <button className="button" type="button" disabled={reading || disconnected}
            onClick={() => void readBack(unknownWrite)}>{reading ? '正在读取…' : '读取最新结果'}</button>}
        </div>
        <footer>
          <button type="button" className="button-secondary" disabled={saving || reading}
            onClick={() => {
              if (dirty) setConfirmLeave(true);
              else closeEditor();
            }}>{observation?.matches ? '关闭' : '取消'}</button>
          {!observation?.matches && <button type="submit" className="button-primary"
            disabled={disconnected || (!!unknownWrite && !observation) || !dirty || !canEdit || saving || reading}>
            {saving ? '保存中…' : unknownWrite ? '保存为新请求' : '保存'}
          </button>}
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
