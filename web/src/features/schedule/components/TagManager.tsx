import { Link } from '@tanstack/react-router';
import { useLayoutEffect, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { queryClient } from '../../../app/providers';
import type { ApiResponse, Problem } from '../../../types/api';
import { useMutation } from '@tanstack/react-query';
import { createActivityTag, disableActivityTag, enableActivityTag, schedulePageQueryKey, updateActivityTag } from '../api/schedule';
import type { ActivityTagVO, ColorKey, CreateActivityTagDTO, SchedulePageVO, UpdateActivityTagDTO } from '../types/schedule';
import { createActivityTagSchema, updateActivityTagSchema, activityTagNameMax } from '../api/validation';
import { ContractFormFeedback } from '../../../components/common/ContractFormFeedback';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Label } from '../../../components/ui/label';
import { Dialog } from '../../../components/common/Dialog';
import { Feedback } from '../../../components/common/Feedback';
import { ProblemError } from '../../../lib/http';
import { colors, scheduleTagTone } from './schedulePresentation';
import { day, gridTime, offsetFromBoundary, type GridCell } from './templateGrid';
import type { GridLocation } from './scheduleCellDraft';

type TagAction = { kind: 'create'; data: CreateActivityTagDTO } | { kind: 'update'; tagId: string; data: UpdateActivityTagDTO } | { kind: 'disable' | 'enable'; tagId: string };
const tagActionId = (id: string, action: 'edit' | 'disable' | 'enable') => `schedule-tag-${id}-${action}`;

export function TagManager({ open, close, onClosed, restoreFocus, reload, page, cells, boundary, locate, suspended }: {
  suspended: boolean; open: boolean; close: () => void; onClosed: () => void; restoreFocus: () => boolean;
  reload: () => Promise<SchedulePageVO>; page: SchedulePageVO; cells: GridCell[]; boundary: number; locate: (l: GridLocation) => void;
}) {
  const tags = page.activityTags, locating = useRef(false), createBtn = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => { if (open) locating.current = false; }, [open]);
  const [edit, setEdit] = useState<ActivityTagVO | 'create'>(), [action, setAction] = useState<{ kind: 'disable' | 'enable'; tag: ActivityTagVO }>(), [submitted, setSubmitted] = useState<TagAction>();

  const focusAfterEdit = (id?: string) => window.requestAnimationFrame(() => {
    const active = document.activeElement;
    if (active === document.body || active?.matches('.schedule-tags-dialog[role="dialog"]')) (id ? document.getElementById(id) : createBtn.current)?.focus({ preventScroll: true });
  });

  const save = useMutation({
    scope: { id: 'schedule-activity-tags' },
    mutationFn: async (c: TagAction) => c.kind === 'create' ? createActivityTag(c.data)
      : c.kind === 'update' ? updateActivityTag(c.tagId, updateActivityTagSchema.parse(c.data))
      : c.kind === 'disable' ? disableActivityTag(c.tagId) : enableActivityTag(c.tagId),
    onSuccess: (res, c) => {
      setEdit(undefined); setAction(undefined);
      const saved = res.data.data;
      queryClient.setQueryData<ApiResponse<SchedulePageVO>>(schedulePageQueryKey(), cached => {
        if (!cached) return cached;
        const d = cached.data.data, exists = d.activityTags.some(t => t.activityTagId === saved.activityTagId);
        return { ...cached, data: { ...cached.data, data: { ...d, activityTags: exists ? d.activityTags.map(t => t.activityTagId === saved.activityTagId ? saved : t) : [...d.activityTags, saved] } } };
      });
      void queryClient.invalidateQueries({ queryKey: ['/api/activity-tags'] });
      void reload().catch(() => {});
      focusAfterEdit(tagActionId(saved.activityTagId, c.kind === 'disable' ? 'enable' : c.kind === 'enable' ? 'disable' : 'edit'));
    },
  });

  const problem: Problem | undefined = save.error instanceof ProblemError ? save.error.problem : undefined;
  const blocked = problem?.activityTagReferences;
  const mutate = (c: TagAction) => { if (!suspended) { setSubmitted(c); save.mutate(c); } };
  const updateForm = (val: ActivityTagVO | 'create' | undefined) => {
    if (!val && (edit || action)) focusAfterEdit(edit && edit !== 'create' ? tagActionId(edit.activityTagId, 'edit') : action ? tagActionId(action.tag.activityTagId, action.kind) : undefined);
    setEdit(val); setAction(undefined); save.reset();
  };

  const groups = [
    { name: '任务类', tags: tags.filter(t => !t.disabledAt && t.category === 'TASK') },
    { name: '生活类', tags: tags.filter(t => !t.disabledAt && t.category === 'LIFE') },
    { name: '已停用', tags: tags.filter(t => t.disabledAt) },
  ];

  return <Dialog title="活动标签" open={open} close={close} onClosed={onClosed} busy={save.isPending} restoreFocus={() => !locating.current && restoreFocus()} design className="schedule-tags-dialog">
    <fieldset disabled={suspended || save.isPending} className="schedule-tag-list">
      <div className="row between">
        <span className="schedule-muted">{tags.filter(t => !t.disabledAt).length} 个启用</span>
        <Button ref={createBtn} variant="outline" size="sm" onClick={() => updateForm('create')}>新建活动标签</Button>
      </div>
      {edit === 'create' && <TagForm value="create" tags={tags} cancel={() => updateForm(undefined)} submit={mutate} />}
      {save.isError && submitted?.kind === 'create' && <Feedback error={save.error} />}
      {groups.filter(g => g.tags.length).map(group => <section key={group.name} aria-label={group.name}>
        <h3 className="schedule-muted">{group.name}</h3>
        {group.tags.map(tag => {
          const tagError = save.isError && submitted?.kind !== 'create' && submitted?.tagId === tag.activityTagId;
          return <div key={tag.activityTagId} className="schedule-tag-item">
            <div className="row between schedule-tag-line">
              <span className="schedule-tag-name" style={scheduleTagTone(tag)}>{tag.name}</span>
              <div className="row">
                {tag.allowedActions.includes('UPDATE') && (!tag.builtinCode || tag.category === 'LIFE') &&
                  <Button id={tagActionId(tag.activityTagId, 'edit')} variant="ghost" size="sm" aria-label={`编辑${tag.name}`} onClick={() => updateForm(tag)}>编辑</Button>}
                {(['disable', 'enable'] as const).filter(k => tag.allowedActions.includes(k === 'disable' ? 'DISABLE' : 'ENABLE')).map(k => (
                  <Button key={k} id={tagActionId(tag.activityTagId, k)} variant="ghost" size="sm" onClick={() => { updateForm(undefined); setAction({ kind: k, tag }); }}
                    aria-label={`${k === 'disable' ? '停用' : '恢复启用'}${tag.name}`}>{k === 'disable' ? '停用' : '恢复'}</Button>
                ))}
              </div>
            </div>
            {edit && edit !== 'create' && edit.activityTagId === tag.activityTagId && <TagForm key={tag.activityTagId} value={edit} tags={tags} cancel={() => updateForm(undefined)} submit={mutate} />}
            {tagError && !blocked && <Feedback error={save.error} />}
            {action?.tag.activityTagId === tag.activityTagId && (!tagError || !blocked) && (
              <section className="schedule-tag-inline" aria-label="确认标签操作">
                <strong>{action.kind === 'disable' ? '停用' : '恢复启用'}「{tag.name}」？</strong>
                <div className="row justify-end">
                  <Button variant="ghost" size="sm" onClick={() => updateForm(undefined)}>取消</Button>
                  <Button variant={action.kind === 'disable' ? 'destructive' : 'default'} size="sm" onClick={() => mutate({ kind: action.kind, tagId: tag.activityTagId })}>
                    {action.kind === 'disable' ? '确认停用' : '确认恢复启用'}
                  </Button>
                </div>
              </section>
            )}
            {tagError && blocked && <TagReferences tag={tag} problem={blocked} template={page.template} cells={cells} boundary={boundary} locate={l => { locating.current = true; locate(l); }} />}
          </div>;
        })}
      </section>)}
    </fieldset>
    <div className="row justify-end"><Button onClick={close} disabled={save.isPending}>完成</Button></div>
  </Dialog>;
}

function TagReferences({ tag, problem, template, cells, boundary, locate }: {
  tag: ActivityTagVO; problem: NonNullable<Problem['activityTagReferences']>; template: SchedulePageVO['template']; cells: GridCell[]; boundary: number; locate: (l: GridLocation) => void;
}) {
  const refs = (template?.baseSlots ?? []).filter(s => s.activityTag.activityTagId === tag.activityTagId).map(s => {
    const start = offsetFromBoundary(s.startTime, boundary), end = offsetFromBoundary(s.endTime, boundary) || day;
    const cell = cells.find(c => c.start <= start && start < c.end);
    return { start, end, location: cell && { start: cell.start } };
  });
  return <div className="schedule-tag-references">
    <p role="alert">「{tag.name}」仍被作息引用，请先处理这些引用后再停用。</p>
    {refs.map(({ start, end, location }) => <div className="row between" key={start}>
      <span>基础模板 · {gridTime(start, boundary)}–{gridTime(end, boundary)}</span>
      {location && <Button variant="ghost" size="sm" onClick={() => locate(location)}>定位</Button>}
    </div>)}
    {!refs.length && problem.templateSlotCount > 0 && <p>基础模板仍有引用，请重新读取作息后查看。</p>}
    {problem.exceptionDates.map(date => <div className="row between" key={date}><span>作息例外 · {date}</span><Link to="/day/$date" params={{ date }}>打开日计划</Link></div>)}
  </div>;
}

function TagForm({ value, tags, cancel, submit }: { value: ActivityTagVO | 'create'; tags: ActivityTagVO[]; cancel: () => void; submit: (c: TagAction) => void }) {
  const original = value === 'create' ? undefined : value, colorKeys = Object.keys(colors) as ColorKey[];
  const leastUsed = [...colorKeys].sort((l, r) => tags.filter(t => t.colorKey === l).length - tags.filter(t => t.colorKey === r).length)[0];
  const form = useForm<Required<CreateActivityTagDTO>>({
    resolver: zodResolver(createActivityTagSchema.required()),
    defaultValues: { name: original?.name ?? '', category: original?.category ?? 'LIFE', colorKey: original?.colorKey ?? leastUsed, includeInPlan: original?.includeInPlan ?? false },
  });
  const { name, category } = form.watch();
  return <form className="schedule-tag-inline stack" noValidate onSubmit={form.handleSubmit(({ name, category, colorKey, includeInPlan }) => {
    if (original) {
      const data: UpdateActivityTagDTO = {};
      if (!original.builtinCode && name !== original.name) data.name = name;
      if (!original.builtinCode && colorKey !== original.colorKey) data.colorKey = colorKey;
      if (category === 'LIFE' && includeInPlan !== original.includeInPlan) data.includeInPlan = includeInPlan;
      if (Object.keys(data).length > 0) submit({ kind: 'update', tagId: original.activityTagId, data });
    } else submit({ kind: 'create', data: { name, category, colorKey, ...(category === 'LIFE' ? { includeInPlan } : {}) } });
  })}>
    <Label><span>名称</span><Input required disabled={!!original?.builtinCode} maxLength={activityTagNameMax} aria-invalid={!!form.formState.errors.name} {...form.register('name', { setValueAs: (v: string) => v.trim() })} /></Label>
    <Label><span>类别</span><select {...form.register('category')} disabled={!!original}><option value="LIFE">生活类</option><option value="TASK">任务类</option></select></Label>
    <Label><span>颜色</span><select {...form.register('colorKey')} disabled={!!original?.builtinCode}>{colorKeys.map(k => <option key={k} value={k}>{colors[k]}</option>)}</select></Label>
    {category === 'LIFE' && <label className="row"><input type="checkbox" {...form.register('includeInPlan')} />纳入计划与记录</label>}
    <ContractFormFeedback errors={form.formState.errors} labels={{ name: '名称', category: '类别', colorKey: '颜色' }} />
    <div className="row justify-end"><Button type="button" variant="outline" onClick={cancel}>取消</Button><Button type="submit" disabled={!name.trim()}>{original ? '保存标签' : '新建'}</Button></div>
  </form>;
}
