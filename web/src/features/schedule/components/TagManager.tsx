import { Link } from '@tanstack/react-router';
import { useLayoutEffect, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { getWorkspaceAdmission } from '../../../app/workspace-admission';
import { queryClient } from '../../../app/providers';
import type { ApiResponse } from '../../../types/api';
import { useMutation } from '@tanstack/react-query';
import {
  createActivityTag, disableActivityTag, enableActivityTag, listActivityTags, schedulePageQueryKey, updateActivityTag,
} from '../api/schedule';
import type {
  ActivityTagVO, ColorKey, CreateActivityTagDTO, SchedulePageVO, UpdateActivityTagDTO,
} from '../types/schedule';
import { createActivityTagSchema, updateActivityTagSchema, activityTagNameMax } from '../api/validation';
import { ContractFormFeedback } from '../../../components/common/ContractFormFeedback';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Label } from '../../../components/ui/label';
import { Dialog } from '../../../components/common/Dialog';
import { Feedback } from '../../../components/common/Feedback';
import { ProblemError } from '../../../lib/http';
import type { Problem } from '../../../types/api';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { colors, scheduleTagTone, weekdays } from './schedulePresentation';
import { day, gridTime, offsetFromBoundary, type TemplateGrid } from './templateGrid';
import type { GridLocation } from './scheduleCellDraft';

type TagAction =
  | { kind: 'create'; data: CreateActivityTagDTO }
  | { kind: 'update'; tagId: string; data: UpdateActivityTagDTO }
  | { kind: 'disable' | 'enable'; tagId: string; data: { baseVersion: number } };

const tagActionId = (id: string, action: 'edit' | 'disable' | 'enable') => 'schedule-tag-' + id + '-' + action;

export function TagManager({ open, close, onClosed, restoreFocus, reload, page, grid, boundary, locate, suspended }: {
  suspended: boolean;
  open: boolean;
  close: () => void;
  onClosed: () => void;
  restoreFocus: () => boolean;
  reload: () => Promise<SchedulePageVO>;
  page: SchedulePageVO;
  grid: TemplateGrid;
  boundary: number;
  locate: (location: GridLocation) => void;
}) {
  const tags = page.activityTags;
  const locating = useRef(false);
  useLayoutEffect(() => {
    if (open) locating.current = false;
  }, [open]);
  const createButton = useRef<HTMLButtonElement>(null);
  const [edit, setEdit] = useState<ActivityTagVO | 'create'>();
  const [action, setAction] = useState<{ kind: 'disable' | 'enable'; tag: ActivityTagVO }>();
  const [submitted, setSubmitted] = useState<TagAction>();
  const workspace = useRef(getWorkspaceAdmission().workspace?.path);
  const [evidence, setEvidence] = useState<{ text: string; canSave: boolean; current?: ActivityTagVO }>();
  const recovery = useWriteReadBack(async () => {
    if (!submitted) return;
    if (!workspace.current || workspace.current !== getWorkspaceAdmission().workspace?.path) throw new Error('请切回原规划空间。');
    const { items } = (await listActivityTags({ includeDisabled: true })).data.data;
    if (workspace.current !== getWorkspaceAdmission().workspace?.path) throw new Error('请切回原规划空间。');
    const result = isUncertainWrite(save.error) ? '原请求结果仍待核实。' : '已读回当前版本。';
    if (submitted.kind === 'create') {
      const candidate = items.find(item => item.name === submitted.data.name);
      setEvidence({ text: candidate ? `已读到同名标签「${candidate.name}」。${result}`
        : `目前未读到同名标签。${result}`, canSave: !candidate });
    } else {
      const current = items.find(item => item.activityTagId === submitted.tagId);
      const matches = current && (submitted.kind === 'update'
        ? Object.entries(submitted.data).every(([key, value]) => key === 'baseVersion' || Reflect.get(current, key) === value)
        : Boolean(current.disabledAt) === (submitted.kind === 'disable'));
      const canSave = Boolean(current?.allowedActions.includes(
        submitted.kind === 'update' ? 'UPDATE' : submitted.kind === 'disable' ? 'DISABLE' : 'ENABLE')) && !matches;
      setEvidence({ text: current ? `当前标签为「${current.name}」· ${current.disabledAt ? '已停用' : '已启用'}。${result}`
        : `目前未读到此标签。${result}`, canSave, current });
    }
    save.reset();
    void reload().catch(() => {});
  });
  const save = useMutation({
    mutationFn: async (change: TagAction) => {
      switch (change.kind) {
        case 'create': return createActivityTag(change.data);
        case 'update': return updateActivityTag(change.tagId, updateActivityTagSchema.parse(change.data));
        case 'disable': return disableActivityTag(change.tagId, change.data);
        case 'enable': return enableActivityTag(change.tagId, change.data);
      }
    },
    onSuccess: (response, change) => {
      setEdit(undefined);
      setAction(undefined);
      setEvidence(undefined);
      const saved = response.data.data;
      queryClient.setQueryData<ApiResponse<SchedulePageVO>>(schedulePageQueryKey(), cached => {
        if (!cached) return cached;
        const data = cached.data.data;
        const exists = data.activityTags.some(tag => tag.activityTagId === saved.activityTagId);
        const activityTags = exists ? data.activityTags.map(tag =>
          tag.activityTagId === saved.activityTagId && tag.version <= saved.version ? saved : tag)
          : [...data.activityTags, saved];
        return { ...cached, data: { ...cached.data, data: { ...data, activityTags } } };
      });
      void queryClient.invalidateQueries({ queryKey: ['/api/activity-tags'] });
      void reload().catch(() => {});
      focusAfterEdit(tagActionId(saved.activityTagId, change.kind === 'disable' ? 'enable' : change.kind === 'enable' ? 'disable' : 'edit'));
    },
    onError: recovery.requireFor,
  });
  const uncertain = isUncertainWrite(save.error);
  const problem: Problem | undefined = save.error instanceof ProblemError ? save.error.problem : undefined;
  const blocked = problem?.activityTagReferences;
  const needsRead = uncertain || problem?.code === 'VERSION_CONFLICT';
  function mutate(change: TagAction) {
    if (suspended || needsRead || evidence?.canSave === false) return;
    setSubmitted(change);
    setEvidence(undefined);
    if (change.kind !== 'create' && evidence?.current?.activityTagId === change.tagId) {
      save.mutate({ ...change, data: { ...change.data, baseVersion: evidence.current.version } });
    } else save.mutate(change);
  }
  function focusAfterEdit(id?: string) {
    window.requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active !== document.body && !active?.matches('.schedule-tags-dialog[role="dialog"]')) return;
      const target = id ? document.getElementById(id) : null;
      (target ?? createButton.current)?.focus({ preventScroll: true });
    });
  }
  function updateForm(value: ActivityTagVO | 'create' | undefined) {
    if (!value && (edit || action)) {
      focusAfterEdit(edit && edit !== 'create' ? tagActionId(edit.activityTagId, 'edit')
        : action ? tagActionId(action.tag.activityTagId, action.kind) : undefined);
    }
    setEdit(value);
    setEvidence(undefined);
    setAction(undefined);
    save.reset();
  }

  const groups = [
    { name: '任务类', tags: tags.filter(tag => !tag.disabledAt && tag.category === 'TASK') },
    { name: '生活类', tags: tags.filter(tag => !tag.disabledAt && tag.category === 'LIFE') },
    { name: '已停用', tags: tags.filter(tag => tag.disabledAt) },
  ];

  return <Dialog title="活动标签" open={open} close={close} onClosed={onClosed} busy={save.isPending || recovery.reading}
    restoreFocus={() => !locating.current && restoreFocus()} design className="schedule-tags-dialog">
    <fieldset disabled={suspended || save.isPending || needsRead || evidence?.canSave === false} className="schedule-tag-list">
      <div className="row between">
        <span className="schedule-muted">{tags.filter(tag => !tag.disabledAt).length} 个启用</span>
        <Button ref={createButton} variant="outline" size="sm" onClick={() => updateForm('create')}>新建活动标签</Button>
      </div>
      {edit === 'create' && <TagForm value="create" tags={tags} cancel={() => updateForm(undefined)} submit={mutate} />}
      {save.isError && submitted?.kind === 'create' && <Feedback error={save.error} />}
      {groups.filter(group => group.tags.length).map(group => <section key={group.name} aria-label={group.name}>
        <h3 className="schedule-muted">{group.name}</h3>
        {group.tags.map(tag => {
          const tagError = save.isError && submitted?.kind !== 'create' && submitted?.tagId === tag.activityTagId;
          return <div key={tag.activityTagId} className="schedule-tag-item">
            <div className="row between schedule-tag-line">
              <span className="schedule-tag-name" style={scheduleTagTone(tag)}>{tag.name}</span>
              <div className="row">
                {tag.allowedActions.includes('UPDATE') && (!tag.builtinCode || tag.category === 'LIFE') &&
                  <Button id={tagActionId(tag.activityTagId, 'edit')} variant="ghost" size="sm" aria-label={`编辑${tag.name}`} onClick={() => updateForm(tag)}>编辑</Button>}
                {(['disable', 'enable'] as const).filter(kind => tag.allowedActions.includes(kind === 'disable' ? 'DISABLE' : 'ENABLE'))
                  .map(kind => <Button key={kind} id={tagActionId(tag.activityTagId, kind)} variant="ghost" size="sm"
                    onClick={() => { updateForm(undefined); setAction({ kind, tag }); }}
                    aria-label={(kind === 'disable' ? '停用' : '恢复启用') + tag.name}>{kind === 'disable' ? '停用' : '恢复'}</Button>)}
              </div>
            </div>
            {edit && edit !== 'create' && edit.activityTagId === tag.activityTagId &&
              <TagForm key={tag.activityTagId} value={edit} tags={tags} cancel={() => updateForm(undefined)} submit={mutate} />}
            {tagError && !blocked && <Feedback error={save.error} />}
            {action?.tag.activityTagId === tag.activityTagId && (!tagError || !blocked) &&
              <section className="schedule-tag-inline" aria-label="确认标签操作">
                <strong>{action.kind === 'disable' ? '停用' : '恢复启用'}「{tag.name}」？</strong>
                <div className="row justify-end">
                  <Button variant="ghost" size="sm" onClick={() => updateForm(undefined)}>取消</Button>
                  <Button variant={action.kind === 'disable' ? 'destructive' : 'default'} size="sm"
                    onClick={() => mutate({ kind: action.kind, tagId: tag.activityTagId, data: { baseVersion: tag.version } })}>
                    {action.kind === 'disable' ? '确认停用' : '确认恢复启用'}
                  </Button>
                </div>
              </section>}
            {tagError && blocked && <TagReferences tag={tag} problem={blocked} template={page.template}
              grid={grid} boundary={boundary} locate={location => { locating.current = true; locate(location); }} />}
          </div>;
        })}
      </section>)}
    </fieldset>
    <Feedback error={recovery.error} />
    {needsRead && <Button variant="outline" disabled={suspended || recovery.reading}
      onClick={() => void recovery.read()}>读回活动标签</Button>}
    {evidence && <div className="row">
      <span role="status">{evidence.text}</span>
      {!evidence.canSave && <Button variant="outline" onClick={() => updateForm(undefined)}>放弃改动</Button>}
    </div>}
    <div className="row justify-end"><Button onClick={close} disabled={save.isPending || recovery.reading}>完成</Button></div>
  </Dialog>;
}

function TagReferences({ tag, problem, template, grid, boundary, locate }: {
  tag: ActivityTagVO;
  problem: NonNullable<Problem['activityTagReferences']>;
  template: SchedulePageVO['template'];
  grid: TemplateGrid;
  boundary: number;
  locate: (location: GridLocation) => void;
}) {
  const columns = template ? [
    { column: 0, slots: template.baseSlots },
    ...template.weekdayOverrides.map(({ weekday, slots }) => ({ column: weekday, slots })),
  ] : [];
  const references = columns.flatMap(({ column, slots }) => slots
    .filter(slot => slot.activityTag.activityTagId === tag.activityTagId)
    .map(slot => {
      const start = offsetFromBoundary(slot.startTime, boundary);
      const end = offsetFromBoundary(slot.endTime, boundary) || day;
      const cells = column === 0 ? grid.base : grid.overrides[column];
      const cell = cells?.find(cell => cell.start <= start && start < cell.end);
      return { column, start, end, location: cell && { column, start: cell.start } };
    }));
  return <div className="schedule-tag-references">
    <p role="alert">「{tag.name}」仍被作息引用，请先处理这些引用后再停用。</p>
    {references.map(({ column, start, end, location }) => <div className="row between" key={`${column}:${start}`}>
      <span>{column === 0 ? '基础模板' : weekdays[column - 1]} · {gridTime(start, boundary)}–{gridTime(end, boundary)}</span>
      {location && <Button variant="ghost" size="sm" onClick={() => locate(location)}>定位</Button>}
    </div>)}
    {!references.length && (problem.weekTemplateSlotCount > 0 || problem.pendingTemplateSlotCount > 0) &&
      <p>当前生效或待生效模板仍有引用，请读回作息后查看。</p>}
    {problem.exceptionDates.map(date => <div className="row between" key={date}>
      <span>作息例外 · {date}</span><Link to="/day/$date" params={{ date }}>打开日计划</Link>
    </div>)}
  </div>;
}

function TagForm({ value, tags, cancel, submit }: {
  value: ActivityTagVO | 'create'; tags: ActivityTagVO[]; cancel: () => void; submit: (change: TagAction) => void;
}) {
  const original = value === 'create' ? undefined : value;
  const colorKeys = Object.keys(colors) as ColorKey[];
  const leastUsed = [...colorKeys].sort((left, right) =>
    tags.filter((tag) => tag.colorKey === left).length - tags.filter((tag) => tag.colorKey === right).length)[0];
  const form = useForm<Required<CreateActivityTagDTO>>({
    resolver: zodResolver(createActivityTagSchema.required()),
    defaultValues: {
      name: original?.name ?? '',
      category: original?.category ?? 'LIFE',
      colorKey: original?.colorKey ?? leastUsed,
      includeInPlan: original?.includeInPlan ?? false,
    },
  });
  const { name, category } = form.watch();
  return <form className="schedule-tag-inline stack" noValidate onSubmit={form.handleSubmit((values) => {
    const { name, category, colorKey, includeInPlan } = values;
    if (original) {
      const data: UpdateActivityTagDTO = { baseVersion: original.version };
      if (!original.builtinCode && name !== original.name) data.name = name;
      if (!original.builtinCode && colorKey !== original.colorKey) data.colorKey = colorKey;
      if (category === 'LIFE' && includeInPlan !== original.includeInPlan) data.includeInPlan = includeInPlan;
      if (Object.keys(data).length > 1) submit({ kind: 'update', tagId: original.activityTagId, data });
    } else {
      submit({ kind: 'create', data: { name, category, colorKey, ...(category === 'LIFE' ? { includeInPlan } : {}) } });
    }
  })}>
    <Label><span>名称</span><Input required disabled={!!original?.builtinCode} maxLength={activityTagNameMax}
      aria-invalid={!!form.formState.errors.name}
      {...form.register('name', { setValueAs: (value: string) => value.trim() })} /></Label>
    <Label><span>类别</span><select {...form.register('category')} disabled={!!original}>
      <option value="LIFE">生活类</option><option value="TASK">任务类</option>
    </select></Label>
    <Label><span>颜色</span><select {...form.register('colorKey')} disabled={!!original?.builtinCode}>
      {colorKeys.map((key) => <option key={key} value={key}>{colors[key]}</option>)}
    </select></Label>
    {category === 'LIFE' && <label className="row"><input type="checkbox"
      {...form.register('includeInPlan')} />纳入计划与记录</label>}
    <ContractFormFeedback errors={form.formState.errors} labels={{ name: '名称', category: '类别', colorKey: '颜色' }} />
    <div className="row justify-end"><Button type="button" variant="outline" onClick={cancel}>取消</Button>
      <Button type="submit" disabled={!name.trim()}>{original ? '保存标签' : '新建'}</Button></div>
  </form>;
}
