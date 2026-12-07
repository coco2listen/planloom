import { ChevronDown, Pencil, X } from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { DesignAlert } from '../../../components/common/DesignFeedback';
import { Feedback } from '../../../components/common/Feedback';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { readEditorSelection, restoreEditorSelection, type EditorSelection } from '../../../lib/editorDraft';
import { useServiceUnavailable } from '../../../app/service-health';
import { ProblemError } from '../../../lib/http';
import { priorities, type Priority } from '../../goal/types/goal';
import { useListActivityTags } from '../../schedule/api/schedule';
import { taskDetailsSchema, updateTaskDetails, type TaskDetailsInput } from '../api/tasks';
import { TaskPhaseField } from './TaskPhaseField';
import type { TaskDetail, TaskField, TaskView } from '../types/task';

const detailsGroups = [
  { title: '完成标准与范围', initiallyOpen: true, fields: [['completionCriteria', 'COMPLETION_CRITERIA', '完成标准'], ['executionScope', 'EXECUTION_SCOPE', '范围']] },
  { title: '外部等待', initiallyOpen: false, fields: [['waitingFor', 'WAITING_FOR', '外部等待']] },
  { title: '资料与步骤', initiallyOpen: false, fields: [['materials', 'MATERIALS', '资料与出处'], ['steps', 'STEPS', '步骤']] },
] as const;
type DetailField = (typeof detailsGroups)[number]['fields'][number];
const detailsFields = detailsGroups.flatMap<DetailField>(g => g.fields);
const attributeFields = [
  ['name', 'NAME', '名称'], ['activityTagId', 'ACTIVITY_TAG', '类型'], ['priority', 'PRIORITY', '优先级'],
  ['description', 'DESCRIPTION', '说明'], ['dueDate', 'DUE_DATE', '期限'], ['estimatedMinutes', 'ESTIMATED_MINUTES', '预计耗时（分钟）'], ['needsReview', 'NEEDS_REVIEW', '需要复习'],
] as const;

type Field = keyof TaskDetailsInput;
const drafts = new Map<string, { open: boolean; draft: Partial<Record<Field, string>>; focus?: EditorSelection }>();
const fieldValue = (task: TaskView, name: Field) => String((name === 'activityTagId' ? task.activityTag?.activityTagId : task[name]) ?? '');

type Props = { task: TaskView; section: 'execution' | 'attributes'; standalone?: boolean; refresh: () => Promise<unknown>; attribution?: TaskDetail['attributions'][number] };

export function TaskEditDialog(props: Props) {
  const draftKey = JSON.stringify([props.task.taskId, props.section]);
  return <TaskEditor {...props} key={draftKey} draftKey={draftKey} />;
}

function TaskEditor({ task, section, standalone, refresh, attribution, draftKey }: Props & { draftKey: string }) {
  const formId = useId(), form = useRef<HTMLFormElement>(null), fields = section === 'execution' ? detailsFields : attributeFields;
  const title = section === 'execution' ? '编辑执行详情' : '编辑任务属性';
  const [saved] = useState(() => drafts.get(draftKey));
  const [open, setOpen] = useState(saved?.open ?? false), [draft, setDraft] = useState(saved?.draft), [confirmLeave, setConfirmLeave] = useState(false);
  const [error, setError] = useState<unknown>(), [saving, setSaving] = useState(false);
  const selection = useRef(saved?.focus), restoreSelection = useRef(saved?.open ? saved.focus : undefined), inFlight = useRef(false), trigger = useRef<HTMLButtonElement>(null);
  const disconnected = useServiceUnavailable(), tags = useListActivityTags({ category: 'TASK' });
  const tagItems = tags.data?.data.data.items ?? [];
  const locked = (f: TaskField) => task.lockedFields.includes(f), dirty = Object.keys(draft ?? {}).length > 0;
  const canEdit = task.allowedActions.includes('UPDATE_DETAILS') && fields.some(([, f]) => !locked(f));

  useLayoutEffect(() => {
    if (draft && dirty) drafts.set(draftKey, { open, draft, focus: selection.current }); else drafts.delete(draftKey);
  }, [dirty, draft, draftKey, open]);

  if (!canEdit && !open && !dirty) return null;

  const revealField = (name: string) => { const el = document.getElementById(formId + name); const g = el?.closest('details'); if (g) g.open = true; return el; };
  const rememberSelection = (target: EventTarget) => {
    const next = readEditorSelection(target);
    if (next) selection.current = next;
    const prev = drafts.get(draftKey); if (prev) prev.focus = selection.current;
  };
  const closeEditor = () => { if (!inFlight.current) { if (dirty) setConfirmLeave(true); else setOpen(false); } };
  const discard = () => { drafts.delete(draftKey); setConfirmLeave(false); setDraft(undefined); setOpen(false); };
  const change = (name: Field, value: string) => setDraft(cur => {
    const next = { ...cur }; if (value === fieldValue(task, name)) delete next[name]; else next[name] = value; return next;
  });

  async function save(e: FormEvent) {
    e.preventDefault();
    if (disconnected || !draft || !dirty || !canEdit || inFlight.current) return;
    const input: Record<string, unknown> = {};
    for (const [name] of fields) {
      const v = draft[name];
      if (v === undefined) continue;
      input[name] = name === 'estimatedMinutes' ? (v === '' ? null : Number(v)) : name === 'needsReview' ? v === 'true' : (v === '' && name !== 'name' ? null : v);
    }
    if (section === 'attributes' && draft.phaseId !== undefined) input.phaseId = draft.phaseId || null;
    const checked = taskDetailsSchema.safeParse(input);
    if (!checked.success) {
      setError(new Error('请检查编辑字段。'));
      const f = checked.error.issues[0]?.path[0]; if (typeof f === 'string') revealField(f)?.focus();
      return;
    }
    inFlight.current = true; setSaving(true); setError(undefined);
    try {
      await updateTaskDetails(task.taskId, checked.data);
      drafts.delete(draftKey); setDraft(undefined); setOpen(false); await refresh();
    } catch (failure) {
      setError(failure);
      if (failure instanceof ProblemError && (failure.problem.code === 'FIELD_LOCKED' || failure.problem.code === 'INVALID_STATUS_TRANSITION')) await refresh();
    } finally { inFlight.current = false; setSaving(false); }
  }

  function renderField([name, field, label]: typeof fields[number]) {
    if (!draft) return null;
    const value = draft[name] ?? fieldValue(task, name), unavailable = !canEdit || locked(field), id = formId + name;
    return <div className={`grid content-start gap-1.5 min-w-0 ${section === 'attributes' && (name === 'name' || name === 'description') ? 'col-span-full' : ''}`} key={name}>
      <label htmlFor={id}>{label}</label>
      {name === 'activityTagId' ? <select id={id} className="min-w-0 max-w-full" value={value} disabled={unavailable} onChange={e => change(name, e.target.value)}>
        <option value="" disabled>未设置</option>
        {task.activityTag && !tagItems.some(t => t.activityTagId === task.activityTag?.activityTagId) && <option value={task.activityTag.activityTagId}>{task.activityTag.name}</option>}
        {tagItems.map(t => <option key={t.activityTagId} value={t.activityTagId}>{t.name}</option>)}
      </select> : name === 'priority' ? <select id={id} className="min-w-0 max-w-full" value={value as Priority} disabled={unavailable} onChange={e => change(name, e.target.value)}>
        {Object.entries(priorities).map(([k, text]) => <option key={k} value={k}>{text}</option>)}
      </select> : name === 'needsReview' ? <select id={id} className="min-w-0 max-w-full" value={value} disabled={unavailable} onChange={e => change(name, e.target.value)}>
        <option value="false">否</option><option value="true">是</option>
      </select> : section === 'execution' || name === 'description' ? <textarea id={id} data-edit-field={name} rows={3} maxLength={name === 'waitingFor' ? 2000 : 4000} value={value} disabled={unavailable}
        className="w-full min-w-0 max-w-full min-h-[76px] resize-y border border-[#858d85] rounded-[7px] bg-[#fdfdfb] px-2.5 py-2 focus-visible:outline-2 focus-visible:outline-[#655181] focus-visible:outline-offset-1"
        onChange={e => change(name, e.target.value)} />
        : <input id={id} data-edit-field={name} className="form-input min-w-0 max-w-full" type={name === 'dueDate' ? 'date' : name === 'estimatedMinutes' ? 'number' : 'text'}
          min={name === 'estimatedMinutes' ? 1 : undefined} maxLength={name === 'name' ? 200 : undefined} required={name === 'name'} value={value} disabled={unavailable} onChange={e => change(name, e.target.value)} />}
    </div>;
  }

  return <Dialog open={open} onOpenChange={next => { if (!inFlight.current) { if (next && !dirty) { setDraft({}); setError(undefined); } setOpen(next); } }}>
    <DialogTrigger asChild>
      <button type="button" className="button task-detail-edit" title={title} aria-label={dirty ? `${title}（有未保存的修改）` : title} ref={trigger}>
        <Pencil size={13} aria-hidden="true" />{standalone ? title : '编辑'}
      </button>
    </DialogTrigger>
    <DialogContent className="flex flex-col w-[min(34.375rem,calc(100%-2rem))] max-h-[calc(100dvh-2rem)] overflow-hidden p-5 text-[var(--text-sm)] max-[460px]:p-3.5" data-section={section}
      aria-describedby={undefined} showCloseButton={false}
      onPointerDownOutside={e => { e.preventDefault(); const p = e.detail.originalEvent; if (p.button === 0 && !p.ctrlKey && !confirmLeave) closeEditor(); }}
      onInteractOutside={e => e.preventDefault()}
      onEscapeKeyDown={e => { e.preventDefault(); if (!confirmLeave) closeEditor(); }}
      onOpenAutoFocus={e => { const f = restoreSelection.current; restoreSelection.current = undefined; if (f) { revealField(f.field); if (restoreEditorSelection(formId, f)) e.preventDefault(); } }}
      onCloseAutoFocus={e => { e.preventDefault(); trigger.current?.focus({ preventScroll: true }); }}>
      <header className="flex items-center justify-between gap-3">
        <DialogTitle className="!mb-0">{title}</DialogTitle>
        <button type="button" className="inline-grid place-items-center w-9 h-9 rounded-[var(--radius-md)] hover:bg-[var(--color-secondary)]" aria-label="关闭" disabled={saving} onClick={closeEditor}><X size={16} aria-hidden="true" /></button>
      </header>
      {draft && <form ref={form} className="flex flex-col min-h-0" onSubmit={e => void save(e)} onFocus={e => rememberSelection(e.target)} onSelect={e => rememberSelection(e.target)}>
        <div className="overflow-auto min-h-0 overscroll-contain p-[3px] -mx-[3px]">
          <fieldset className={`grid mt-2 mb-1 ${section === 'execution' ? 'grid-cols-1 gap-2.5' : 'grid-cols-1 min-[461px]:grid-cols-2 gap-3'}`} disabled={saving}>
            {section === 'execution' ? detailsGroups.map(({ title: gt, initiallyOpen, fields: gf }) => (
              <details key={gt} open={initiallyOpen} className="group min-w-0 border border-[var(--color-border)] rounded-[var(--radius-md)]">
                <summary className="flex items-center justify-between gap-2 px-3 py-2 cursor-pointer font-semibold list-none [&::-webkit-details-marker]:hidden">{gt} <ChevronDown size={16} className="group-open:rotate-180" aria-hidden="true" /></summary>
                <div className="grid gap-2 min-w-0 px-3 pb-3">{gf.map(renderField)}</div>
              </details>
            )) : <>{attributeFields.map(renderField)}<TaskPhaseField current={attribution} value={draft.phaseId ?? task.phaseId ?? ''} onChange={v => change('phaseId', v)} /></>}
          </fieldset>
          <Feedback error={error} />
        </div>
        <footer className="flex flex-wrap justify-end items-center gap-2 pt-3 mt-2 border-t border-[var(--color-border)]">
          <button type="button" className="button-secondary min-h-9" disabled={saving} onClick={() => dirty ? setConfirmLeave(true) : closeEditor()}>取消</button>
          <button type="submit" className="button-primary min-h-9" disabled={disconnected || !dirty || !canEdit || saving}>{saving ? '保存中…' : '保存'}</button>
        </footer>
      </form>}
      {confirmLeave && <DesignAlert title="放弃未保存的修改？" action="放弃修改" confirm={discard} danger cancel="继续编辑" onCancel={() => setConfirmLeave(false)}
        fallbackFocus={() => { if (!(selection.current && restoreEditorSelection(formId, selection.current))) form.current?.querySelector<HTMLButtonElement>('footer button')?.focus(); }}>{title}</DesignAlert>}
    </DialogContent>
  </Dialog>;
}
