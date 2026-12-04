import { CircleCheck } from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { Badge } from '../../../components/reui/badge';
import { Button } from '../../../components/ui/button';
import { Textarea } from '../../../components/ui/textarea';
import { usePendingReviewSession } from '../../pendingchange/hooks/usePendingReviewSession';
import type { PendingChangeAction } from '../../pendingchange/types/pending-change';
import { historyDate } from '../../audit/components/history-display';
import { useOnServiceRecovery, useServiceUnavailable } from '../../../app/service-health';
import { goalStatuses, milestoneStatuses, phaseStatuses, type Milestone, type Phase } from '../types/goal';
import { EvidenceConditions } from './OutcomeEvidence';
import { LifecycleImpactContent } from './GoalLifecycleActions';
import { GoalImpactRow } from './GoalImpactRow';
import { goalPendingChangeLabels as labels, type LifecycleAction, type LifecycleImpact } from '../types/lifecycle';
import type { GoalPendingChange, RouteEditPreview } from '../types/pending-changes';

export function GoalPendingChanges({ selection, changes, phases, milestones, focusSelection, onSelect, onClose, onResult, onLockChange }: {
  selection: 'summary' | GoalPendingChange;
  changes: GoalPendingChange[];
  phases: Phase[];
  milestones: Milestone[];
  focusSelection: boolean;
  onSelect: (change: GoalPendingChange) => void;
  onClose: () => void;
  onResult: (result: GoalPendingChange) => void;
  onLockChange: (locked: boolean) => void;
}) {
  const panel = useRef<HTMLElement>(null);
  const selectedId = selection === 'summary' ? undefined : selection.pendingChangeId;
  const invalid = selection !== 'summary' && selection.status === 'INVALIDATED';
  useLayoutEffect(() => {
    if (focusSelection) panel.current?.focus();
  }, [selectedId, invalid, focusSelection]);

  if (selection === 'summary') return <section ref={panel} tabIndex={-1} className="panel ui-theme goal-review-panel goal-review-summary"
    aria-label="待确认变更摘要">
    <header className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-semibold tracking-tight">待确认变更 {changes.length}</h2>
      <ReviewClose onClose={onClose} />
    </header>
    {changes.length === 0 && <p className="text-sm text-muted-foreground">暂无待确认变更。</p>}
    <ul role="list" className="flex flex-col gap-2">
      {changes.map(change => <li key={change.pendingChangeId}>
        <Button type="button" variant="ghost" className="goal-review-summary-item transition-colors"
          data-pending-change-id={change.pendingChangeId} onClick={() => onSelect(change)}>
          <span>{targetName(change)}</span>
          <span>{change.changeType === 'MILESTONE_POSTPONE' ? <PostponeValues change={change} /> : labels[change.changeType]}</span>
        </Button>
      </li>)}
    </ul>
  </section>;

  const pending = changes.find(item => item.pendingChangeId === selectedId);
  return <GoalPendingChangePanel key={selectedId} panel={panel} change={pending ?? selection}
    listed={Boolean(pending)} phases={phases} milestones={milestones}
    onClose={onClose} onResult={onResult} onLockChange={onLockChange} />;
}

export function GoalPendingReviewResult({ result, notice }: { result: GoalPendingChange; notice: RefObject<HTMLDivElement | null> }) {
  if (result.status !== 'APPLIED' && result.status !== 'REJECTED' && result.status !== 'SUPERSEDED') return null;
  const status = result.status === 'APPLIED' ? '已执行' : result.status === 'REJECTED' ? '已拒绝' : '已被取代';
  return <div role="status" ref={notice} tabIndex={-1} className="goal-review-result" data-pending-change-id={result.pendingChangeId}>
    <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
    <div className="min-w-0">
      <p>{status}「{targetName(result)}」的{labels[result.changeType]}</p>
      {result.rejectReason && <p className="mt-1 text-muted-foreground">{result.rejectReason}</p>}
    </div>
  </div>;
}

function targetName(change: GoalPendingChange) {
  return change.target.name ?? (change.target.type === 'MILESTONE' ? '已删除的里程碑' : '已删除的目标');
}

function ReviewClose({ onClose, disabled }: { onClose: () => void; disabled?: boolean }) {
  return <Button type="button" size="sm" variant="ghost" className="goal-detail-text-action" disabled={disabled} onClick={onClose}>关闭</Button>;
}

type ReviewProjection = {
  previous: GoalPendingChange;
  latest: GoalPendingChange;
  from: 'REVALIDATE' | 'READ';
};

function GoalPendingChangePanel({ panel, change, listed, phases, milestones, onClose, onResult, onLockChange }: {
  panel: RefObject<HTMLElement | null>;
  change: GoalPendingChange;
  listed: boolean;
  phases: Phase[];
  milestones: Milestone[];
  onClose: () => void;
  onResult: (result: GoalPendingChange) => void;
  onLockChange: (locked: boolean) => void;
}) {
  const disconnected = useServiceUnavailable();
  const reasonId = useId();
  const reasonField = useRef<HTMLTextAreaElement>(null);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [projection, setProjection] = useState<ReviewProjection>();
  const review = usePendingReviewSession<GoalPendingChange>(change.pendingChangeId, {
    readOnly: disconnected, readResolvedConflict: true, beforeSubmit: () => setProjection(undefined),
    captureFocus: () => {
      if (panel.current?.contains(document.activeElement)) panel.current.focus({ preventScroll: true });
      return false;
    },
    onResult: (response, operation) => {
      if (response.status === 'PENDING') {
        setProjection({ previous: change, latest: response, from: operation === 'READ' ? 'READ' : 'REVALIDATE' });
      } else {
        setProjection(undefined);
        onResult(response);
      }
      setRejecting(false);
    },
  });
  const { busy, error, read } = review;
  const readback = review.readFailed ? 'failed' : review.uncertain ? 'needed' : undefined;
  const fresh = projection?.previous === change ? projection : undefined;
  const current = fresh?.latest ?? change;
  const pending = current.status === 'PENDING';
  const unavailable = pending && !listed && fresh?.from !== 'READ';
  const needsRead = Boolean(readback) || unavailable;
  const locked = Boolean(busy) || Boolean(readback);
  const disabled = disconnected || Boolean(busy) || needsRead;
  const mustRevalidate = pending && current.possiblyStale && current.allowedActions.includes('REVALIDATE');
  const canReject = !mustRevalidate && current.allowedActions.includes('REJECT');
  const confirmBlock = current.blockedActions.find(item => item.action === 'CONFIRM')?.reason;
  const cancels = current.changeType === 'GOAL_CANCEL' || current.changeType === 'MILESTONE_CANCEL';
  const title = change.changeType === 'MILESTONE_POSTPONE' ? targetName(change) : labels[change.changeType];
  const { channel, clientLabel, changedAt } = change.proposedBy;

  useLayoutEffect(() => {
    onLockChange(locked);
    return () => onLockChange(false);
  }, [locked, onLockChange]);
  useLayoutEffect(() => {
    if (rejecting && canReject) reasonField.current?.focus();
  }, [rejecting, canReject]);
  useOnServiceRecovery(() => { if (needsRead) void read(); });

  function submit(action: PendingChangeAction) {
    if (disabled || !current.allowedActions.includes(action) || (mustRevalidate && action !== 'REVALIDATE')) return;
    return review.submit(action, action === 'REJECT' ? reason.trim() : '');
  }

  const currentMilestone = current.changeType === 'MILESTONE_POSTPONE'
    ? milestones.find(milestone => milestone.milestoneId === current.target.id) : undefined;

  return <section ref={panel} tabIndex={-1} className="panel ui-theme goal-review-panel" aria-label="待确认变更"
    data-pending-change-id={change.pendingChangeId} aria-busy={Boolean(busy)}>
    <header className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-semibold tracking-tight">{title}</h2>
      <ReviewClose onClose={onClose} disabled={locked} />
    </header>
    {pending && <GoalPendingChangeImpact change={current} phases={phases} milestones={milestones} />}
    {current.status === 'INVALIDATED' && <>
      <div className="flex flex-col items-start gap-2" role="alert">
        <Badge variant="warning-light" className="goal-review-warning">提议已失效</Badge>
        {current.invalidReason && <p>{current.invalidReason}</p>}
      </div>
      {currentMilestone && <p><span>当前日期</span>{' '}
        {currentMilestone.expectedDate ? dateLabel(currentMilestone.expectedDate) : '未设置'}</p>}
    </>}
    <div className="flex flex-col gap-1 text-xs text-muted-foreground">
      <p>{channel === 'MCP' ? 'AI 经 MCP 提议' : channel === 'WEB' ? 'Web 提议' : '系统提议'}
        {clientLabel && ' · ' + clientLabel}{' · '}<time dateTime={changedAt}>{historyDate(changedAt)}</time></p>
      {change.aiNote && <p>{change.aiNote}</p>}
    </div>
    {mustRevalidate && <p role="status"><Badge variant="warning-light" className="goal-review-warning">需要重新校验</Badge></p>}
    {pending && !mustRevalidate && confirmBlock && <p role="status">
      {confirmBlock === 'GOAL_NOT_ACTIVE' ? '目标恢复进行中后可以确认。' : '成果证明补齐后可以确认。'}
    </p>}
    {fresh?.from === 'REVALIDATE' && !confirmBlock && pending && !mustRevalidate && !needsRead &&
      <p role="status"><Badge variant="success-light">可以执行</Badge></p>}
    {fresh?.from === 'READ' && pending && !needsRead && <p role="status">待确认变更仍待处理，可以重试。</p>}
    {error instanceof Error && !needsRead && <p role="alert" className="text-destructive">保存失败。{error.message}</p>}
    {needsRead && <div className="flex flex-col items-start gap-2" role="alert">
      <Badge variant="warning-light" className="goal-review-warning">{readback ? '结果待核实' : '待确认变更已更新'}</Badge>
      {readback && <p>请求可能已被处理，请重新读取这条待确认变更。</p>}
      {readback === 'failed' && <p>重新读取失败</p>}
      <Button type="button" size="sm" variant="outline" disabled={disconnected || Boolean(busy)}
        onClick={() => void read()}>{busy === 'READ' ? '正在读取…' : '重新读取'}</Button>
    </div>}
    {pending && (rejecting && canReject
      ? <form className="flex flex-col gap-2" onSubmit={event => { event.preventDefault(); void submit('REJECT'); }}>
        <label className="text-xs text-muted-foreground" htmlFor={reasonId}>拒绝理由（选填）</label>
        <Textarea id={reasonId} ref={reasonField} value={reason} maxLength={2000} rows={2} disabled={disabled}
          onChange={event => setReason(event.target.value)} />
        <footer className="goal-review-actions">
          <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => {
            setRejecting(false);
            panel.current?.focus({ preventScroll: true });
          }}>返回</Button>
          <Button type="submit" size="sm" disabled={disabled}>{busy === 'REJECT' ? '正在拒绝…' : '确认拒绝'}</Button>
        </footer>
      </form>
      : <footer className="goal-review-actions">
        {current.allowedActions.includes('REVALIDATE') && <Button type="button" size="sm" variant={mustRevalidate ? 'default' : 'ghost'} disabled={disabled}
          className={mustRevalidate ? undefined : 'goal-detail-text-action'}
          onClick={() => void submit('REVALIDATE')}>{busy === 'REVALIDATE' ? '校验中…' : '重新校验'}</Button>}
        {canReject && <Button type="button" size="sm" variant="outline" disabled={disabled}
          onClick={() => setRejecting(true)}>拒绝</Button>}
        {!mustRevalidate && (current.allowedActions.includes('CONFIRM') || confirmBlock) &&
          <Button type="button" size="sm" variant={cancels ? 'destructive' : 'default'} disabled={disabled || !current.allowedActions.includes('CONFIRM')}
            onClick={() => void submit('CONFIRM')}>{busy === 'CONFIRM' ? '执行中…' : '确认执行'}</Button>}
      </footer>)}
  </section>;
}

function PostponeValues({ change }: { change: Extract<GoalPendingChange, { changeType: 'MILESTONE_POSTPONE' }> }) {
  const { fromDate, toDate } = change.milestonePostpone;
  return <><span className="sr-only">变更前 </span>{dateLabel(fromDate)} <span aria-hidden="true">→</span>{' '}
    <span className="sr-only">变更后 </span>{toDate ? dateLabel(toDate) : '清空预计日期'}</>;
}

function GoalPendingChangeImpact({ change, phases, milestones }: {
  change: GoalPendingChange;
  phases: Phase[];
  milestones: Milestone[];
}) {
  switch (change.changeType) {
    case 'GOAL_PAUSE': return <LifecycleReviewImpact data={change.goalPause} action="PAUSE" />;
    case 'GOAL_RESUME': return <LifecycleReviewImpact data={change.goalResume} action="RESUME" />;
    case 'GOAL_CANCEL': return <LifecycleReviewImpact data={change.goalCancel} action="CANCEL" />;
    case 'MILESTONE_PAUSE': return <LifecycleReviewImpact data={change.milestonePause} action="PAUSE" />;
    case 'MILESTONE_RESUME': return <LifecycleReviewImpact data={change.milestoneResume} action="RESUME" />;
    case 'MILESTONE_CANCEL': return <LifecycleReviewImpact data={change.milestoneCancel} action="CANCEL" />;
    case 'MILESTONE_POSTPONE': {
      return <>
        <p className="text-lg font-semibold"><PostponeValues change={change} /></p>
        <p className="text-sm">保留 {change.milestonePostpone.linkedTaskCount} 项关联任务的状态与排程</p>
      </>;
    }
    case 'PHASE_SWITCH': {
      const { complete, start } = change.phaseSwitch;
      return <>
        <p className="font-medium">{targetName(change)}</p>
        {complete.length > 0 && <ul role="list" className="flex flex-col gap-2">
          {complete.map(item => {
            const phase = phases.find(phase => phase.phaseId === item.phase.id);
            const total = phase?.evidenceSummary.total ?? item.exitConditions.length;
            const valid = phase?.evidenceSummary.valid ?? total - item.missingCount;
            return <li key={item.phase.id}>
              <p className="font-medium">完成「{phase?.name ?? item.phase.name ?? '已删除的阶段'}」</p>
              <p>{phaseStatuses.IN_PROGRESS} → {phaseStatuses.COMPLETED}
                {total > 0 && <> · 退出条件 {valid}/{total}</>}</p>
              {phase && <EvidenceConditions conditions={phase.exitConditions} milestones={milestones} readOnly />}
            </li>;
          })}
        </ul>}
        {start.length > 0 && <ul role="list" className="flex flex-col gap-1">
          {start.map(phase => <li key={phase.id}>启动「{phase.name ?? '已删除的阶段'}」
            {' · '}{phaseStatuses.NOT_STARTED} → {phaseStatuses.IN_PROGRESS}</li>)}
        </ul>}
      </>;
    }
    case 'ROUTE_CHANGE': {
      const { edits, successorImpacts, affectedTaskCount, resultingRoute, taskEdits = [] } = change.routeChange;
      return <>
        <p className="font-medium">{targetName(change)}</p>
        {edits.length > 0 && <ul role="list" className="flex flex-col gap-1">
          {edits.map((edit, index) => <li key={index}>{routeEditText(edit)}</li>)}
        </ul>}
        {taskEdits.length > 0 && <ul role="list" aria-label="任务改动" className="flex flex-col gap-2">
          {taskEdits.map(edit => <li key={edit.task.id} className="min-w-0 break-words">
            <p className="font-medium">
              {edit.kind === 'ADD_TASK' ? '新增任务' : edit.kind === 'CANCEL_TASK' ? '取消任务' : '修订任务范围'}
              {' · '}{edit.task.name ?? '已删除的任务'}
            </p>
            {edit.parent && <p>父任务 · {edit.parent.name ?? '已删除的任务'}</p>}
            {edit.scopeBefore !== edit.scopeAfter && <p className="whitespace-pre-wrap">
              范围 · {edit.scopeBefore ?? '无'} → {edit.scopeAfter ?? '无'}
            </p>}
            {edit.criteriaBefore !== edit.criteriaAfter && <p className="whitespace-pre-wrap">
              预期结果 · {edit.criteriaBefore ?? '无'} → {edit.criteriaAfter ?? '无'}
            </p>}
            <p>关联目标 · {edit.affectedGoals.map(goal => goal.name ?? '已删除的目标').join('、')}</p>
            {edit.dependentTasks.length > 0 && <p>保留依赖此任务的后项 · {edit.dependentTasks.map(task => task.name
              ?? '已删除的任务').join('、')}</p>}
            {!!edit.blockedDescendants?.length && <p>因祖先取消而无法排程的待办后代 · {edit.blockedDescendants
              .map(task => task.name ?? '已删除的任务').join('、')}</p>}
          </li>)}
        </ul>}
        {successorImpacts.map(impact => <p key={impact.phase.id}>{impact.phase.name}
          {' · 跳过 '}{impact.unblockedBy.map(item => item.name).join('、')}
          {impact.stillWaitingFor.length > 0 && ' · 仍等待 ' + impact.stillWaitingFor.map(item => item.name).join('、')}
        </p>)}
        <GoalImpactRow label="受影响的关联任务" count={affectedTaskCount} />
        {resultingRoute.length > 0 && <GoalImpactRow label="变更后的阶段路线" count={resultingRoute.length}>
          <ul role="list" className="flex flex-col gap-1">{resultingRoute.map(phase =>
            <li key={phase.phase.id}>{phase.phase.name}{phase.predecessors.length > 0 &&
              ' · 前驱 ' + phase.predecessors.map(previous => previous.name).join('、')}</li>)}</ul>
        </GoalImpactRow>}
      </>;
    }
  }
}

function LifecycleReviewImpact({ data, action }: { data: LifecycleImpact; action: LifecycleAction }) {
  const [target, before, after] = 'goal' in data
    ? [data.goal, goalStatuses[data.fromStatus], goalStatuses[data.toStatus]]
    : [data.milestone, milestoneStatuses[data.fromStatus], milestoneStatuses[data.toStatus]];
  return <>
    <p className="font-medium">{target.name ?? '已删除的对象'} · {before} → {after}</p>
    <LifecycleImpactContent data={data} action={action} />
  </>;
}

function dateLabel(date: string) {
  const [year, month, day] = date.split('-');
  return <time dateTime={date} title={date} aria-label={year + '年' + Number(month) + '月' + Number(day) + '日'}>
    {Number(month)} 月 {Number(day)} 日
  </time>;
}

function routeEditText(edit: RouteEditPreview) {
  switch (edit.kind) {
    case 'ADD_PHASE': return '新增阶段 · ' + edit.newPhaseName;
    case 'CANCEL_PHASE': return '取消并跳过阶段 · ' + edit.phase?.name;
    case 'ADD_PRECEDENCE': return '新增先后关系 · ' + edit.predecessor?.name + ' → ' + edit.successor?.name;
    case 'REMOVE_PRECEDENCE': return '移除先后关系 · ' + edit.predecessor?.name + ' → ' + edit.successor?.name;
    case 'MOVE_MILESTONE': return '移动里程碑 · ' + edit.milestone?.name + ' · '
      + (edit.fromPhase?.name ?? '未归入阶段') + ' → ' + (edit.toPhase?.name ?? '未归入阶段');
    case 'REPLACE_PHASE_EXIT_CONDITIONS':
    case 'REPLACE_MILESTONE_CONDITIONS': {
      const name = edit.phase?.name ?? edit.milestone?.name;
      const before = edit.conditionsBefore.map(item => item.content).join('、') || '无';
      const after = edit.conditionsAfter.map(item => item.content).join('、') || '无';
      return '替换条件 · ' + name + ' · ' + before + ' → ' + after;
    }
  }
}
