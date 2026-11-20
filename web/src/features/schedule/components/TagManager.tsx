import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  createActivityTag, disableActivityTag, enableActivityTag, updateActivityTag, useListActivityTags,
} from '../../../api/generated/endpoints';
import type {
  ActivityTagCategory, ActivityTagVO, ColorKey, CreateActivityTagDTO, Problem, UpdateActivityTagDTO,
} from '../../../api/generated/model';
import { Dialog } from '../../../components/common/Dialog';
import { Feedback } from '../../../components/common/Feedback';
import { ProblemError } from '../../../lib/http';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { colors, tagColor } from './schedulePresentation';

type TagAction =
  | { kind: 'create'; data: CreateActivityTagDTO }
  | { kind: 'update'; tagId: string; data: UpdateActivityTagDTO }
  | { kind: 'disable' | 'enable'; tagId: string; data: { baseVersion: number } };

export function TagManager({ close, reload, openWeek, openException }: {
  close: () => void; reload: () => Promise<void>; openWeek: () => void; openException: (date: string) => void;
}) {
  const list = useListActivityTags({ includeDisabled: true });
  const tags = list.data?.data.data.items ?? [];
  const [edit, setEdit] = useState<ActivityTagVO | 'create'>();
  const [action, setAction] = useState<{ kind: 'disable' | 'enable'; tag: ActivityTagVO }>();
  const [submitted, setSubmitted] = useState<TagAction>();
  const recovery = useWriteReadBack(() => list.refetch({ throwOnError: true, cancelRefetch: false }));
  const requestKey = useIdempotencyKey();
  const save = useMutation({
    mutationFn: async (change: TagAction) => {
      const headers = requestKey.headers(change);
      switch (change.kind) {
        case 'create': return createActivityTag(change.data, headers);
        case 'update': return updateActivityTag(change.tagId, change.data, headers);
        case 'disable': return disableActivityTag(change.tagId, change.data, headers);
        case 'enable': return enableActivityTag(change.tagId, change.data, headers);
      }
    },
    onSuccess: async () => {
      setEdit(undefined);
      setAction(undefined);
      requestKey.clear();
      await Promise.all([list.refetch(), reload()]);
    },
    onError: recovery.requireFor,
  });
  const retry = isUncertainWrite(save.error) ? submitted : undefined;
  const problem: Problem | undefined = save.error instanceof ProblemError ? save.error.problem : undefined;
  const blocked = problem?.activityTagReferences;
  function mutate(change: TagAction) {
    setSubmitted(change);
    save.mutate(change);
  }
  function updateForm(value: ActivityTagVO | 'create' | undefined) {
    setEdit(value);
    setAction(undefined);
    save.reset();
  }

  return <Dialog title="管理标签" close={close} busy={save.isPending || recovery.reading}>
    <Feedback error={list.error} retry={list.isError ? () => void list.refetch() : undefined} />
    <fieldset disabled={save.isPending || !!retry} className="stack">
      {tags.map((tag) => <div key={tag.activityTagId} className="stack border-b border-divider pb-3">
        <div className="row between">
          <div className="row">
            <span className="tag-chip" style={{ background: tagColor(tag) }}>{tag.name}</span>
            <span className="muted">{tag.category === 'LIFE' ? '生活类' : '任务类'}{tag.disabledAt ? ' · 已停用' : ''}</span>
          </div>
          <div className="row">
            {tag.category === 'LIFE' && !tag.disabledAt && tag.allowedActions.includes('UPDATE') && <label className="row">
              <input type="checkbox" aria-label={tag.name + ' 的纳入计划与记录'} checked={tag.includeInPlan}
                onChange={(event) => mutate({ kind: 'update', tagId: tag.activityTagId,
                  data: { baseVersion: tag.version, includeInPlan: event.target.checked } })} />纳入计划与记录
            </label>}
            {!tag.builtinCode && tag.allowedActions.includes('UPDATE') && <button className="button-secondary"
              aria-label={`编辑${tag.name}`} onClick={() => updateForm(tag)}>编辑</button>}
            {(['disable', 'enable'] as const).filter((kind) => tag.allowedActions.includes(kind === 'disable' ? 'DISABLE' : 'ENABLE')).map((kind) =>
              <button key={kind} className="button-secondary" onClick={() => {
                updateForm(undefined);
                setAction({ kind, tag });
              }} aria-label={(kind === 'disable' ? '停用' : '恢复启用') + tag.name}>{kind === 'disable' ? '停用' : '恢复启用'}</button>)}
          </div>
        </div>
        {save.isError && submitted?.kind !== 'create' && submitted?.tagId === tag.activityTagId && <Feedback error={save.error} />}
      </div>)}
      {edit && <TagForm key={edit === 'create' ? edit : edit.activityTagId} value={edit} tags={tags}
        cancel={() => updateForm(undefined)} submit={mutate} />}
      {action && <section className="panel stack" aria-label="确认标签操作">
        <strong>{action.kind === 'disable' ? '停用' : '恢复启用'}「{action.tag.name}」？</strong>
        {blocked && <div className="stack">
          {blocked.weekTemplateSlotCount > 0 && <p>当前周模板有 {blocked.weekTemplateSlotCount} 个引用。</p>}
          {blocked.pendingTemplateSlotCount > 0 && <p>待生效周模板有 {blocked.pendingTemplateSlotCount} 个引用。</p>}
          {(blocked.weekTemplateSlotCount > 0 || blocked.pendingTemplateSlotCount > 0) &&
            <div><button className="button-secondary" onClick={openWeek}>去调整周模板</button></div>}
          {blocked.exceptionDates.map((date) => <div key={date}><button className="button-secondary"
            onClick={() => openException(date)}>去调整 {date} 作息例外</button></div>)}
        </div>}
        <div className="row">
          <button className="button-secondary" onClick={() => updateForm(undefined)}>取消</button>
          <button className={action.kind === 'disable' ? 'button-danger' : 'button-primary'} disabled={!!blocked}
            onClick={() => mutate({ kind: action.kind, tagId: action.tag.activityTagId, data: { baseVersion: action.tag.version } })}>
            {action.kind === 'disable' ? '确认停用' : '确认恢复启用'}
          </button>
        </div>
      </section>}
      {!edit && <div><button className="button-primary" onClick={() => updateForm('create')}>新建活动标签</button></div>}
    </fieldset>
    {save.isError && submitted?.kind === 'create' && <Feedback error={save.error} />}
    <Feedback error={recovery.error} />
    {recovery.required && <div className="row">
      <button className="button-secondary" disabled={recovery.reading} onClick={() => void recovery.read()}>读回活动标签</button>
    </div>}
    {!recovery.required && retry &&
      <button className="button-secondary" onClick={() => save.mutate(retry)}>按原请求重试</button>}
    <div className="row justify-end"><button className="button-secondary" onClick={close} disabled={save.isPending || recovery.reading}>关闭</button></div>
  </Dialog>;
}

function TagForm({ value, tags, cancel, submit }: {
  value: ActivityTagVO | 'create'; tags: ActivityTagVO[]; cancel: () => void; submit: (change: TagAction) => void;
}) {
  const original = value === 'create' ? undefined : value;
  const colorKeys = Object.keys(colors) as ColorKey[];
  const leastUsed = [...colorKeys].sort((left, right) =>
    tags.filter((tag) => tag.colorKey === left).length - tags.filter((tag) => tag.colorKey === right).length)[0];
  const [name, setName] = useState(original?.name ?? '');
  const [category, setCategory] = useState<ActivityTagCategory>(original?.category ?? 'LIFE');
  const [colorKey, setColorKey] = useState<ColorKey>(original?.colorKey ?? leastUsed);
  const [includeInPlan, setIncludeInPlan] = useState(original?.includeInPlan ?? false);
  return <form className="panel stack" onSubmit={(event) => {
    event.preventDefault();
    if (original) {
      const data: UpdateActivityTagDTO = { baseVersion: original.version };
      if (name.trim() !== original.name) data.name = name.trim();
      if (colorKey !== original.colorKey) data.colorKey = colorKey;
      if (category === 'LIFE' && includeInPlan !== original.includeInPlan) data.includeInPlan = includeInPlan;
      if (Object.keys(data).length > 1) submit({ kind: 'update', tagId: original.activityTagId, data });
    } else {
      submit({ kind: 'create', data: { name: name.trim(), category, colorKey, ...(category === 'LIFE' ? { includeInPlan } : {}) } });
    }
  }}>
    <label className="field"><span>名称</span><input value={name} onChange={(event) => setName(event.target.value)} required maxLength={200} /></label>
    <label className="field"><span>类别</span><select value={category} disabled={!!original}
      onChange={(event) => setCategory(event.target.value as ActivityTagCategory)}>
      <option value="LIFE">生活类</option><option value="TASK">任务类</option>
    </select></label>
    <label className="field"><span>颜色</span><select value={colorKey} onChange={(event) => setColorKey(event.target.value as ColorKey)}>
      {colorKeys.map((key) => <option key={key} value={key}>{colors[key]}</option>)}
    </select></label>
    {category === 'LIFE' && <label className="row"><input type="checkbox" checked={includeInPlan}
      onChange={(event) => setIncludeInPlan(event.target.checked)} />纳入计划与记录</label>}
    <div className="row justify-end"><button type="button" className="button-secondary" onClick={cancel}>取消</button>
      <button className="button-primary" disabled={!name.trim()}>{original ? '保存标签' : '新建'}</button></div>
  </form>;
}
