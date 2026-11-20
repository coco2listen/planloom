import { Pencil, Trash2 } from 'lucide-react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import * as api from '../../../api/generated/endpoints';
import { CreateDraftItemDTO, PublishDraftDTO, RejectDraftDTO, rejectDraftDTOReasonMax, UpdateDraftItemDTO } from '../../../api/generated/validation';
import type { DraftChangeKind, DraftItemField, DraftItemVO } from '../../../api/generated/model';
import { DayDialog, DayTextarea, errorMessage, RangeFields, readRange, requestOptions, TagField, type DayForm } from '../components/DayDialog';
import { DaySidebar } from '../components/DaySidebar';
import { DateBar, displayDuration, displayRange, formatLocal, Timeline } from '../components/DayFrame';
import { SchedulingConflicts } from '../components/SchedulingConflicts';
import { useDay } from '../hooks/useDay';
import './day-draft.css';

const changeLabels: Record<DraftChangeKind, string> = {
  ADDED: '新增', REMOVED: '删除', MOVED: '移动', FIELD_CHANGED: '字段变化',
};
const monthDay = (date: string) => `${Number(date.slice(5, 7))}月${Number(date.slice(8, 10))}日`;

const fieldLabels: Record<DraftItemField, string> = {
  TIME_RANGE: '时段', KIND: '类型', TASK: '关联任务', REVIEW: '关联复习', ACTIVITY_TAG: '活动标签',
};

export function DayDraftPage({ date }: { date: string }) {
  const { plan, tags, refresh } = useDay(date);
  const draftRead = api.useGetDraft(date, {
    query: { select: (response) => response.data.data },
  });
  const [showHistory, setShowHistory] = useState(false);
  const history = api.useListDraftRevisions(date, undefined, {
    query: { select: (response) => response.data.data, enabled: showHistory || draftRead.data === null },
  });
  const navigate = useNavigate();
  const [form, setForm] = useState<DayForm>();
  const [activeId, setActiveId] = useState<string>();
  const [showDiff, setShowDiff] = useState(true);
  const [showReasons, setShowReasons] = useState(false);
  const day = plan.data?.day;
  const draft = draftRead.data;

  if (!day) return <div className="day-page page-frame">
    {plan.error ? <div role="alert">{errorMessage(plan.error)} <button type="button" onClick={() => void plan.refetch()}>重新读取</button></div>
      : <p role="status">正在读取日计划…</p>}
  </div>;
  const zone = day.zoneId;
  const lifeTags = (tags.data ?? []).filter((tag) => tag.category === 'LIFE' && tag.includeInPlan && !tag.disabledAt);
  const close = () => setForm(undefined);
  const returnToPlan = () => void navigate({ to: '/day/$date', params: { date } });

  function select(id: string) {
    setActiveId(id);
    document.getElementById(`draft-${id}`)?.scrollIntoView({ block: 'nearest' });
  }

  function edit(item?: DraftItemVO) {
    if (!draft) return;
    let baseDraftVersion = draft.draftVersion;
    setForm({
      title: item ? '修改草稿计划项' : '新增计划项', submitLabel: '保存',
      content: <>
        <TagField tags={lifeTags} value={item?.activityTag.activityTagId} />
        <RangeFields start={item ? formatLocal(item.timeRange.startAt, zone) : undefined}
          end={item ? formatLocal(item.timeRange.endAt, zone) : undefined} />
      </>,
      submit: (data, key) => {
        const activityTagId = data.activityTagId;
        const timeRange = readRange(data, item?.timeRange, zone);
        if (!item) return api.createDraftItem(draft.draftId, CreateDraftItemDTO.parse({ baseDraftVersion, kind: 'LIFE', activityTagId, timeRange }), requestOptions(key));
        const changedTag = activityTagId !== item.activityTag.activityTagId;
        const changedTime = timeRange.start.local !== formatLocal(item.timeRange.startAt, zone)
          || timeRange.end.local !== formatLocal(item.timeRange.endAt, zone);
        return api.updateDraftItem(draft.draftId, item.planItemId, UpdateDraftItemDTO.parse({
          baseDraftVersion, ...(changedTag ? { activityTagId } : {}), ...(changedTime ? { timeRange } : {}),
        }), requestOptions(key));
      },
      resolveConflict: async (problem) => {
        await refresh();
        if (!problem.versionConflict) return false;
        baseDraftVersion = problem.versionConflict.currentVersion;
        return true;
      },
    });
  }

  function decide(publish: boolean) {
    if (!draft) return;
    const baseDraftVersion = draft.draftVersion;
    const displayDate = monthDay(date);
    const aiUpdate = draft.latestAiRevision ? formatLocal(draft.latestAiRevision.revisionAt, zone) : null;
    const totalDuration = displayDuration(draft.items.reduce((total, item) => total + item.plannedMinutes * 60, 0))
      .replace(/(小时 \d+) 分钟$/, '$1 分');
    setForm({
      title: publish ? `发布 ${displayDate} 的草稿？` : '拒绝这份草稿？',
      submitLabel: publish ? '确认发布' : '拒绝草稿', danger: !publish,
      confirmationNote: publish ? '发布后不可撤回' : '拒绝后不可恢复',
      content: <div className="draft-decision-body">{publish ? <>
        <dl className="draft-decision-summary"><dt>计划项</dt><dd>{draft.items.length} 项 · 已安排 {totalDuration}</dd></dl>
        <dl className="draft-decision-summary"><dt>发布后</dt><dd>
          成为 {displayDate} 的正式计划第 1 版{draft.aiRationale && '，AI 取舍理由随之保留'}；该日期不能再次发布，之后只能做局部调整
        </dd></dl>
        <p className="muted">发布时按最新业务状态重新校验排程冲突与作息，不通过则不发布。</p>
      </> : <>
        <dl className="draft-decision-summary"><dt>草稿</dt><dd>
          {displayDate} · {draft.items.length} 项{aiUpdate && ` · AI 更新于 ${monthDay(aiUpdate)} ${aiUpdate.slice(11)}`}
        </dd></dl>
        <DayTextarea label="拒绝理由（选填）" name="reason" maxLength={rejectDraftDTOReasonMax} placeholder="未填写" />
        <p className="muted">拒绝后草稿只读保留，不能再编辑或发布；可以重新为 {displayDate} 生成草稿，AI 生成时可以读取拒绝理由。</p>
      </>}</div>,
      submit: (data, key) => publish ? api.publishDraft(draft.draftId, PublishDraftDTO.parse({ baseDraftVersion }), requestOptions(key))
        : api.rejectDraft(draft.draftId, RejectDraftDTO.parse({ baseDraftVersion, reason: data.reason?.trim() || null }), requestOptions(key)),
      afterSave: returnToPlan,
    });
  }

  const publishBlock = draft?.blockedActions.find((entry) => entry.action === 'PUBLISH')?.reason;
  const publishHint = publishBlock === 'EXPIRED' ? '草稿已过期'
    : publishBlock === 'SCHEDULE_NOT_CONFIGURED' ? '配置作息后才能发布'
      : publishBlock === 'UNRESOLVED_CONFLICTS' ? '解决排程冲突后才能发布'
        : undefined;
  return <div className="day-page day-draft-page page-frame">
    <DateBar day={day} badge={draft ? (draft.expired ? '草稿 · 已过期' : '草稿 · 待审核') : undefined}
      summary={draft ? <>
        {draft.latestAiRevision && <>AI 更新于 {formatLocal(draft.latestAiRevision.revisionAt, zone).replace('T', ' ')}
          {draft.latestAiRevision.webEditedAfter && ' · 之后有 Web 修改'} · </>}
        共 {draft.items.length} 项 · 草稿版本 {draft.draftVersion}
      </> : '草稿历史'}
      controls={<>
        <Link to="/day/$date" params={{ date }} className="button-secondary">返回日计划</Link>
        {draft && <>
          <button type="button" className="button-secondary" disabled={!draft.allowedActions.includes('REJECT') || draftRead.isError}
            onClick={() => decide(false)}>拒绝草稿</button>
          <button type="button" className="button-primary" title={publishHint}
            disabled={!draft.allowedActions.includes('PUBLISH') || draftRead.isError} onClick={() => decide(true)}>发布草稿</button>
        </>}
      </>} />
    {draftRead.error && <div role="alert" className="day-alert">{errorMessage(draftRead.error)}
      <button type="button" onClick={() => void draftRead.refetch()}>重新读取</button></div>}
    {draftRead.isPending && <p role="status">正在读取草稿…</p>}
    {draft === null && <p className="muted">此业务日期没有待审核草稿。</p>}
    {draft && <div className="day-grid">
      <Timeline day={day} slots={plan.data?.scheduleTrack ?? []} items={draft.items} activeId={activeId} select={select} />
      <div className="day-main">
        <section className="panel">
          <div className="day-panel-title">
            <div className="day-actions"><h2>计划项</h2>
              <button type="button" aria-expanded={showReasons} onClick={() => setShowReasons((value) => !value)}>逐项安排理由</button>
              {draft.diffSummary && <label><input type="checkbox" checked={showDiff} onChange={(event) => setShowDiff(event.currentTarget.checked)} /> 显示差异</label>}
            </div>
            <button type="button" className="button-secondary" disabled={!draft.allowedActions.includes('CREATE_ITEM') || !lifeTags.length || draftRead.isError}
              onClick={() => edit()}>新增计划项</button>
          </div>
          {showDiff && draft.diffSummary && <p className="muted day-caption">
            与 AI 更新前相比 · 新增 {draft.diffSummary.added} · 删除 {draft.diffSummary.removed} · 移动 {draft.diffSummary.moved} · 字段变化 {draft.diffSummary.fieldChanged}
          </p>}
          <div className="day-item-list">
            {[...draft.items.map((item) => ({ item, removed: false })), ...(showDiff ? (draft.removedItems ?? []).map((item) => ({ item, removed: true })) : [])].map(({ item, removed }) => <article
              className="day-item" id={`draft-${item.planItemId}`} key={item.planItemId} data-selected={activeId === item.planItemId}
              data-tone={(item.activityTag.builtinCode ?? item.activityTag.colorKey)?.toLowerCase()} data-removed={removed}>
              <div>{displayRange(item.timeRange, zone)}<small>{displayDuration(item.plannedMinutes * 60)}</small></div>
              <div>
                <button type="button" className="day-item-title" onClick={() => select(item.planItemId)}>{item.title}</button>
                <small>{item.activityTag.name}</small>
                {showReasons && item.aiReason && <p>{item.aiReason}</p>}
                {showDiff && item.changes?.map((change, index) => <small key={index}>
                  {changeLabels[change.kind]} {change.field && fieldLabels[change.field]} · {change.sources.map((source) => source === 'WEB' ? 'Web' : source).join('、')}
                  {change.baselineTimeRange && ` · 原时段 ${displayRange(change.baselineTimeRange, zone)}`}
                </small>)}
              </div>
              {!removed && <div className="day-actions">
                {item.kind === 'LIFE' && item.allowedActions.includes('EDIT') && <button type="button" aria-label={`修改${item.title}`}
                  className="day-item-icon" title="修改" disabled={draftRead.isError} onClick={() => edit(item)}><Pencil aria-hidden size={16} /></button>}
                {item.allowedActions.includes('DELETE') && <button type="button" aria-label={`删除${item.title}`} className="day-item-icon" title="删除" disabled={draftRead.isError} onClick={() => setForm({
                  title: '删除草稿计划项', submitLabel: '确认删除', danger: true, content: <p>{item.title}</p>,
                  submit: (_, key) => api.deleteDraftItem(draft.draftId, item.planItemId,
                    { baseDraftVersion: draft.draftVersion }, requestOptions(key)),
                })}><Trash2 aria-hidden size={16} /></button>}
              </div>}
            </article>)}
            {!draft.items.length && <p className="muted">草稿还没有计划项。</p>}
          </div>
        </section>
      </div>
      <DaySidebar className="day-sidebar">
        <section className="panel stack">
          <h2>排程冲突</h2>
          {publishHint && <p className="muted">{publishHint}</p>}
          {draft.schedulingConflicts.length ? <SchedulingConflicts conflicts={draft.schedulingConflicts} zone={zone} select={select} />
            : !publishHint && <p className="muted">没有冲突</p>}
          {publishBlock === 'SCHEDULE_NOT_CONFIGURED' && <Link className="day-link" to="/schedule">前往作息配置</Link>}
        </section>
        {draft.aiRationale && <section className="panel stack">
          <h2>AI 取舍理由</h2>
          <p>{draft.aiRationale.summary}</p>
          {draft.aiRationale.capacity && <dl>
            <dt>容量（AI 更新时）</dt>
            <dd>可分配 {draft.aiRationale.capacity.allocatableMinutes == null ? '未配置' : `${draft.aiRationale.capacity.allocatableMinutes} 分钟`}</dd>
            <dd>已安排 {draft.aiRationale.capacity.scheduledMinutes} 分钟</dd>
            <dd>剩余 {draft.aiRationale.capacity.remainingMinutes == null ? '未配置' : `${draft.aiRationale.capacity.remainingMinutes} 分钟`}</dd>
          </dl>}
        </section>}
      </DaySidebar>
    </div>}
    <details className="panel" open={draft === null || undefined} onToggle={(event) => setShowHistory(event.currentTarget.open)}>
      <summary>草稿修订历史</summary>
      {history.error && <p role="alert">{errorMessage(history.error)} <button type="button" onClick={() => void history.refetch()}>重新读取</button></p>}
      {history.data?.items.length === 0 && <p className="muted">没有草稿修订。</p>}
      {history.data?.items.map((entry) => <section className="day-history-entry" key={entry.draft.draftId}>
        <h3>草稿 · {entry.draft.status === 'PUBLISHED' ? '已发布' : entry.draft.status === 'REJECTED' ? '已拒绝' : entry.draft.expired ? '已过期' : '待审核'}</h3>
        {entry.draft.rejectedReason && <p>{entry.draft.rejectedReason}</p>}
        {entry.revisions.map((revision, index) => <p key={index}>第 {revision.revisionNo} 版 · {revision.change.clientLabel ?? revision.change.channel}</p>)}
      </section>)}
    </details>
    {form && <DayDialog action={form} close={close} refresh={refresh} zone={zone} />}
  </div>;
}
