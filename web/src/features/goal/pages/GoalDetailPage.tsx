import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { StatusBadge } from '../../../components/common/StatusBadge';
import { Link, useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { DesignToast, useDesignToast } from '../../../components/common/DesignFeedback';
import { Calendar, ChevronDown, ChevronRight, X } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { StickySidebar } from '../../../components/common/StickySidebar';
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from '../../../components/ui/dialog';
import { HistoryCard } from '../../audit/components/EntityHistory';
import { useGoalDetail } from '../api/goals';
import { GoalCompletionAction, GoalCompletionBanner } from '../components/GoalCompletionAction';
import { GoalEditDialog, goalImpactMessage } from '../components/GoalEditDialog';
import { GoalArchiveAction } from '../components/GoalArchiveAction';
import { GoalActionsMenu, type GoalMenuEntry } from '../components/GoalActionsMenu';
import { PhaseRoute } from '../components/PhaseRoute';
import { GoalLifecycleActions, goalLifecycleMenuEntries } from '../components/GoalLifecycleActions';
import { RouteDeletionDialog } from '../components/RouteDeletionDialog';
import { GoalPendingChanges } from '../components/GoalPendingChanges';
import { evidenceCount, EvidenceConditions, MilestoneEvidenceActions } from '../components/OutcomeEvidence';
import {
  goalStatuses, milestoneStatuses, phaseStatuses, priorities, type GoalDetail, type GoalHeader, type Milestone, type Phase,
} from '../types/goal';
import { deadlineHint, investment } from './goal-display';
import { readGoalListView } from './goal-list-state';
import { GoalProgressBar } from './GoalListPage';
import './goal.css';

type RouteDeleted = (target: { kind: 'phase' | 'milestone'; name: string }) => void;

export function GoalDetailPage({ goalId }: { goalId: string }) {
  const detail = useGoalDetail(goalId);
  const cache = useQueryClient();
  const navigate = useNavigate();
  const [goalDeleted, setGoalDeleted] = useState<string>();
  const [archivePending, setArchivePending] = useState<GoalHeader>();
  const { toast, showToast, dismissToast } = useDesignToast(() => {
    if (goalDeleted === goalId) void navigate({ to: '/goals', search: returnSearch, replace: true });
  });

  function onLifecycleApplied(message: string) {
    showToast({ kind: 'success', message });
  }

  function onGoalDeleted(name: string) {
    setGoalDeleted(goalId);
    showToast({ kind: 'success', message: '已永久删除「' + name + '」' });
    for (const key of ['goals', 'tasks', 'rules', 'decisions', 'pending-changes', 'app-shell']) {
      void cache.invalidateQueries({ queryKey: [key] });
    }
  }
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [goalId]);
  const [deletionNotice, setDeletionNotice] = useState<{ goalId: string; text: string }>();
  const heading = useRef<HTMLHeadingElement>(null);
  function onRouteDeleted({ kind, name }: Parameters<RouteDeleted>[0]) {
    const label = kind === 'phase' ? '阶段' : '里程碑';
    setDeletionNotice({ goalId, text: '已永久删除' + label + '「' + name + '」' });
    window.setTimeout(() => heading.current?.focus({ preventScroll: true }), 0);
  }
  const previous = readGoalListView();
  const returnSearch = previous?.selected === goalId ? previous.search : {};
  if (goalDeleted === goalId) {
    return <main className="page-frame goal-page">
      <Link to="/goals" search={returnSearch} replace>返回目标列表</Link>
      <DesignToast toast={toast} dismiss={dismissToast} />
    </main>;
  }
  if (!detail.data) {
    return <main className="page-frame goal-page">
      <Link to="/goals" search={returnSearch} resetScroll={false}>目标</Link>
      <ConnectionReadStatus time={detail.dataUpdatedAt} />
      {detail.error ? <Feedback error={detail.error} retry={() => void detail.refetch()} /> : <p role="status">正在读取目标…</p>}
    </main>;
  }
  const { goal: currentGoal, phases, milestones, pendingChanges } = detail.data;
  const archivedWritePending = archivePending?.goalId === goalId;
  const goal = archivedWritePending ? archivePending : currentGoal;
  const milestonesWithChanges = new Set(pendingChanges.flatMap(item => item.status === 'PENDING' && item.target.type === 'MILESTONE' && item.target.id ? [item.target.id] : []));

  const goalTarget = { kind: 'goal' as const, id: goalId, name: goal.name, version: goal.version };
  const primaryActions = goal.allowedActions.filter(action => action === 'RESUME');
  const secondaryActions = goal.allowedActions.filter(action => action !== 'RESUME' && action !== 'ARCHIVE' && action !== 'UNARCHIVE');
  const menuEntries = goalLifecycleMenuEntries({ goalId, target: goalTarget, allowed: secondaryActions, onApplied: onLifecycleApplied });
  if (goal.allowedActions.includes('DELETE') || goal.blockedActions?.some(item => item.action === 'DELETE')) {
    menuEntries.push({ id: 'DELETE', label: '永久删除', render: menu =>
      <RouteDeletionDialog goalId={goalId} target={goalTarget} menu={menu}
        onDeleted={({ name }) => onGoalDeleted(name)} /> });
  }
  const routeIsEmpty = phases.length === 0 && milestones.length === 0;
  return <main className={`page-frame goal-page goal-detail-page ${routeIsEmpty ? 'goal-detail-empty-route' : 'goal-detail-populated-route'}`}
    data-goal-status={goal.status}>
    <nav aria-label="当前位置" className="goal-breadcrumb">
      <Link to="/goals" search={returnSearch} resetScroll={false}>目标</Link><span aria-hidden="true">/</span><span>{goal.name}</span>
    </nav>
    <ConnectionReadStatus time={detail.dataUpdatedAt} />
    {detail.error && <Feedback error={detail.error} retry={() => void detail.refetch()} />}
    <header className="goal-detail-heading">
      <div className="goal-lifecycle-heading">
        <div className="goal-title-row">
          <h1 className="page-title" ref={heading} tabIndex={-1}>{goal.name}</h1>
          <StatusBadge className="goal-badge" status={goal.status} detail>{goalStatuses[goal.status]}</StatusBadge>
          {goal.archivedAt && <StatusBadge className="goal-badge" status="ARCHIVED" detail>已归档</StatusBadge>}
        </div>
        <div className="goal-lifecycle-controls">
          <GoalLifecycleActions goalId={goalId} target={goalTarget} allowed={primaryActions} onApplied={onLifecycleApplied} />
          <GoalArchiveAction key={goalId} goal={goal} onPending={setArchivePending}
            showToast={showToast} dismissToast={dismissToast} />
          <fieldset disabled={archivedWritePending} className="contents">
            <GoalCompletionAction key={goalId} goal={goal} />
          </fieldset>
          <GoalActionsMenu key={goalId} label="目标更多操作" entries={menuEntries} />
        </div>
      </div>
      <div className="goal-detail-meta">
        <span className="goal-priority-pill">优先级 {priorities[goal.priority]}</span>
        <span className="goal-deadline-meta"><Calendar size={16} aria-hidden="true" />截止 {goal.deadlineDate ?? '未设置'}</span>
        {goal.deadlineHint && <span className={goal.deadlineHint.kind === 'OVERDUE' ? 'goal-overdue' : 'muted'}>
          {deadlineHint(goal.deadlineHint)}
        </span>}
      </div>
    </header>
    {deletionNotice?.goalId === goalId && <p className="goal-deletion-success" role="status">{deletionNotice.text}</p>}
    <div className="goal-detail-grid">
      <div className="goal-detail-main" role="region" aria-label="目标路线">
        {goal.status === 'COMPLETED' && <GoalCompletionBanner changedAt={goal.statusChangedAt} />}
        <GoalPendingChanges key={goalId} changes={pendingChanges} phases={phases} milestones={milestones} />
        <Milestones goalId={goalId} phases={phases} milestones={milestones} pending={milestonesWithChanges}
          onDeleted={onRouteDeleted} onApplied={onLifecycleApplied} />
        <section className="goal-section panel">
          <h2>阶段路线</h2>
          {phases.length === 0
            ? <p className="muted goal-empty-section">还没有阶段路线</p>
            : <PhaseRoute phases={phases} renderPhase={phase =>
              <PhaseDetails goalId={goalId} phase={phase} phases={phases} milestones={milestones} onDeleted={onRouteDeleted} />} />}
        </section>
      </div>
      <StickySidebar className="goal-detail-sidebar" label="目标进度、属性与变更历史">
        <GoalProgress progress={detail.data.progress} />
        <GoalAttributes data={goal} />
        <HistoryCard key={goalId} type="GOAL" id={goalId} entries={detail.data.recentHistory} />
      </StickySidebar>
    </div>
    <DesignToast toast={toast} dismiss={dismissToast} />
  </main>;
}


function GoalProgress({ progress }: { progress: GoalDetail['progress'] }) {
  const { phaseCounts: phases, milestoneCounts: milestones, tasks } = progress;
  const milestoneTotal = milestones.achieved + milestones.paused + milestones.notAchieved;
  const phaseTotal = phases.notStarted + phases.inProgress + phases.completed + phases.cancelled;
  const phaseGroups = [
    { state: 'completed', count: phases.completed, label: '已完成' },
    { state: 'active', count: phases.inProgress, label: '进行中' },
    { state: 'not-started', count: phases.notStarted, label: '未开始' },
    { state: 'cancelled', count: phases.cancelled, label: '已取消' },
  ].filter(group => group.count > 0);
  const phaseText = phaseGroups.map(group => group.label + ' ' + group.count).join(' · ');
  return <section className="goal-section panel">
    <h2>进度</h2>
    <dl className="goal-progress">
      {phaseTotal + milestoneTotal + tasks.total === 0
        ? <div><dd className="muted">阶段 0 · 里程碑 0 · 关联任务 0</dd></div>
        : <>
          <div className="goal-progress-row">
            <dt>阶段</dt><dd>{phaseText || '0'}</dd>
            {phaseTotal > 0 && <dd className="goal-phase-progress" aria-hidden="true">
              {phaseGroups.flatMap(group => phaseTotal <= 24
                ? Array.from({ length: group.count }, (_, index) =>
                  <span key={group.state + index} data-state={group.state} />)
                : <span key={group.state} data-state={group.state} style={{ flexGrow: group.count }} />)}
            </dd>}
          </div>
          <div className="goal-progress-row goal-milestone-progress">
            <dt>里程碑</dt><dd>{milestones.achieved} / 共 {milestoneTotal} · 已达成</dd>
            <dd aria-hidden="true"><DetailProgressBar done={milestones.achieved} total={milestoneTotal} /></dd>
          </div>
          <div className="goal-progress-row goal-task-progress">
            <dt>关联任务</dt><dd>{tasks.done} / {tasks.total} 项已完成</dd>
            <dd aria-hidden="true"><DetailProgressBar done={tasks.done} total={tasks.total} /></dd>
          </div>
        </>}
      <div className="goal-investment-pair">
        <div><dt>累计投入</dt><dd data-unrecorded={progress.totalInvestmentSeconds === null || undefined}>
          {investment(progress.totalInvestmentSeconds)}
        </dd></div>
        <div><dt>本月</dt><dd data-unrecorded={progress.monthInvestmentSeconds === null || undefined}>
          {investment(progress.monthInvestmentSeconds)}
        </dd></div>
      </div>
    </dl>
  </section>;
}

function DetailProgressBar({ done, total, gap = 6 }: { done: number; total: number; gap?: number }) {
  return total <= 24
    ? <GoalProgressBar done={done} total={total} gap={gap} />
    : <span className="goal-progress-bar" aria-hidden="true">
      <span><span className="goal-progress-fill" style={{ width: (done / total) * 100 + '%' }} /></span>
    </span>;
}

function GoalAttributes({ data }: { data: GoalDetail['goal'] }) {
  const [expanded, setExpanded] = useState(false);
  const [impact, setImpact] = useState<string>();
  return <section className="goal-section panel">
    <div className="goal-edit-heading">
      <h2>目标属性</h2>
      {expanded && data.allowedActions.includes('UPDATE') && <GoalEditDialog title="编辑目标属性" triggerText="编辑目标属性"
        target={{ kind: 'goal', id: data.goalId }} data={data} goalId={data.goalId}
        onSaved={(counts, fields) => {
          setImpact(counts ? goalImpactMessage(counts, fields) : undefined);
          if (counts) setExpanded(true);
        }} />}
    </div>
    <dl className="goal-attributes">
      <Attribute label="说明" value={data.description} />
      <Attribute label="期望成果" value={data.expectedOutcome} />
      <Attribute label="完成标准" value={data.completionCriteria} />
      {expanded && <>
        <Attribute label="当前水平" value={data.currentLevel} />
        <Attribute label="资源限制" value={data.resourceLimits} />
        <Attribute label="优先级" value={priorities[data.priority]} />
        <Attribute label="截止日期" value={data.deadlineDate} />
      </>}
    </dl>
    {impact && <Feedback>{impact}</Feedback>}
    <button className="list-plain-button goal-attribute-toggle" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {expanded ? '收起属性' : '查看全部属性'}<ChevronDown size={16} aria-hidden="true" />
    </button>
  </section>;
}

function Attribute({ label, value }: { label: string; value: string | null }) {
  return <div><dt>{label}</dt><dd className={value ? undefined : 'muted'}>{value || '未填写'}</dd></div>;
}

function Milestones({ goalId, phases, milestones, pending, onDeleted, onApplied }: {
  goalId: string; phases: Phase[]; milestones: Milestone[]; pending: Set<string>; onDeleted: RouteDeleted;
  onApplied: (message: string) => void;
}) {
  return <section className="goal-section panel goal-milestone-section">
    <div className="goal-milestone-title"><h2>里程碑</h2>
      {milestones.length > 0 && <small className="muted">已达成 {milestones.filter(item => item.status === 'ACHIEVED').length}
        {' / 共 ' + milestones.filter(item => item.status !== 'CANCELLED').length}</small>}
    </div>
    {milestones.length === 0 && <p className="muted goal-empty-section">还没有里程碑</p>}
    {milestones.map((milestone, index) => <MilestoneDetails key={milestone.milestoneId}
      goalId={goalId} phases={phases} milestones={milestones} milestone={milestone}
      pending={pending.has(milestone.milestoneId)} initiallyOpen={index === 0} onDeleted={onDeleted} onApplied={onApplied} />)}
  </section>;
}

function MilestoneDetails({ goalId, phases, milestones, pending, onDeleted, onApplied, milestone, initiallyOpen }: {
  goalId: string;
  phases: Phase[];
  milestones: Milestone[];
  pending: boolean;
  onDeleted: RouteDeleted;
  onApplied: (message: string) => void;
  milestone: Milestone;
  initiallyOpen: boolean;
}) {
  const target = { kind: 'milestone' as const, id: milestone.milestoneId, name: milestone.name, version: milestone.version };
  const entries: GoalMenuEntry[] = [];
  if (milestone.allowedActions.includes('UPDATE_INFO')) {
    entries.push({ id: 'UPDATE_INFO', label: '编辑名称与说明', render: menu =>
      <GoalEditDialog goalId={goalId} target={target} data={milestone} title="编辑里程碑" triggerText="编辑名称与说明" menu={menu} /> });
  }
  entries.push(...goalLifecycleMenuEntries({ goalId, target, allowed: milestone.allowedActions, onApplied }));
  if (milestone.allowedActions.includes('UNDO_ACHIEVEMENT')) {
    entries.push({ id: 'UNDO_ACHIEVEMENT', label: '纠正达成', render: menu => <MilestoneEvidenceActions milestone={milestone} menu={menu} /> });
  }
  if (milestone.allowedActions.includes('DELETE') || milestone.blockedActions.some(action => action.action === 'DELETE' && action.reason !== 'GOAL_CANCELLED')) {
    entries.push({ id: 'DELETE', label: '永久删除', render: menu => <RouteDeletionDialog goalId={goalId}
      target={target} onDeleted={onDeleted} menu={menu} /> });
  }
  return <details className="goal-milestone" open={initiallyOpen || undefined}>
      <summary>
        <ChevronRight className="goal-milestone-chevron" size={14} aria-hidden="true" />
        <strong>{milestone.name}</strong>
        <small className="muted goal-milestone-date">
          {phases.find(phase => phase.phaseId === milestone.phaseId)?.name ?? '未归入阶段'}
          {milestone.achievedAt
            ? ' · ' + new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric' }).format(new Date(milestone.achievedAt)) + ' 已达成'
            : milestone.expectedDate && ' · 预计 ' + new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric' }).format(new Date(milestone.expectedDate + 'T00:00:00'))}
        </small>
        <span className="goal-milestone-status">
          <StatusBadge className={milestone.status === "NOT_ACHIEVED" ? "goal-milestone-badge-open" : undefined} status={milestone.status}>{milestoneStatuses[milestone.status]}</StatusBadge>
          {pending && <span className="pending-change-badge">有待确认变更</span>}
          {milestone.evidenceModifiedAfterAchievement && <small className="goal-evidence-warning">证明在达成后有修改</small>}
        </span>
        <span className="goal-milestone-evidence">
          <small className="muted">成果条件 {evidenceCount(milestone.evidenceSummary)}</small>
          <DetailProgressBar done={milestone.evidenceSummary.valid} total={milestone.evidenceSummary.total}
            gap={milestone.evidenceSummary.total <= 2 ? 6 : 2} />
        </span>
      </summary>
      <div className="goal-milestone-body">
        {milestone.description && <p>{milestone.description}</p>}
        <EvidenceConditions conditions={milestone.conditions} milestone={milestone} milestones={milestones} />
        {milestone.evidenceProblem && <p className="goal-evidence-warning">当前证明存在问题；已达成状态不会自动撤销</p>}
        <div className="goal-milestone-actions">
          {!milestone.allowedActions.includes('UNDO_ACHIEVEMENT') && <MilestoneEvidenceActions milestone={milestone} />}
          <GoalActionsMenu label={`里程碑「${milestone.name}」更多操作`} entries={entries} />
        </div>
      </div>
    </details>;
}

function PhaseDetails({ goalId, phase, phases, milestones, onDeleted }: {
  goalId: string; phase: Phase; phases: Phase[]; milestones: Milestone[]; onDeleted: RouteDeleted;
}) {
  function names(ids: string[]) {
    return ids.map(id => phases.find(item => item.phaseId === id)).filter(item => item !== undefined)
      .map(item => item.name + '（' + phaseStatuses[item.status] + '）');
  }

  const trigger = useRef<HTMLButtonElement>(null);
  const previous = names(phase.predecessorPhaseIds);
  const next = names(phase.successorPhaseIds);
  const linked = milestones.filter(milestone => phase.milestoneIds.includes(milestone.milestoneId));
  return <Dialog>
    <DialogTrigger asChild>
      <button ref={trigger} type="button" className="goal-phase-trigger">
        <span className="goal-node-heading"><strong>{phase.name}</strong><StatusBadge className="goal-badge" status={phase.status} detail={phase.status === 'COMPLETED'}>{phaseStatuses[phase.status]}</StatusBadge></span>
        {phase.evidenceSummary.total > 0 && <small className="muted">退出条件 {evidenceCount(phase.evidenceSummary)}</small>}
      </button>
    </DialogTrigger>
    <DialogContent className="goal-phase-dialog" aria-describedby={undefined} showCloseButton={false}
      onCloseAutoFocus={event => {
        event.preventDefault();
        trigger.current?.focus({ preventScroll: true });
      }}>
      <div className="goal-title-row">
        <DialogTitle>{phase.name}</DialogTitle><StatusBadge className="goal-badge" status={phase.status}>{phaseStatuses[phase.status]}</StatusBadge>
        <DialogClose className="list-plain-button goal-phase-close" aria-label="关闭"><X size={17} /></DialogClose>
      </div>
      {phase.description && <p>{phase.description}</p>}
      <section><h3>前驱阶段</h3><p>{previous.join('、') || '无'}</p></section>
      <section><h3>后继阶段</h3><p>{next.join('、') || '无'}</p></section>
      <section>
        <h3>退出条件</h3>
        {phase.exitConditions.length > 0 ? <EvidenceConditions conditions={phase.exitConditions} milestones={milestones} /> : <p className="muted">还没有退出条件</p>}
      </section>
      <section>
        <h3>归入本阶段的里程碑</h3>
        {linked.length > 0 ? <ul>{linked.map(item => <li className="goal-node-heading" key={item.milestoneId}>
          {item.name}<StatusBadge className="goal-badge" status={item.status}>{milestoneStatuses[item.status]}</StatusBadge>
        </li>)}</ul> : <p className="muted">无</p>}
      </section>
      <div className="goal-phase-actions">
      {phase.allowedActions.includes('UPDATE_INFO') && <GoalEditDialog goalId={goalId}
        target={{ kind: 'phase', id: phase.phaseId }} data={phase}
        title="编辑阶段" triggerText="编辑名称与说明" />}
      {(phase.allowedActions.includes('DELETE') || phase.blockedActions.some(action => action.action === 'DELETE' && action.reason !== 'GOAL_CANCELLED')) && <RouteDeletionDialog
        goalId={goalId} target={{ kind: 'phase', id: phase.phaseId, name: phase.name }} onDeleted={onDeleted} />}
      </div>
    </DialogContent>
  </Dialog>;
}
