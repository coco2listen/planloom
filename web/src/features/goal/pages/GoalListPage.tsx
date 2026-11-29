import { Link, useLocation, useRouter } from '@tanstack/react-router';
import { CircleHelp, Copy } from 'lucide-react';
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type MouseEvent } from 'react';
import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { DesignToast, useDesignToast } from '../../../components/common/DesignFeedback';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Skeleton } from '../../../components/ui/skeleton';
import { hasInstalledPlanningIntegration, useGetIntegrationStatus } from '../../integration/api/integration';
import { useGoalArchive } from '../api/archive';
import { useListGoals } from '../api/goals';
import { TaskDependencyLockIcon, taskDependencyMessage } from '../../task/components/TaskDependencyLock';
import { GoalArchiveFeedback } from '../components/GoalArchiveAction';
import { GoalListFilters, clearGoalFilters } from '../components/GoalListFilters';
import { defaultGoalSort, type GoalListItem, type GoalSearch } from '../types/goal';
import { useAppShell } from '../../settings/api/app-shell';
import { GoalDeadlineMetric, GoalMetric, GoalPriorityMetric, GoalProgressMetric } from '../components/GoalCardIndicators';
import { buildGoalDeadlineWindow, type GoalDeadlineWindow } from './goal-deadline-window';
import { readGoalListView, rememberGoalListView, sameGoalSearch, type GoalListView } from './goal-list-state';
import './goal.css';
import './goal-list.css';

const unfiltered = { status: 'all', includeArchived: true } as const;
const planningInstruction = '帮我规划一个目标';

export function GoalListPage({ search, change }: { search: GoalSearch; change: (next: GoalSearch, replace?: boolean) => void }) {
  const goals = useListGoals({ ...search, sort: search.sort ?? defaultGoalSort, includeDependencyBlockers: true });
  const router = useRouter();
  const archive = useGoalArchive();
  const deletion = useLocation({ select: location => location.state.deletedGoal });
  const [deletedGoalId, setDeletedGoalId] = useState(deletion?.id);
  const { toast, showToast, dismissToast } = useDesignToast();
  const heading = useRef<HTMLHeadingElement>(null);
  const previous = readGoalListView();
  const selection = previous && sameGoalSearch(previous.search, search) ? previous : undefined;
  const empty = goals.data?.total === 0 && !goals.isPlaceholderData;
  const allGoals = useListGoals(unfiltered);
  // MainLayout owns polling. This observer uses the same workspace-verified cache.
  const businessDate = useAppShell(false).data?.currentBusinessDate;
  const deadlineWindow = useMemo(() => allGoals.data
    ? buildGoalDeadlineWindow(allGoals.data.items, businessDate) : null, [allGoals.data, businessDate]);
  const loading = goals.isPending || goals.isPlaceholderData || (empty && (allGoals.isPending || allGoals.isPlaceholderData));
  const coldLoading = !goals.data && goals.isPending;
  const [showSkeleton, setShowSkeleton] = useState(false);
  const noGoals = empty && allGoals.data?.total === 0;
  const onlySearch = search.q && !search.status && !search.includeArchived && !search.priority && !search.deadline;
  const excludesArchived = search.status === 'all' && !search.includeArchived && !search.q && !search.priority && !search.deadline;
  const focusSearch = () => document.getElementById('goal-search')?.focus({ preventScroll: true });

  const restoredSelection = useRef<string | undefined>(undefined);
  const focusedCard = useRef<{ element: HTMLElement; view: GoalListView }>(undefined);
  const selectedId = selection?.selected;
  const archiveStage = selectedId ? archive.entries[selectedId]?.stage : undefined;
  const returningWhileWriting = archiveStage === 'sending' || archiveStage === 'verifying' || archiveStage === 'refreshing';
  const showDeletion = useEffectEvent((deleted: NonNullable<typeof deletion>) => {
    setDeletedGoalId(deleted.id);
    showToast({ kind: 'success', message: '已删除目标「' + deleted.name + '」' });
    const location = router.state.location;
    router.history.replace(location.href, { ...location.state, deletedGoal: undefined });
  });
  useEffect(() => { if (deletion) showDeletion(deletion); }, [deletion]);

  useEffect(() => {
    if (!coldLoading) {
      setShowSkeleton(false);
      return;
    }
    const timer = window.setTimeout(() => setShowSkeleton(true), 300);
    return () => window.clearTimeout(timer);
  }, [coldLoading]);

  const restoreSelection = useEffectEvent((id: string, view: GoalListView | undefined) => {
    focusGoal(id, view);
  });

  useLayoutEffect(() => {
    const restoreId = deletedGoalId ?? selectedId;
    if (!restoreId) {
      restoredSelection.current = undefined;
      return;
    }
    if (loading || goals.isFetching || !goals.data || returningWhileWriting ||
        restoredSelection.current === restoreId) return;
    restoredSelection.current = restoreId;
    if (document.activeElement === document.body) restoreSelection(restoreId, selection);
    if (restoreId === deletedGoalId) setDeletedGoalId(undefined);
  }, [goals.data, goals.isFetching, loading, selectedId, selection, deletedGoalId, returningWhileWriting]);

  useLayoutEffect(() => {
    const removed = focusedCard.current;
    if (loading || !removed || removed.element.isConnected) return;
    focusedCard.current = undefined;
    if (document.activeElement === document.body) {
      restoreSelection(removed.view.selected, { ...removed.view, scroll: window.scrollY });
    }
  }, [goals.data, loading]);

  useEffect(() => {
    function releaseCard(event: Event) {
      const element = focusedCard.current?.element;
      if (element && event.target instanceof Node && !element.contains(event.target)) focusedCard.current = undefined;
    }
    document.addEventListener('focusin', releaseCard);
    document.addEventListener('pointerdown', releaseCard);
    return () => {
      document.removeEventListener('focusin', releaseCard);
      document.removeEventListener('pointerdown', releaseCard);
    };
  }, []);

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

  function currentView(id: string): GoalListView {
    const items = goals.data?.items ?? [];
    const index = items.findIndex(item => item.goalId === id);
    const neighbors = index < 0 ? [] : [items[index + 1]?.goalId, items[index - 1]?.goalId].filter(value => value !== undefined);
    return { search, selected: id, scroll: window.scrollY, openedScroll: window.scrollY, neighbors };
  }

  function focusGoal(id: string, view?: GoalListView) {
    const link = [id, ...(view?.neighbors ?? [])]
      .map(goalId => document.getElementById('goal-' + goalId)).find(element => element !== null);
    if (!link) {
      heading.current?.focus();
      return;
    }
    if (view) window.scrollTo(0, view.scroll);
    link.focus({ preventScroll: true });
    const rect = link.getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > window.innerHeight) link.scrollIntoView({ block: 'center' });
  }

  function showDetail(event: MouseEvent, item: GoalListItem) {
    if (event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    rememberGoalListView(currentView(item.goalId));
  }

  return <main className="page-frame goal-page goal-list-page ui-theme">
    <h1 className="sr-only" ref={heading} tabIndex={-1}>目标</h1>
    <ConnectionReadStatus time={goals.dataUpdatedAt} />
    <GoalListFilters search={search} change={change} disabled={goals.isError} />
    <section className="goal-list" aria-label="目标列表" aria-busy={loading}>
      {goals.error && <Feedback error={goals.error} retry={() => void goals.refetch()} />}
      {empty && allGoals.error && <Feedback error={allGoals.error} retry={() => void allGoals.refetch()} />}
      <p className="sr-only" role="status">{loading ? '正在读取目标…' : goals.data ? `共 ${goals.data.total} 个` : ''}</p>
      {goals.data && goals.data.items.length > 0 && <ul className="goal-card-stack" role="list">
        {goals.data.items.map(item => <GoalCard key={item.goalId} item={item} deadlineWindow={deadlineWindow} selected={selection?.selected === item.goalId}
          onNavigate={event => showDetail(event, item)} onFocus={event => {
            if (event.target instanceof HTMLElement) focusedCard.current = { element: event.target, view: currentView(item.goalId) };
          }} />)}
      </ul>}
      {coldLoading && showSkeleton && <div className="goal-card-stack" aria-hidden="true">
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
    <GoalArchiveFeedback archive={archive} prepareFocus={id => {
      const view = selection?.selected === id && !document.getElementById('goal-' + id)
        ? readGoalListView() : currentView(id);
      return () => focusGoal(id, view && { ...view, scroll: view.openedScroll ?? view.scroll });
    }}>
      <DesignToast toast={toast} dismiss={dismissToast} />
    </GoalArchiveFeedback>
  </main>;
}

function GoalCard({ item, selected, deadlineWindow, onNavigate, onFocus }: {
  item: GoalListItem;
  selected: boolean;
  deadlineWindow: GoalDeadlineWindow | null;
  onNavigate: (event: MouseEvent) => void;
  onFocus: (event: FocusEvent<HTMLLIElement>) => void;
}) {
  const target = { goalId: item.goalId };
  return <li className="goal-card transition-colors motion-reduce:transition-none" data-selected={selected || undefined} onFocus={onFocus}>
    <div className="goal-card-title">
      <h2>
        <Link id={'goal-' + item.goalId} className="goal-card-link" to="/goals/$goalId" params={target} onClick={onNavigate}>
          {item.name}
        </Link>
      </h2>
      {item.dependencyBlockers && item.dependencyBlockers.length > 0 &&
        <GoalMetric label="查看依赖锁定原因" dependencyLock value={<ul className="grid gap-1">{item.dependencyBlockers.map(blocker =>
          <li key={blocker.task.id}>{blocker.task.name} · {taskDependencyMessage(blocker.unmetPredecessors)}</li>
        )}</ul>}>
          <TaskDependencyLockIcon />
        </GoalMetric>}
      {item.hasPendingChange && <Link className="goal-card-pending" to="/goals/$goalId" params={target} search={{ review: 'pending' }}
        aria-label={item.name + '：待确认变更'} title="待确认变更" onClick={onNavigate}>
        <CircleHelp size={18} aria-hidden="true" />
      </Link>}
    </div>
    <GoalPriorityMetric priority={item.priority} />
    <GoalProgressMetric tasks={item.tasks} milestones={item.milestones} />
    <GoalDeadlineMetric date={item.deadlineDate} hint={item.deadlineHint} window={deadlineWindow} />
  </li>;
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
