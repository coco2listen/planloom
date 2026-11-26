import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { StatusBadge } from '../../../components/common/StatusBadge';
import { Link, useLocation, useNavigate, useRouter } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { DeletionNoticeContext, DesignToast, useDesignToast } from '../../../components/common/DesignFeedback';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useContext, useId, useLayoutEffect, useRef, useState } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { Badge } from '../../../components/reui/badge';
import { StickySidebar } from '../../../components/common/StickySidebar';
import { Button } from '../../../components/ui/button';
import { Skeleton } from '../../../components/ui/skeleton';
import { ProblemError } from '../../../lib/http';
import { EntityHistory } from '../../audit/components/EntityHistory';
import { statsQueryKey } from '../../stats/api/stats';
import { archivePending, useGoalArchive } from '../api/archive';
import { useGoalDetail } from '../api/goals';
import { GoalCompletionAction, goalCompletionMenuEntry } from '../components/GoalCompletionAction';
import { GoalEditDialog } from '../components/GoalEditDialog';
import { GoalArchiveAction, GoalArchiveFeedback } from '../components/GoalArchiveAction';
import { GoalActionsMenu, type GoalMenuEntry } from '../components/GoalActionsMenu';
import { PhaseRoute } from '../components/PhaseRoute';
import { GoalPhasePanel } from '../components/GoalPhasePanel';
import { GoalLifecycleActions, goalLifecycleMenuEntries } from '../components/GoalLifecycleActions';
import { GoalDeletionDialog } from '../components/GoalDeletionDialog';
import { GoalPendingChanges, GoalPendingReviewResult } from '../components/GoalPendingChanges';
import { GoalProgress } from '../components/GoalProgress';
import { GoalTasks } from '../components/GoalTasks';
import { EvidenceConditions } from '../components/OutcomeEvidence';
import { MilestoneEvidenceActions } from '../components/MilestoneEvidenceActions';
import type { GoalPendingChange } from '../types/pending-changes';
import {
  goalStatuses, milestoneStatuses, priorities, type GoalDetail, type GoalList, type Milestone, type Phase,
} from '../types/goal';
import { dateLabel, deadlineHint } from './goal-display';
import { readGoalListView } from './goal-list-state';
import './goal.css';
import './goal-detail.css';

type RouteDeleted = (target: { kind: 'phase' | 'milestone'; name: string }) => void;
type ReviewSelection = 'closed' | 'summary' | GoalPendingChange;

export function GoalDetailPage({ goalId, openPendingReview = false }: { goalId: string; openPendingReview?: boolean }) {
  const detail = useGoalDetail(goalId);
  const cache = useQueryClient();
  const navigate = useNavigate();
  const router = useRouter();
  const locationKey = useLocation({ select: location => location.state.__TSR_key });
  const announceDeletion = useContext(DeletionNoticeContext);
  const archive = useGoalArchive();
  const { toast, showToast, dismissToast } = useDesignToast();

  function focusArchive() {
    (document.getElementById('goal-archive-action') ?? heading.current)?.focus({ preventScroll: true });
  }

  function onLifecycleApplied(message: string) {
    showToast({ kind: 'success', message });
  }

  async function onGoalDeleted(name: string) {
    cache.setQueriesData<GoalList>({ queryKey: ['goals', 'list'] }, list => {
      if (!list?.items.some(item => item.goalId === goalId)) return list;
      return { items: list.items.filter(item => item.goalId !== goalId), total: list.total - 1 };
    });
    if (router.history.location.state.__TSR_key === locationKey) {
      await navigate({ to: '/goals', search: returnSearch, replace: true, resetScroll: false,
        state: { deletedGoal: { id: goalId, name } } });
    } else {
      announceDeletion('已删除目标「' + name + '」');
    }
    void cache.invalidateQueries({ queryKey: statsQueryKey });
    for (const key of ['goals', 'tasks', 'rules', 'decisions', 'pending-changes', 'app-shell']) {
      void cache.invalidateQueries({ queryKey: [key] });
    }
  }
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [goalId]);
  const heading = useRef<HTMLHeadingElement>(null);
  const sidebar = useRef<HTMLDivElement>(null);
  const reviewTrigger = useRef<HTMLButtonElement>(null);
  const reviewNotice = useRef<HTMLDivElement>(null);
  const reviewContainer = useRef<HTMLDivElement>(null);
  const [expandedMilestones, setExpandedMilestones] = useState<Record<string, boolean>>({});
  const [reviewSelection, setReviewSelection] = useState<ReviewSelection>();
  const [focusReview, setFocusReview] = useState(true);
  const [reviewResults, setReviewResults] = useState<GoalPendingChange[]>([]);
  const [reviewLocked, setReviewLocked] = useState(false);
  const pending = (detail.data?.pendingChanges ?? []).filter(item => item.status === 'PENDING' &&
    !reviewResults.some(result => result.pendingChangeId === item.pendingChangeId));
  const lastReview = reviewResults.at(-1);

  useLayoutEffect(() => {
    if (!detail.data || reviewSelection !== undefined) return;
    const pending = detail.data.pendingChanges.filter(item => item.status === 'PENDING');
    setReviewSelection(openPendingReview ? initialReviewSelection(pending) : 'closed');
  }, [detail.data, openPendingReview, reviewSelection]);

  useLayoutEffect(() => {
    if (!lastReview || lastReview.status === 'INVALIDATED' || reviewSelection !== 'summary' || pending.length !== 0) return;
    setReviewSelection('closed');
    if (focusReview) reviewNotice.current?.focus();
  }, [lastReview, reviewSelection, pending.length, focusReview]);

  function toggleMilestone(id: string, open: boolean) {
    setExpandedMilestones(current => ({ ...current, [id]: open }));
  }

  function viewMilestone(id: string) {
    toggleMilestone(id, true);
    document.getElementById(milestoneTriggerId(id))?.focus();
  }

  function onRouteDeleted({ kind, name }: Parameters<RouteDeleted>[0]) {
    const label = kind === 'phase' ? '阶段' : '里程碑';
    announceDeletion('已永久删除' + label + '「' + name + '」');
    void cache.invalidateQueries({ queryKey: ['entity-history', 'GOAL', goalId] });
    void cache.invalidateQueries({ queryKey: ['decisions'] });
    void cache.invalidateQueries({ queryKey: ['app-shell'] });
    void cache.invalidateQueries({ queryKey: ['goals'] }).then(() => {
      if (router.history.location.state.__TSR_key === locationKey && document.activeElement === document.body) {
        heading.current?.focus({ preventScroll: true });
      }
    });
  }
  const previous = readGoalListView();
  const returnSearch = previous?.selected === goalId ? previous.search : {};
  const notFound = detail.error instanceof ProblemError && detail.error.status === 404;
  if (!detail.data || notFound) {
    return <main className="page-frame goal-page goal-detail-page" aria-busy={detail.isFetching}>
      <nav aria-label="当前位置" className="goal-breadcrumb">
        <Link to="/goals" search={returnSearch} resetScroll={false} aria-label="返回目标列表">
          <ChevronLeft size={14} aria-hidden="true" />目标
        </Link>
      </nav>
      <ConnectionReadStatus time={detail.dataUpdatedAt} />
      {notFound ? <section className="goal-detail-not-found">
        <h1 className="page-title">未找到目标</h1>
        <Button variant="outline" type="button" disabled={detail.isFetching}
          onClick={() => void detail.refetch()}>{detail.isFetching ? '正在读取…' : '重新读取'}</Button>
      </section> : detail.error ? <Feedback error={detail.error} retry={() => void detail.refetch()} /> : <GoalDetailLoading />}
    </main>;
  }
  const { goal: currentGoal, phases, milestones } = detail.data;
  const pendingArchive = archivePending(archive.entries[goalId]);
  const goal = pendingArchive ?? currentGoal;
  const milestonesWithChanges = new Set(pending.flatMap(item =>
    item.target.type === 'MILESTONE' && item.target.id ? [item.target.id] : []));

  const goalTarget = { kind: 'goal' as const, id: goalId, name: goal.name, version: goal.version };
  const primaryActions = goal.allowedActions.filter(action => action === 'RESUME');
  const secondaryActions = goal.allowedActions.filter(action => action !== 'RESUME');
  const menuEntries = goalLifecycleMenuEntries({ goalId, target: goalTarget, allowed: secondaryActions, onApplied: onLifecycleApplied });
  if (goal.allowedActions.includes('COMPLETE')) {
    menuEntries.unshift(goalCompletionMenuEntry({ goal, onApplied: onLifecycleApplied }));
  }
  if (goal.allowedActions.includes('DELETE') || goal.blockedActions?.some(item => item.action === 'DELETE')) {
    const blockedSuggestion = goal.allowedActions.includes('CANCEL') ? '可先取消目标，再归档。'
      : goal.allowedActions.includes('ARCHIVE') ? '可归档此目标。' : undefined;
    menuEntries.push({ id: 'DELETE', label: '删除目标', render: menu =>
      <GoalDeletionDialog goalId={goalId} target={goalTarget} menu={menu} blockedSuggestion={blockedSuggestion}
        onDeleted={({ name }) => void onGoalDeleted(name)} /> });
  }
  const routeIsEmpty = phases.length === 0 && milestones.length === 0;
  const initialSelection = initialReviewSelection(pending);
  const selection = reviewSelection ?? 'closed';
  const activeReview = selection !== 'closed';

  function selectReview(next: ReviewSelection) {
    setFocusReview(true);
    setReviewSelection(next);
  }

  function closeReview() {
    setReviewSelection('closed');
    (reviewTrigger.current ?? heading.current)?.focus();
  }

  function closeSelectedReview() {
    if (pending.length > 1 || (typeof selection === 'object' && selection.status !== 'PENDING' && pending.length > 0)) {
      selectReview('summary');
    } else closeReview();
  }

  function onReviewResult(result: GoalPendingChange) {
    if (result.status === 'PENDING') return;
    setFocusReview(Boolean(reviewContainer.current?.contains(document.activeElement)));
    setReviewResults(previous => [...previous.filter(item => item.pendingChangeId !== result.pendingChangeId), result]);
    void cache.invalidateQueries({ queryKey: ['entity-history', 'GOAL', goalId] });
    if (result.status === 'INVALIDATED') {
      setReviewSelection(result);
    } else {
      setReviewSelection('summary');
    }
  }

  return <main className="page-frame goal-page goal-detail-page" data-goal-status={goal.status}>
    <nav aria-label="当前位置" className="goal-breadcrumb">
      <Link to="/goals" search={returnSearch} resetScroll={false}><ChevronLeft size={14} aria-hidden="true" />目标</Link>
    </nav>
    <ConnectionReadStatus time={detail.dataUpdatedAt} />
    {detail.error && <Feedback error={detail.error} retry={() => void detail.refetch()} />}
    <header className="goal-detail-heading">
      <div className="goal-lifecycle-heading">
        <div className="goal-title-row">
          <h1 className="page-title" ref={heading} tabIndex={-1}>{goal.name}</h1>
          {goal.status === 'ACTIVE' ? <span className="goal-detail-status">{goalStatuses[goal.status]}</span>
            : <StatusBadge className="goal-badge" status={goal.status} detail>{goalStatuses[goal.status]}</StatusBadge>}
          {goal.archivedAt && <StatusBadge className="goal-badge" status="ARCHIVED" detail>已归档</StatusBadge>}
        </div>
        <div className="goal-lifecycle-controls">
          <GoalLifecycleActions goalId={goalId} target={goalTarget} allowed={primaryActions} onApplied={onLifecycleApplied} />
          <GoalArchiveAction archive={archive} goal={goal} fallbackFocus={focusArchive} />
          <GoalCompletionAction key={goalId} goal={goal} disabled={Boolean(pendingArchive)} onApplied={message => {
            onLifecycleApplied(message);
            window.setTimeout(() => heading.current?.focus({ preventScroll: true }), 0);
          }} />
          <GoalActionsMenu key={goalId} label="目标更多操作" entries={menuEntries} />
        </div>
      </div>
      <div className="goal-detail-meta">
        <span className="goal-priority-pill">优先级 {priorities[goal.priority]}</span>
        {goal.deadlineDate && <time className="goal-deadline-meta" dateTime={goal.deadlineDate}>截止 {dateLabel(goal.deadlineDate)}</time>}
        {goal.deadlineHint && goal.deadlineHint.kind !== 'DAYS_LEFT' && <span className={goal.deadlineHint.kind === 'OVERDUE' ? 'goal-overdue' : 'muted'}>
          {deadlineHint(goal.deadlineHint)}
        </span>}
      </div>
    </header>
    <GoalProgress progress={detail.data.progress} />
    <div className="goal-detail-grid">
      <div className="goal-detail-main">
        <div className="goal-detail-main" role="region" aria-label="目标路线">
          <section className="goal-route-section" aria-label="阶段路线">
            <header className="goal-route-heading ui-theme">
              <h2>{routeIsEmpty ? '阶段路线与里程碑' : '阶段路线'}</h2>
              {pending.length > 0 && <Button type="button" size="sm" variant="pill-neutral" ref={reviewTrigger}
                className="goal-review-trigger" aria-expanded={activeReview} aria-controls="goal-pending-review"
                disabled={reviewLocked}
                onClick={() => activeReview ? closeReview() : selectReview(initialSelection)}>
                待确认变更 {pending.length}
              </Button>}
            </header>
            {phases.length === 0
              ? <p className="muted">{routeIsEmpty ? '尚未规划阶段或里程碑' : '尚未规划阶段'}</p>
              : <PhaseRoute phases={phases} renderPhase={phase => <GoalPhasePanel goalId={goalId} phase={phase}
                phases={phases} milestones={milestones} sidebar={sidebar} onViewMilestone={viewMilestone} onDeleted={onRouteDeleted}
                onApplied={onLifecycleApplied} />} />}
          </section>
          {!routeIsEmpty && <Milestones goalId={goalId} phases={phases} milestones={milestones}
            pending={milestonesWithChanges} expanded={expandedMilestones} onToggle={toggleMilestone} onDeleted={onRouteDeleted} onApplied={onLifecycleApplied} />}
        </div>
        <GoalTasks goalId={goalId} />
      </div>
      <StickySidebar className="goal-detail-sidebar" label="目标属性与变更历史">
        <div className="goal-detail-side-content" ref={sidebar}>
          {lastReview && <GoalPendingReviewResult result={lastReview} notice={reviewNotice} />}
          <div id="goal-pending-review" ref={reviewContainer} hidden={!activeReview}>
            {activeReview && <GoalPendingChanges selection={selection} changes={pending} phases={phases} milestones={milestones}
              focusSelection={focusReview} onSelect={selectReview} onClose={selection === 'summary' ? closeReview : closeSelectedReview}
              onResult={onReviewResult} onLockChange={setReviewLocked} />}
          </div>
          <GoalAttributes key={'attributes-' + goalId} data={goal} />
          <EntityHistory key={'history-' + goalId} type="GOAL" id={goalId} />
        </div>
      </StickySidebar>
    </div>
    <GoalArchiveFeedback archive={archive} goalId={goalId} prepareFocus={() => focusArchive}>
      <DesignToast toast={toast} dismiss={dismissToast} />
    </GoalArchiveFeedback>
  </main>;
}

function initialReviewSelection(changes: GoalPendingChange[]) {
  return changes.length === 1 ? changes[0] : 'summary';
}

function GoalDetailLoading() {
  return <div className="goal-detail-loading">
    <p role="status" className="sr-only">正在读取目标…</p>
    <Skeleton className="h-8 w-48" />
    <Skeleton className="h-16 w-full" />
    <div className="flex gap-4">
      <Skeleton className="h-14 flex-1" /><Skeleton className="h-14 flex-1" /><Skeleton className="h-14 flex-1" />
    </div>
    <Skeleton className="h-28 w-full" />
  </div>;
}

function GoalAttributes({ data }: { data: GoalDetail['goal'] }) {
  const [expanded, setExpanded] = useState(false);
  const [impact, setImpact] = useState<string>();
  const trigger = useRef<HTMLButtonElement>(null);
  const attributesId = useId();
  return <section className="goal-detail-attributes">
    <div className="goal-edit-heading">
      <h2><button className="goal-attribute-trigger" ref={trigger} type="button" aria-expanded={expanded}
        aria-controls={attributesId} onClick={() => setExpanded(!expanded)}>目标属性</button></h2>
      {data.allowedActions.includes('UPDATE') && <GoalEditDialog title="编辑目标属性" triggerText="编辑目标属性"
        triggerHidden={!expanded} onResume={() => setExpanded(true)}
        target={{ kind: 'goal', id: data.goalId }} data={data} goalId={data.goalId}
        onSaved={({ impact }) => {
          setImpact(impact);
          if (impact) setExpanded(true);
        }} />}
    </div>
    <div className="goal-attribute-content" id={attributesId} hidden={!expanded}>
      <dl className="goal-attributes">
        <Attribute label="说明" value={data.description} />
        <Attribute label="期望成果" value={data.expectedOutcome} />
        <Attribute label="完成标准" value={data.completionCriteria} locked={data.status === 'COMPLETED'} />
        <Attribute label="当前水平" value={data.currentLevel} />
        <Attribute label="资源限制" value={data.resourceLimits} />
        <Attribute label="优先级" value={priorities[data.priority]} />
        <Attribute label="截止日期" value={data.deadlineDate ? dateLabel(data.deadlineDate) : null} />
      </dl>
      {impact && <Feedback>{impact}</Feedback>}
      <button className="goal-attribute-trigger" type="button" onClick={() => {
        setExpanded(false);
        trigger.current?.focus();
      }}>收起属性</button>
    </div>
  </section>;
}

function Attribute({ label, value, locked }: { label: string; value: string | null; locked?: boolean }) {
  return <div><dt>{label}</dt><dd className={value ? undefined : 'muted'}>
    {value || '未填写'}{locked && <span className="text-muted-foreground"> · 已锁定</span>}
  </dd></div>;
}

function milestoneTriggerId(id: string) {
  return 'goal-milestone-trigger-' + id;
}

function Milestones({ goalId, phases, milestones, pending, expanded, onToggle, onDeleted, onApplied }: {
  goalId: string;
  phases: Phase[];
  milestones: Milestone[];
  pending: Set<string>;
  expanded: Record<string, boolean>;
  onToggle: (id: string, open: boolean) => void;
  onDeleted: RouteDeleted;
  onApplied: (message: string) => void;
}) {
  return <section className="goal-milestone-section" aria-labelledby="goal-milestone-title">
    <h2 id="goal-milestone-title">里程碑</h2>
    {milestones.length === 0 && <p className="muted">尚未规划里程碑</p>}
    {milestones.map((milestone, index) => <MilestoneDetails key={milestone.milestoneId}
      goalId={goalId} phases={phases} milestones={milestones} milestone={milestone}
      pending={pending.has(milestone.milestoneId)} open={expanded[milestone.milestoneId] ?? index === 0}
      onToggle={() => onToggle(milestone.milestoneId, !(expanded[milestone.milestoneId] ?? index === 0))}
      onDeleted={onDeleted} onApplied={onApplied} />)}
  </section>;
}

function MilestoneDetails({ goalId, phases, milestones, pending, onDeleted, onApplied, milestone, open, onToggle }: {
  goalId: string;
  phases: Phase[];
  milestones: Milestone[];
  pending: boolean;
  onDeleted: RouteDeleted;
  onApplied: (message: string) => void;
  milestone: Milestone;
  open: boolean;
  onToggle: () => void;
}) {
  const target = { kind: 'milestone' as const, id: milestone.milestoneId, name: milestone.name, version: milestone.version };
  const entries: GoalMenuEntry[] = [];
  if (milestone.allowedActions.includes('UPDATE_INFO')) {
    entries.push({ id: 'UPDATE_INFO', label: '编辑名称与说明', render: menu =>
      <GoalEditDialog goalId={goalId} target={target} data={milestone} title="编辑里程碑" triggerText="编辑名称与说明" menu={menu} /> });
  }
  entries.push(...goalLifecycleMenuEntries({ goalId, target, allowed: milestone.allowedActions, onApplied }));
  if (milestone.allowedActions.includes('UNDO_ACHIEVEMENT')) {
    entries.push({ id: 'UNDO_ACHIEVEMENT', label: '纠正达成', render: menu => <MilestoneEvidenceActions milestone={milestone} phases={phases} menu={menu} onApplied={onApplied} /> });
  }
  if (milestone.allowedActions.includes('DELETE') || milestone.blockedActions.some(action => action.action === 'DELETE' && action.reason !== 'GOAL_CANCELLED')) {
    entries.push({ id: 'DELETE', label: '永久删除', render: menu => <GoalDeletionDialog goalId={goalId}
      target={target} onDeleted={onDeleted} menu={menu} /> });
  }
  const triggerId = milestoneTriggerId(milestone.milestoneId);
  const bodyId = triggerId + '-body';
  const phase = phases.find(item => item.phaseId === milestone.phaseId);
  const date = milestone.expectedDate?.split('-').map(Number);
  return <div className="goal-milestone" role="group" aria-labelledby={triggerId} data-open={open || undefined}>
    <div className="goal-milestone-overview">
      <button type="button" className="goal-milestone-toggle" id={triggerId} aria-controls={bodyId}
        aria-expanded={open} onClick={onToggle}>
        <ChevronRight className="goal-milestone-chevron" size={14} aria-hidden="true" />
        <strong>{milestone.name}</strong>
      </button>
      <div className="goal-milestone-status">
        {milestone.status === 'NOT_ACHIEVED'
          ? <span className="sr-only">{milestoneStatuses[milestone.status]}</span>
          : <Badge variant={milestone.status === 'ACHIEVED' ? 'success-light' : milestone.status === 'PAUSED' ? 'warning-light' : 'outline'}
            radius="full">{milestoneStatuses[milestone.status]}</Badge>}
        {milestone.evidenceModifiedAfterAchievement && <Badge variant="warning-light" radius="full">证明有修改</Badge>}
        {milestone.status !== 'ACHIEVED' && date && <time className="muted goal-milestone-date" dateTime={milestone.expectedDate ?? undefined}>
          预计 {date[1]} 月 {date[2]} 日</time>}
      </div>
      <GoalActionsMenu label={'里程碑「' + milestone.name + '」更多操作'} entries={entries} />
    </div>
    <div className="goal-milestone-body" id={bodyId} hidden={!open}>
      <p className={phase ? 'sr-only' : 'muted'}>{phase?.name ?? '未归入阶段'}</p>
      {milestone.description && <p>{milestone.description}</p>}
      {pending && <p className="sr-only">有待确认变更</p>}
      <EvidenceConditions conditions={milestone.conditions} milestone={milestone} milestones={milestones} onApplied={onApplied} />
      {milestone.evidenceProblem && <p><Badge variant="warning-light">当前证明存在问题；已达成状态不会自动撤销</Badge></p>}
      {!milestone.allowedActions.includes('UNDO_ACHIEVEMENT')
        && <div className="goal-milestone-actions"><MilestoneEvidenceActions milestone={milestone} phases={phases} onApplied={onApplied} /></div>}
    </div>
  </div>;
}
