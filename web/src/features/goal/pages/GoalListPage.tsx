import { Link, useLocation, useRouter } from '@tanstack/react-router';
import { Calendar, ChevronRight, CircleHelp, Clock3, Copy } from 'lucide-react';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { DesignToast, useDesignToast } from '../../../components/common/DesignFeedback';
import { Feedback } from '../../../components/common/Feedback';
import { StatusBadge } from '../../../components/common/StatusBadge';
import { Button } from '../../../components/ui/button';
import { Skeleton } from '../../../components/ui/skeleton';
import { hasInstalledPlanningIntegration, useGetIntegrationStatus } from '../../integration/api/integration';
import { useListGoals } from '../api/goals';
import { TaskDependencyLock, taskDependencyMessage } from '../../task/components/TaskDependencyLock';
import { GoalListFilters, clearGoalFilters } from '../components/GoalListFilters';
import { goalStatuses, priorities, type GoalListItem, type GoalSearch, type ProgressRatio } from '../types/goal';
import { deadlineHint } from './goal-display';
import { readGoalListView, rememberGoalListView, sameGoalSearch } from './goal-list-state';
import './goal.css';
import './goal-list.css';

const unfiltered = { status: 'all', includeArchived: true } as const;
const planningInstruction = '帮我规划一个目标';

export function GoalListPage({ search, change }: { search: GoalSearch; change: (next: GoalSearch, replace?: boolean) => void }) {
  const goals = useListGoals({ ...search, includeDependencyBlockers: true });
  const router = useRouter();
  const deletion = useLocation({ select: location => location.state.deletedGoal });
  const [deletedGoalId, setDeletedGoalId] = useState(deletion?.id);
  const { toast, showToast, dismissToast } = useDesignToast();
  const heading = useRef<HTMLHeadingElement>(null);
  const previous = readGoalListView();
  const selection = previous && sameGoalSearch(previous.search, search) ? previous : undefined;
  const empty = goals.data?.total === 0 && !goals.isPlaceholderData;
  const allGoals = useListGoals(unfiltered, empty);
  const loading = goals.isPending || goals.isPlaceholderData || (empty && (allGoals.isPending || allGoals.isPlaceholderData));
  const noGoals = empty && allGoals.data?.total === 0;
  const onlySearch = search.q && !search.status && !search.includeArchived && !search.priority && !search.deadline;
  const excludesArchived = search.status === 'all' && !search.includeArchived && !search.q && !search.priority && !search.deadline;
  const focusSearch = () => document.getElementById('goal-search')?.focus({ preventScroll: true });

  const restoredSelection = useRef<string | undefined>(undefined);
  const selectedId = selection?.selected;
  const selectedScroll = selection?.scroll;
  const showDeletion = useEffectEvent((deleted: NonNullable<typeof deletion>) => {
    setDeletedGoalId(deleted.id);
    showToast({ kind: 'success', message: '已永久删除「' + deleted.name + '」' });
    const location = router.state.location;
    router.history.replace(location.href, { ...location.state, deletedGoal: undefined });
  });
  useEffect(() => { if (deletion) showDeletion(deletion); }, [deletion]);

  useLayoutEffect(() => {
    const restoreId = selectedId ?? deletedGoalId;
    const selectedStillExists = goals.data?.items.some(item => item.goalId === selectedId);
    if (!restoreId || goals.isPlaceholderData || !goals.data || (!selectedStillExists && restoreId !== deletedGoalId)) {
      restoredSelection.current = undefined;
      return;
    }
    if (restoredSelection.current === restoreId) return;
    const frame = requestAnimationFrame(() => {
      restoredSelection.current = restoreId;
      const target = selectedStillExists ? document.getElementById('goal-' + selectedId) : heading.current;
      target?.focus({ preventScroll: true });
      window.scrollTo(0, selectedScroll ?? 0);
      if (restoreId === deletedGoalId) setDeletedGoalId(undefined);
    });
    return () => cancelAnimationFrame(frame);
  }, [goals.data, goals.isPlaceholderData, selectedId, selectedScroll, deletedGoalId]);

  useEffect(() => {
    if (!selectedId) return;
    function saveScroll() {
      if (restoredSelection.current !== selectedId || location.pathname.replace(/\/$/, '') !== '/goals') return;
      const view = readGoalListView();
      if (view && sameGoalSearch(view.search, search)) rememberGoalListView({ ...view, scroll: window.scrollY });
    }
    window.addEventListener('scroll', saveScroll, { passive: true });
    return () => window.removeEventListener('scroll', saveScroll);
  }, [search, selectedId]);

  function showDetail(event: MouseEvent, item: GoalListItem) {
    if (event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    rememberGoalListView({ search, selected: item.goalId, scroll: window.scrollY });
  }

  return <main className="page-frame goal-page goal-list-page ui-theme">
    <h1 className="page-title" ref={heading} tabIndex={-1}>目标</h1>
    <ConnectionReadStatus time={goals.dataUpdatedAt} />
    <GoalListFilters search={search} change={change} disabled={goals.isError} />
    <section className="goal-list" aria-label="目标列表" aria-busy={loading}>
      {goals.error && <Feedback error={goals.error} retry={() => void goals.refetch()} />}
      {empty && allGoals.error && <Feedback error={allGoals.error} retry={() => void allGoals.refetch()} />}
      <p className="sr-only" role="status">{loading ? '正在读取目标…' : goals.data ? `共 ${goals.data.total} 个` : ''}</p>
      {goals.data && goals.data.items.length > 0 && <ul className="goal-card-stack" role="list">
        {goals.data.items.map(item => <GoalCard key={item.goalId} item={item} selected={selection?.selected === item.goalId}
          onNavigate={event => showDetail(event, item)} />)}
      </ul>}
      {loading && !goals.data?.items.length && <div className="goal-card-stack" aria-hidden="true">
        {[0, 1, 2].map(index => <Skeleton className="goal-card-skeleton motion-reduce:animate-none" key={index} />)}
      </div>}
      {empty && !loading && !allGoals.error && (noGoals
        ? <GoalsEmptyGuide />
        : <div className="goal-list-empty">
          <h2>没有匹配的目标</h2>
          {onlySearch ? <Button type="button" variant="outline" onClick={() => {
            focusSearch();
            change({ ...search, q: undefined }, true);
          }}>清除搜索</Button> : <Button type="button" variant="outline" onClick={() => {
            focusSearch();
            change(excludesArchived ? { ...search, includeArchived: true } : clearGoalFilters(search));
          }}>{excludesArchived ? '包含已归档' : '清除筛选'}</Button>}
        </div>)}
    </section>
    <DesignToast toast={toast} dismiss={dismissToast} />
  </main>;
}

function GoalCard({ item, selected, onNavigate }: {
  item: GoalListItem;
  selected: boolean;
  onNavigate: (event: MouseEvent) => void;
}) {
  const target = { goalId: item.goalId };
  const overdue = item.deadlineHint?.kind === 'OVERDUE' ? item.deadlineHint : undefined;
  return <li className="goal-card transition-colors motion-reduce:transition-none" data-selected={selected || undefined}>
    <div className="goal-card-identity">
      <div className="goal-card-title">
        <h2>
          <Link id={'goal-' + item.goalId} className="goal-card-link" to="/goals/$goalId" params={target} onClick={onNavigate}>
            {item.name}
          </Link>
        </h2>
        {item.dependencyBlockers && item.dependencyBlockers.length > 0 && <span className="relative z-10 inline-flex shrink-0">
          <TaskDependencyLock message={<ul className="grid gap-1">{item.dependencyBlockers.map(blocker =>
            <li key={blocker.task.id}>{blocker.task.name} · {taskDependencyMessage(blocker.unmetPredecessors)}</li>
          )}</ul>} />
        </span>}
        {item.hasPendingChange && <Link className="goal-card-pending" to="/goals/$goalId" params={target} search={{ review: 'pending' }}
          aria-label={item.name + '：待确认变更'} title="待确认变更" onClick={onNavigate}>
          <CircleHelp size={24} aria-hidden="true" />
        </Link>}
      </div>
      {(item.status !== 'ACTIVE' || item.archived) && <div className="goal-card-status">
        {item.status !== 'ACTIVE' && <StatusBadge status={item.status}>{goalStatuses[item.status]}</StatusBadge>}
        {item.archived && <StatusBadge status="ARCHIVED">已归档</StatusBadge>}
      </div>}
    </div>
    <div className="goal-card-progress">
      {item.milestones.total > 0 && <div className="goal-card-ratio">
        <span>里程碑</span><GoalProgressBar {...item.milestones} />
        <span>{item.milestones.done}/{item.milestones.total}</span>
      </div>}
      {item.tasks.total > 0 && <div className="goal-card-ratio">
        <span>任务</span><progress value={item.tasks.done} max={item.tasks.total} aria-hidden="true" />
        <span>{item.tasks.done}/{item.tasks.total}</span>
      </div>}
    </div>
    <div className="goal-card-fact">
      {item.deadlineDate && <>
        <Calendar aria-hidden="true" size={20} /><span className="sr-only">截止</span>
        <time dateTime={item.deadlineDate} className={overdue ? 'goal-card-overdue' : undefined}>
          {overdue ? deadlineHint(overdue) : item.deadlineDate.replaceAll('-', '.')}
        </time>
      </>}
    </div>
    <div className="goal-card-fact">
      {item.totalInvestmentSeconds !== null && <>
        <Clock3 aria-hidden="true" size={20} /><span className="sr-only">累计投入</span>
        <span>{compactInvestment(item.totalInvestmentSeconds)}</span>
      </>}
    </div>
    <span className="goal-card-priority" data-priority={item.priority}>
      <span className="sr-only">优先级 </span>{priorities[item.priority]}
    </span>
    <ChevronRight className="goal-card-chevron" aria-hidden="true" size={21} />
  </li>;
}

function compactInvestment(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  if (!hours) return `${minutes}m`;
  return minutes % 60 ? `${hours}h ${minutes % 60}m` : `${hours}h`;
}

export function GoalProgressBar({ done, total, gap }: ProgressRatio & { gap?: number }) {
  if (total <= 0) return null;
  return <span className="goal-progress-bar" aria-hidden="true" style={{
    gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))`,
    columnGap: gap ?? Math.min(3, Math.floor(36 / total)),
  }}>
    {Array.from({ length: total }, (_, index) => <span key={index} data-achieved={index < done || undefined} />)}
  </span>;
}

function GoalsEmptyGuide() {
  const integration = useGetIntegrationStatus();
  const installed = hasInstalledPlanningIntegration(integration.data?.data.data);
  const [copyStatus, setCopyStatus] = useState('');

  async function copyPlanningInstruction() {
    try {
      await navigator.clipboard.writeText(planningInstruction);
      setCopyStatus('已复制规划指令');
    } catch {
      setCopyStatus('复制失败，可以手动复制「' + planningInstruction + '」');
    }
  }

  return <section className="goal-list-empty" aria-label="建立第一个目标">
    <h2>还没有任何目标</h2>
    {integration.isPending && <div role="status" className="grid w-full max-w-sm justify-items-center gap-3">
      <span className="sr-only">正在检查 AI 集成…</span>
      <Skeleton className="h-5 w-full motion-reduce:animate-none" />
      <Skeleton className="h-9 w-32 motion-reduce:animate-none" />
    </div>}
    {integration.error && <Feedback error={integration.error} retry={() => void integration.refetch()} />}
    {integration.isSuccess && (installed ? <>
      <p>在 Claude 或 Codex 里说「{planningInstruction}」。</p>
      <Button type="button" variant="outline" onClick={() => void copyPlanningInstruction()}>
        <Copy size={16} aria-hidden="true" />复制规划指令
      </Button>
      {copyStatus && <p role="status">{copyStatus}</p>}
    </> : <>
      <p>先为 Claude 或 Codex 安装 AI 集成，就可以在对话中建立目标。</p>
      <Button asChild><Link to="/settings" search={{ category: 'ai' }}>去设置页安装</Link></Button>
    </>)}
  </section>;
}
