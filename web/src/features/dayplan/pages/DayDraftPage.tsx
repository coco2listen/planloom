import { useServiceUnavailable } from '../../../app/service-health';
import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { AlertTriangle, CheckCircle2, ChevronDown, Pencil, Trash2 } from 'lucide-react';
import { Link, useRouter } from '@tanstack/react-router';
import { useDueReviewRounds } from '../../repetition/api/repetition';
import { reviewRoundAnchor } from '../../repetition/components/ReviewRoundDetails';
import { useLayoutEffect, useRef, useState } from 'react';
import { TransportError } from '../../../lib/http';
import * as api from '../api/dayplan';
import { createDraftItemSchema, draftRejectionReasonMax, publishDraftSchema, rejectDraftSchema, updateDraftItemSchema } from '../api/validation';
import { notSchedulableReasons } from '../../task/types/task';
import type { DraftChangeKind, DraftItemField, DraftItemVO, FreeSlotVO } from '../types/dayplan';
import { DayDialog, DayRecoveryNotice, DayTextarea, errorMessage, readRange, idempotencyHeaders, type DayFields, type DayForm } from '../components/DayDialog';
import { DaySidebar } from '../components/DaySidebar';
import { PlanItemFields } from '../components/PlanItemFields';
import { DateBar, Timeline } from '../components/DayFrame';
import { displayDuration, displayRange, formatLocal } from '../../../lib/business-time';
import { SchedulingConflicts, schedulingConflictLabels } from '../components/SchedulingConflicts';
import { useDay } from '../hooks/useDay';
import { restoreDayCommand, useDayCommandRecovery } from '../hooks/useDayCommandRecovery';
import { useDayTaskReturn } from '../hooks/useDayTaskReturn';
import './day-draft.css';

const changeLabels: Record<DraftChangeKind, string> = {
  ADDED: '新增', REMOVED: '删除', MOVED: '移动', FIELD_CHANGED: '字段变化',
};
const monthDay = (date: string) => `${Number(date.slice(5, 7))}月${Number(date.slice(8, 10))}日`;

const capacityDuration = (minutes: number) => {
  if (minutes === 0) return '0 分钟';
  const duration = displayDuration(Math.abs(minutes) * 60).replace(/(小时 \d+) 分钟$/, '$1 分');
  return minutes < 0 ? `−${duration}` : duration;
};

const fieldLabels: Record<DraftItemField, string> = {
  TIME_RANGE: '时段', KIND: '类型', TASK: '关联任务', REVIEW: '关联复习', ACTIVITY_TAG: '活动标签',
};

export function DayDraftPage({ date }: { date: string }) {
  const disconnected = useServiceUnavailable();
  const { plan, tags, refresh } = useDay(date);
  const draftRead = api.useGetDraft(date);
  const dueRounds = useDueReviewRounds(date, !!draftRead.data);
  const [showHistory, setShowHistory] = useState(false);
  const history = api.useListDraftRevisions(date, showHistory || draftRead.data === null);
  const router = useRouter();
  const { recovery, checkingWorkspace } = useDayCommandRecovery();
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const [form, setForm] = useState<{ id: string; action: DayForm }>();
  const [activeId, setActiveId] = useState<string>();
  const [showDiff, setShowDiff] = useState(true);
  const [showReasons, setShowReasons] = useState(false);
  const day = plan.data?.day;
  const draft = draftRead.data;
  const heading = useRef<HTMLHeadingElement>(null);
  const readingAnchor = useRef<{ element: HTMLElement; top: number } | null>(null);
  useLayoutEffect(() => {
    const anchor = readingAnchor.current;
    if (!anchor) return;
    readingAnchor.current = null;
    window.scrollBy({ top: anchor.element.getBoundingClientRect().top - anchor.top, behavior: 'instant' });
  }, [showDiff, showReasons]);
  function keepReadingPosition(element: HTMLElement) {
    readingAnchor.current = { element, top: element.getBoundingClientRect().top };
  }
  const { remember } = useDayTaskReturn(!!day && !draftRead.isPending && (!draft || !dueRounds.isPending), heading);

  if (!day) return <main className="day-page page-frame">
    <ConnectionReadStatus time={plan.dataUpdatedAt} />
    {plan.error ? <div role="alert">{errorMessage(plan.error)} <button type="button" onClick={() => void plan.refetch()}>重新读取</button></div>
      : <p role="status">正在读取日计划…</p>}
  </main>;
  const zone = day.zoneId;
  const planTags = (tags.data ?? []).filter(tag => !tag.disabledAt && (tag.category === 'TASK' || tag.includeInPlan));
  function openForm(action: DayForm) {
    setForm({ id: crypto.randomUUID(), action });
  }

  function returnToPlan() {
    const origin = router.history.location;
    return () => {
      const current = router.history.location;
      if (mounted.current && current.href === origin.href && current.state.__TSR_key === origin.state.__TSR_key) {
        void router.navigate({ to: '/day/$date', params: { date }, state: { focusDayHeading: true } });
      }
    };
  }

  function select(id: string) {
    setActiveId(id);
    const item = document.getElementById(`draft-${id}`);
    item?.querySelector<HTMLElement>('.day-item-title')?.focus({ preventScroll: true });
    item?.scrollIntoView({ block: 'nearest' });
  }

  function edit(item?: DraftItemVO, freeSlot?: FreeSlotVO) {
    if (!draft) return;
    let baseDraftVersion = draft.draftVersion;
    const schedulableRounds = (dueRounds.data?.items ?? []).filter(round => round.reviewSchedulable.result === 'REVIEW_SCHEDULABLE');
    openForm({
      title: item && item.kind !== 'LIFE' ? '编辑计划项' : item ? '修改草稿计划项' : '新增计划项', submitLabel: item ? '保存' : '新增',
      content: <PlanItemFields freeSlot={freeSlot} item={item} tags={planTags} zone={zone} dueRounds={schedulableRounds} />,
      submit: (data, key) => {
        const activityTagId = data.activityTagId;
        const timeRange = readRange(data, item?.timeRange ?? freeSlot, zone);
        const kind = item?.kind ?? data.kind;
        const taskId = kind === 'TASK' ? data.taskId : undefined;
        if (!item) {
          const selected = kind === 'REVIEW' ? schedulableRounds.find(round => round.reviewSequenceId === data.reviewSequenceId) : undefined;
          if (kind === 'REVIEW' && !selected) throw new Error('请选择可排程的复习轮次');
          const review = selected && { reviewSequenceId: selected.reviewSequenceId, round: selected.round };
          return api.createDraftItem(draft.draftId, createDraftItemSchema.parse({
            baseDraftVersion, kind, taskId, review, activityTagId, timeRange,
          }), idempotencyHeaders(key));
        }
        const changedTask = kind === 'TASK' && taskId !== item.task?.taskId;
        const changedTag = activityTagId !== item.activityTag.activityTagId;
        const changedTime = timeRange.start.local !== formatLocal(item.timeRange.startAt, zone)
          || timeRange.end.local !== formatLocal(item.timeRange.endAt, zone);
        return api.updateDraftItem(draft.draftId, item.planItemId, updateDraftItemSchema.parse({
          baseDraftVersion, ...(changedTask ? { taskId } : {}), ...(changedTag ? { activityTagId } : {}), ...(changedTime ? { timeRange } : {}),
        }), idempotencyHeaders(key));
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
    if (!draft || recovery || checkingWorkspace) return;
    const { draftId, draftVersion: baseDraftVersion } = draft;
    const publishPayload = publishDraftSchema.parse({ baseDraftVersion });
    const rejectPayload = (data: DayFields) => rejectDraftSchema.parse({ baseDraftVersion, reason: data.reason?.trim() || null });
    const displayDate = monthDay(date);
    const aiUpdate = draft.latestAiRevision ? formatLocal(draft.latestAiRevision.revisionAt, zone) : null;
    const totalDuration = displayDuration(draft.items.reduce((total, item) => total + item.plannedMinutes * 60, 0))
      .replace(/(小时 \d+) 分钟$/, '$1 分');
    async function verifyPublication(result: { businessDate: string; publishedAt: string }) {
      const latest = (await plan.refetch({ throwOnError: true })).data;
      if (result.businessDate !== date || latest?.formalPlan?.publishedAt !== result.publishedAt) {
        throw new Error('正式计划还无法读取，请重新核实。');
      }
    }
    openForm({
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
        <DayTextarea label="拒绝理由（选填）" name="reason" maxLength={draftRejectionReasonMax} placeholder="未填写" />
        <p className="muted">拒绝后草稿只读保留，不能再编辑或发布；可以重新为 {displayDate} 生成草稿，AI 生成时可以读取拒绝理由。</p>
      </>}</div>,
      submit: async (data, key) => {
        const headers = idempotencyHeaders(key);
        if (!publish) return api.rejectDraft(draftId).write(rejectPayload(data), headers);
        const { data: { data: result } } = await api.publishDraft(draftId).write(publishPayload, headers);
        try {
          await verifyPublication(result);
        } catch (cause) {
          throw new TransportError(true, cause, true);
        }
      },
      readResult: async (data, key) => {
        const headers = idempotencyHeaders(key);
        if (!publish) {
          const result = (await api.rejectDraft(draftId).receipt(rejectPayload(data), headers)).data.data;
          if (!result) return false;
          if (result.draftId !== draftId || result.businessDate !== date || result.status !== 'REJECTED') {
            throw new Error('草稿的拒绝结果还无法核实，请重新读取。');
          }
          return true;
        }
        const result = (await api.publishDraft(draftId).receipt(publishPayload, headers)).data.data;
        if (!result) return false;
        await verifyPublication(result);
        return true;
      },
      afterSave: returnToPlan(),
    });
  }

  const taskDraft = draft?.items.some(item => item.kind !== 'LIFE') ?? false;
  const missingSchedule = taskDraft && !draft?.scheduleConfigured;
  const aiCapacity = draft?.aiRationale?.capacity;
  const publishBlock = draft?.blockedActions.find((entry) => entry.action === 'PUBLISH')?.reason;
  const conflictItemId = draft?.schedulingConflicts.flatMap(conflict => conflict.planItemIds)
    .find(id => draft.items.some(item => item.planItemId === id));
  const publishHint = publishBlock === 'EXPIRED' ? '草稿已过期'
    : publishBlock === 'SCHEDULE_NOT_CONFIGURED' ? '配置作息后才能发布'
      : publishBlock === 'UNRESOLVED_CONFLICTS' ? '解决排程冲突后才能发布'
        : undefined;
  return <main className="day-page day-draft-page page-frame" data-task-draft={taskDraft || undefined}
    data-task-draft-unconfigured={missingSchedule || undefined}>
    <DateBar view="draft" day={day} headingRef={heading} badge={draft ? (draft.expired ? '草稿 · 已过期' : '草稿 · 待审核') : undefined}
      summary={draft ? <>
        {draft.latestAiRevision && <span className="draft-revision">
          AI {draft.latestAiRevision.kind === 'GENERATED' && taskDraft ? '生成' : '更新'}于 {taskDraft
            ? `${monthDay(formatLocal(draft.latestAiRevision.revisionAt, zone))} ${formatLocal(draft.latestAiRevision.revisionAt, zone).slice(11)}`
            : formatLocal(draft.latestAiRevision.revisionAt, zone).replace('T', ' ')}
          {draft.latestAiRevision.webEditedAfter && ' · 之后有 Web 修改'}{!missingSchedule && (taskDraft ? '　|　' : ' · ')}
        </span>}
        <span className="draft-item-total">共 {draft.items.length} 项</span>{taskDraft
          ? <span className="draft-saved"><CheckCircle2 size={14} aria-hidden />已保存</span>
          : ` · 草稿版本 ${draft.draftVersion}`}
      </> : '草稿历史'}
      controls={<>
        <Link to="/day/$date" params={{ date }} className="button-secondary draft-return">返回日计划</Link>
        {draft && <>
          <button type="button" className="button-secondary draft-reject" disabled={!draft.allowedActions.includes('REJECT') || draftRead.isError || disconnected || !!recovery || checkingWorkspace}
            onClick={() => decide(false)}>拒绝草稿</button>
          <div className="draft-publish-controls">
            <button type="button" className="button-primary draft-publish" title={publishHint}
              aria-describedby={publishHint ? 'draft-publish-reason' : undefined}
              disabled={!draft.allowedActions.includes('PUBLISH') || draftRead.isError || disconnected || !!recovery || checkingWorkspace}
              onClick={() => decide(true)}>{taskDraft ? '发布为正式计划' : '发布草稿'}</button>
            {publishBlock === 'UNRESOLVED_CONFLICTS' && draft.schedulingConflicts.length > 0
              ? <button type="button" className="draft-publish-conflict" id="draft-publish-reason" onClick={() => {
                if (conflictItemId) select(conflictItemId);
                else document.getElementById('draft-conflicts')?.focus();
              }}><AlertTriangle size={14} aria-hidden />{draft.schedulingConflicts.length} 项排程冲突</button>
              : publishHint && <span className="draft-publish-conflict" id="draft-publish-reason">{publishHint}</span>}
          </div>
        </>}
      </>} />
    {recovery && !form && <DayRecoveryNotice recovery={recovery}
      resume={() => openForm({ ...restoreDayCommand(recovery), afterSave: returnToPlan() })} />}
    {draftRead.error && <div role="alert" className="day-alert">{errorMessage(draftRead.error)}
      <button type="button" onClick={() => void draftRead.refetch()}>重新读取</button></div>}
    <ConnectionReadStatus time={draftRead.dataUpdatedAt} />
    {draftRead.isPending && <p role="status">正在读取草稿…</p>}
    {draft === null && <p className="muted">此业务日期没有待审核草稿。</p>}
    {(missingSchedule || publishBlock === 'SCHEDULE_NOT_CONFIGURED') && <div className="day-alert draft-schedule-alert">
      <span><AlertTriangle size={16} aria-hidden />仍可保存草稿。配置作息后才能计算可分配时间。</span>
      <Link className="button-secondary" to="/schedule">前往作息配置</Link>
    </div>}
    {draft && <div className="day-grid">
      <Timeline formalLayout={taskDraft} day={day} slots={plan.data?.scheduleTrack ?? []} freeSlots={draft.freeSlots} items={draft.items}
        createInSlot={draft.allowedActions.includes('CREATE_ITEM') && !draftRead.isError && !disconnected && planTags.length > 0
          ? slot => edit(undefined, slot) : undefined} activeId={activeId} select={select} />
      <div className="day-main">
        <section className="panel">
          <div className="day-panel-title">
            <div className="day-actions"><h2>计划项</h2>
              <button type="button" aria-expanded={showReasons} onClick={event => { keepReadingPosition(event.currentTarget); setShowReasons(value => !value); }}>逐项安排理由{taskDraft && <ChevronDown size={missingSchedule ? 16 : 14} aria-hidden />}</button>
              {draft.diffSummary && <label><input type="checkbox" checked={showDiff} onChange={event => { keepReadingPosition(event.currentTarget); setShowDiff(event.currentTarget.checked); }} /> 显示差异</label>}
            </div>
            <button type="button" className="button-secondary" disabled={!draft.allowedActions.includes('CREATE_ITEM') || !planTags.length || draftRead.isError || disconnected}
              onClick={() => edit()}>新增计划项</button>
          </div>
          {showDiff && draft.diffSummary && <p className="muted day-caption">
            与 AI 更新前相比 · 新增 {draft.diffSummary.added} · 删除 {draft.diffSummary.removed} · 移动 {draft.diffSummary.moved} · 字段变化 {draft.diffSummary.fieldChanged}
          </p>}
          <div className="day-item-list">
            {[...draft.items.map((item) => ({ item, removed: false })), ...(showDiff ? (draft.removedItems ?? []).map((item) => ({ item, removed: true })) : [])].map(({ item, removed }) => {
              const conflictIndex = removed ? -1 : draft.schedulingConflicts.findIndex(conflict => conflict.planItemIds.includes(item.planItemId));
              const reasonId = conflictIndex >= 0 ? `draft-item-reason-${item.planItemId}` : undefined;
              return <article
                className="day-item" id={`draft-${item.planItemId}`} key={item.planItemId} data-selected={activeId === item.planItemId}
                data-tone={(item.activityTag.builtinCode ?? item.activityTag.colorKey)?.toLowerCase()} data-removed={removed}>
                <div className="draft-item-time">{displayRange(item.timeRange, zone)}
                  <small>{missingSchedule ? capacityDuration(item.plannedMinutes) : displayDuration(item.plannedMinutes * 60)}</small>
                </div>
                <div>
                  <button type="button" className="day-item-title" aria-describedby={reasonId} onClick={() => select(item.planItemId)}>{item.title}</button>
                  <small>{item.task?.goalPath.join(' · ')}{item.task?.goalPath.length ? ' · ' : ''}{item.activityTag.name}
                    {item.review && ` · 第 ${item.review.round} 轮`}</small>
                  {reasonId && <button type="button" className="draft-item-conflict" id={reasonId} aria-controls={`draft-conflict-${conflictIndex}`}
                    onClick={() => document.getElementById(`draft-conflict-${conflictIndex}`)?.focus()}>
                    <AlertTriangle size={13} aria-hidden />{schedulingConflictLabels[draft.schedulingConflicts[conflictIndex].type]}
                  </button>}
                  {showReasons && item.aiReason && <p>{item.aiReason}</p>}
                  {showDiff && item.changes?.map((change, index) => <small key={index}>
                    {changeLabels[change.kind]} {change.field && fieldLabels[change.field]} · {change.sources.map((source) => source === 'WEB' ? 'Web' : source).join('、')}
                    {change.baselineTimeRange && ` · 原时段 ${displayRange(change.baselineTimeRange, zone)}`}
                  </small>)}
                </div>
                {!removed && <div className="day-actions">
                  {item.allowedActions.includes('EDIT') && <button type="button" aria-label={`修改${item.title}`}
                    className="day-item-icon" title="修改" disabled={draftRead.isError || disconnected} onClick={() => edit(item)}><Pencil aria-hidden size={16} /></button>}
                  {item.allowedActions.includes('DELETE') && <button type="button" aria-label={`删除${item.title}`} className="day-item-icon" title="删除" disabled={draftRead.isError || disconnected} onClick={() => openForm({
                    title: '删除草稿计划项', submitLabel: '确认删除', danger: true, content: <p>{item.title}</p>,
                    submit: (_, key) => api.deleteDraftItem(draft.draftId, item.planItemId,
                      draft.draftVersion, idempotencyHeaders(key)),
                  })}><Trash2 aria-hidden size={16} /></button>}
                </div>}
              </article>;
            })}
            {!draft.items.length && <p className="muted">草稿还没有计划项。</p>}
          </div>
        </section>
      </div>
      <DaySidebar className="day-sidebar">
        {draft.schedulingConflicts.length > 0 && <section className="panel stack">
          <h2 id="draft-conflicts" tabIndex={-1}>排程冲突</h2>
          <SchedulingConflicts conflicts={draft.schedulingConflicts} zone={zone} select={select} taskDraft={taskDraft} />
        </section>}
        {dueRounds.isError && <section className="panel stack">
          <h2>到期复习</h2>
          <p role="alert">{errorMessage(dueRounds.error)}</p>
          <button type="button" className="button-secondary" onClick={() => void dueRounds.refetch()}>重新读取</button>
        </section>}
        {dueRounds.data && dueRounds.data.items.length > 0 && <section className="panel stack">
          <h2>到期复习</h2>
          <ul className="draft-due-rounds">
            {dueRounds.data.items.map((round) => <li key={round.reviewSequenceId}>
              <Link to="/tasks/$taskId" params={{ taskId: round.task.id }} hash={reviewRoundAnchor(round)}
                id={'due-' + reviewRoundAnchor(round)} state={{ fromDayView: { date, view: 'draft' } }}
                onClick={event => remember(event)}>{round.task.name}</Link>
              <small>第 {round.round} 轮 · {monthDay(round.dueDate)}到期
                {round.overdueDays != null && ` · 逾期 ${round.overdueDays} 天`}</small>
              {round.reviewSchedulable.result === 'NOT_SCHEDULABLE' && <small>
                不可排程（{round.reviewSchedulable.reasons.map(reason => notSchedulableReasons[reason]).join('、')}）
              </small>}
            </li>)}
          </ul>
        </section>}
        {draft.aiRationale && <section className="panel stack">
          <h2>AI 取舍理由</h2>
          {draft.aiRationale.summary && <p>{draft.aiRationale.summary}</p>}
          {aiCapacity && (taskDraft ? <div className="draft-ai-capacity">
            <h3>容量（AI {draft.aiRationale.sourceRevision.kind === 'GENERATED' ? '生成' : '更新'}时）</h3>
            <dl>
              <div><dt>任务类可分配</dt><dd>{aiCapacity.allocatableMinutes == null ? '作息未配置' : capacityDuration(aiCapacity.allocatableMinutes)}</dd></div>
              <div><dt>已安排</dt><dd>{capacityDuration(aiCapacity.scheduledMinutes)}</dd></div>
              <div><dt>剩余</dt><dd>{aiCapacity.remainingMinutes == null ? '—' : capacityDuration(aiCapacity.remainingMinutes)}</dd></div>
            </dl>
          </div> : <dl>
            <dt>容量（AI 更新时）</dt>
            <dd>可分配 {aiCapacity.allocatableMinutes == null ? '未配置' : `${aiCapacity.allocatableMinutes} 分钟`}</dd>
            <dd>已安排 {aiCapacity.scheduledMinutes} 分钟</dd>
            <dd>剩余 {aiCapacity.remainingMinutes == null ? '未配置' : `${aiCapacity.remainingMinutes} 分钟`}</dd>
          </dl>)}
          {draft.aiRationale.unscheduledTasks.length > 0 && <details className="draft-unscheduled">
            <summary>未安排的任务（{draft.aiRationale.unscheduledTasks.length}）<ChevronDown size={missingSchedule ? 16 : 14} aria-hidden /></summary>
            <ul>{draft.aiRationale.unscheduledTasks.map(task => <li key={task.taskId}>{task.name} · {task.reason}</li>)}</ul>
          </details>}
        </section>}
      </DaySidebar>
    </div>}
    <details className="panel draft-revisions" open={draft === null || undefined} onToggle={(event) => setShowHistory(event.currentTarget.open)}>
      <summary>草稿修订历史<ChevronDown size={16} aria-hidden /></summary>
      {history.error && <p role="alert">{errorMessage(history.error)} <button type="button" onClick={() => void history.refetch()}>重新读取</button></p>}
      {history.data?.items.length === 0 && <p className="muted">没有草稿修订。</p>}
      {history.data?.items.map((entry) => <section className="day-history-entry" key={entry.draft.draftId}>
        <h3>草稿 · {entry.draft.status === 'PUBLISHED' ? '已发布' : entry.draft.status === 'REJECTED' ? '已拒绝' : entry.draft.expired ? '已过期' : '待审核'}</h3>
        {entry.draft.rejectedReason && <p>{entry.draft.rejectedReason}</p>}
        {entry.revisions.map((revision, index) => <p key={index}>第 {revision.revisionNo} 版 · {revision.change.clientLabel ?? revision.change.channel}</p>)}
      </section>)}
    </details>
    {form && <DayDialog key={form.id} action={form.action}
      close={() => setForm(current => current === form ? undefined : current)} refresh={refresh} zone={zone} />}
  </main>;
}
