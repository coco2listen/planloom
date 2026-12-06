import { useListReturn } from '../../../hooks/useListReturn';
import { useRemovedListFocus } from '../../../hooks/useRemovedListFocus';
import { Link, useLocation, useRouter } from '@tanstack/react-router';
import { Calendar, CheckCircle2, Clock, Copy, Lock, Sparkles } from 'lucide-react';
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type MouseEvent } from 'react';
import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { DesignToast, useDesignToast } from '../../../components/common/DesignFeedback';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Skeleton } from '../../../components/ui/skeleton';
import { useListGoals } from '../api/goals';
import { GoalListFilters, clearGoalFilters } from '../components/GoalListFilters';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { taskDependencyMessage } from '../../task/components/TaskDependencyLock';
import { defaultGoalSort, goalStatuses, type GoalListItem, type GoalSearch } from '../types/goal';
import { investment } from './goal-display';
import { readGoalListView, rememberGoalListView, sameGoalSearch, type GoalListView } from './goal-list-state';
import './goal.css';
import './goal-list.css';

const unfiltered = { status: 'all', includeArchived: true } as const;
const planningInstruction = '帮我规划一个目标';

const priorityShortLabel: Record<GoalListItem['priority'], string> = {
  HIGH: '高优',
  MEDIUM: '中优',
  LOW: '低优',
};

const statusGroupOrder: GoalListItem['status'][] = ['ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED'];

interface GoalGroup {
  key: string;
  label: string;
  isFocus?: boolean;
  items: GoalListItem[];
}

function groupGoals(items: GoalListItem[]): GoalGroup[] {
  const focusItems = items.filter(item => item.recentFocus);
  const regularItems = items.filter(item => !item.recentFocus);
  const groups: GoalGroup[] = [];

  if (focusItems.length > 0) {
    groups.push({ key: 'recent-focus', label: '近期重点', isFocus: true, items: focusItems });
  }

  for (const status of statusGroupOrder) {
    const matched = regularItems.filter(item => item.status === status);
    if (matched.length > 0) {
      groups.push({ key: status, label: goalStatuses[status], items: matched });
    }
  }

  return groups;
}

export function GoalListPage({ search, change }: { search: GoalSearch; change: (next: GoalSearch, replace?: boolean) => void }) {
  const goals = useListGoals({ ...search, sort: search.sort ?? defaultGoalSort, includeDependencyBlockers: true });
  const router = useRouter();
  const deletion = useLocation({ select: location => location.state.deletedGoal });
  const [deletedGoalId, setDeletedGoalId] = useState(deletion?.id);
  const { toast, showToast, dismissToast } = useDesignToast();
  const heading = useRef<HTMLHeadingElement>(null);
  const previous = readGoalListView();
  const selection = previous && sameGoalSearch(previous.search, search) ? previous : undefined;
  const empty = goals.data?.total === 0 && !goals.isPlaceholderData;
  const allGoals = useListGoals(unfiltered);
  const loading = goals.isPending || goals.isPlaceholderData || (empty && (allGoals.isPending || allGoals.isPlaceholderData));
  const coldLoading = !goals.data && goals.isPending;
  const [showSkeleton, setShowSkeleton] = useState(false);
  const noGoals = empty && allGoals.data?.total === 0;
  const onlySearch = Boolean(search.q && !search.status && !search.includeArchived && !search.priority && !search.deadline);
  const excludesArchived = search.status === 'all' && !search.includeArchived && !search.q && !search.priority && !search.deadline;
  const focusSearch = () => document.getElementById('goal-search')?.focus({ preventScroll: true });

  const grouped = useMemo(() => groupGoals(goals.data?.items ?? []), [goals.data?.items]);

  const cardNodesRef = useRef<Map<string, HTMLLIElement>>(new Map());
  const prevRectsRef = useRef<Map<string, { left: number; top: number }>>(new Map());
  const orderSignature = useMemo(
    () => grouped.flatMap(g => g.items.map(i => `${g.key}:${i.goalId}`)).join('|'),
    [grouped],
  );

  useLayoutEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const nextRects = new Map<string, { left: number; top: number }>();

    cardNodesRef.current.forEach((node, id) => {
      if (!node.isConnected) return;
      const rect = node.getBoundingClientRect();
      nextRects.set(id, { left: rect.left, top: rect.top });

      if (!reduced) {
        const prev = prevRectsRef.current.get(id);
        if (prev) {
          const dx = prev.left - rect.left;
          const dy = prev.top - rect.top;
          if ((Math.abs(dx) > 2 || Math.abs(dy) > 2) && Math.abs(dx) < 1200 && Math.abs(dy) < 1200) {
            node.style.transition = 'none';
            node.style.transform = `translate(${dx}px, ${dy}px)`;
            void node.offsetHeight;
            node.style.transition = 'transform 220ms cubic-bezier(.23,1,.32,1)';
            node.style.transform = '';
          }
        }
      }
    });

    prevRectsRef.current = nextRects;
  }, [orderSignature]);

  const selectedId = selection?.selected;
  const showDeletion = useEffectEvent((deleted: NonNullable<typeof deletion>) => {
    setDeletedGoalId(deleted.id);
    showToast({ kind: 'success', message: '已删除目标「' + deleted.name + '」' });
    const location = router.state.location;
    router.history.replace(location.href, { ...location.state, deletedGoal: undefined });
  });
  useEffect(() => {
    if (deletion) showDeletion(deletion);
  }, [deletion]);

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

  const restoredSelection = useListReturn(
    deletedGoalId ?? selectedId,
    !loading && !goals.isFetching && Boolean(goals.data),
    id => focusGoal(id, selection),
    id => {
      if (id === deletedGoalId) setDeletedGoalId(undefined);
    },
  );

  const focusedCard = useRemovedListFocus<GoalListView>(!loading, view => {
    restoreSelection(view.selected, { ...view, scroll: window.scrollY });
  });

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
      .map(goalId => document.getElementById('goal-' + goalId))
      .find(element => element !== null);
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

  return (
    <main className="page-frame goal-page goal-list-page ui-theme">
      <h1 className="sr-only" ref={heading} tabIndex={-1}>
        目标
      </h1>
      <ConnectionReadStatus time={goals.dataUpdatedAt} />
      <GoalListFilters search={search} change={change} disabled={goals.isError} total={goals.data?.total} />

      <section className="goal-list" aria-label="目标列表" aria-busy={loading}>
        {goals.error && <Feedback error={goals.error} retry={() => void goals.refetch()} />}
        {empty && allGoals.error && <Feedback error={allGoals.error} retry={() => void allGoals.refetch()} />}
        <p className="sr-only" role="status">
          {loading ? '正在读取目标…' : goals.data ? `共 ${goals.data.total} 个` : ''}
        </p>

        {grouped.length > 0 && (
          <div className="glr-groups">
            {grouped.map(group => (
              <section key={group.key} className="glr-group" aria-label={group.label}>
                <header className="glr-group-head" data-focus-group={group.isFocus || undefined}>
                  <span className="glr-group-title">
                    {group.isFocus && <Sparkles size={13} aria-hidden="true" />}
                    <span>{group.label}</span>
                  </span>
                  <span className="glr-group-count">{group.items.length}</span>
                </header>
                <ul className="goal-bento-grid" role="list">
                  {group.items.map(item => (
                    <GoalBentoCard
                      key={item.goalId}
                      item={item}
                      selected={selection?.selected === item.goalId}
                      registerNode={node => {
                        if (node) cardNodesRef.current.set(item.goalId, node);
                        else cardNodesRef.current.delete(item.goalId);
                      }}
                      onNavigate={event => showDetail(event, item)}
                      onFocus={event => {
                        if (event.target instanceof HTMLElement) {
                          focusedCard.current = { element: event.target, view: currentView(item.goalId) };
                        }
                      }}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}

        {coldLoading && showSkeleton && (
          <div className="goal-bento-grid" aria-hidden="true">
            {[0, 1, 2, 3, 4, 5].map(index => (
              <Skeleton className="goal-bento-skeleton motion-reduce:animate-none" key={index} />
            ))}
          </div>
        )}

        {empty && !loading && !allGoals.error && (
          noGoals ? (
            <GoalsEmptyGuide />
          ) : (
            <div className="goal-list-empty">
              <h2>{search.q ? `没有找到包含「${search.q}」的目标` : '没有匹配的目标'}</h2>
              {onlySearch ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    focusSearch();
                    change({ ...search, q: undefined }, true);
                  }}
                >
                  清除搜索
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    focusSearch();
                    change(excludesArchived ? { ...search, includeArchived: true } : clearGoalFilters(search));
                  }}
                >
                  {excludesArchived ? '包含已归档' : '重置筛选'}
                </Button>
              )}
            </div>
          )
        )}
      </section>

      <DesignToast toast={toast} dismiss={dismissToast} />
    </main>
  );
}

function GoalBentoCard({
  item,
  selected,
  registerNode,
  onNavigate,
  onFocus,
}: {
  item: GoalListItem;
  selected: boolean;
  registerNode: (node: HTMLLIElement | null) => void;
  onNavigate: (event: MouseEvent) => void;
  onFocus: (event: FocusEvent<HTMLLIElement>) => void;
}) {
  const target = { goalId: item.goalId };
  const hasTasks = item.tasks.total > 0;
  const { total: totalTasks, done: completedTasks } = hasTasks ? item.tasks : item.phases;
  const progressLabel = hasTasks ? '任务' : '阶段';
  const pct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
  const isComplete = totalTasks > 0 && completedTasks >= totalTasks;
  const blockers = item.dependencyBlockers ?? [];
  const hasInvestment = item.totalInvestmentSeconds != null && item.totalInvestmentSeconds > 0;

  let deadlineText = '无截止';
  let deadlineTone: 'none' | 'normal' | 'today' | 'overdue' = 'none';
  if (item.deadlineHint) {
    if (item.deadlineHint.kind === 'OVERDUE') {
      deadlineText = `逾期 ${item.deadlineHint.days} 天`;
      deadlineTone = 'overdue';
    } else if (item.deadlineHint.kind === 'DUE_TODAY') {
      deadlineText = '今天截止';
      deadlineTone = 'today';
    } else if (item.deadlineDate) {
      deadlineText = item.deadlineDate;
      deadlineTone = 'normal';
    }
  } else if (item.deadlineDate) {
    deadlineText = item.deadlineDate;
    deadlineTone = 'normal';
  }

  return (
    <li
      ref={registerNode}
      className="gbc-card"
      data-selected={selected || undefined}
      data-status={item.status}
      onFocus={onFocus}
    >
      <div className="gbc-card-top">
        <div className="gbc-top-badges">
          <span
            className="gbc-priority-pill"
            data-priority={item.priority}
            aria-label={`优先级：${priorityShortLabel[item.priority]}`}
          >
            {priorityShortLabel[item.priority]}
          </span>
          {item.recentFocus && <span className="sr-only">近期重点</span>}
          {item.archived && <span className="sr-only">已归档</span>}
          {blockers.length > 0 && (
            <Popover>
              <PopoverTrigger type="button" className="gbc-lock-pill" aria-label="查看依赖锁定原因">
                <Lock size={11} aria-hidden="true" />
                <span>{blockers.length} 项受阻</span>
              </PopoverTrigger>
              <PopoverContent className="ui-theme" aria-label="查看依赖锁定原因" sideOffset={6}>
                <ul className="grid gap-1 break-words">
                  {blockers.map(blocker => (
                    <li key={blocker.task.id}>
                      {blocker.task.name} · {taskDependencyMessage(blocker.unmetPredecessors)}
                    </li>
                  ))}
                </ul>
              </PopoverContent>
            </Popover>
          )}
        </div>
        <span className="gbc-deadline" data-tone={deadlineTone} title={item.deadlineDate ?? '无截止日期'}>
          {deadlineTone !== 'none' && <Calendar size={12} aria-hidden="true" />}
          <span>{deadlineText}</span>
        </span>
      </div>

      <h2 className="gbc-card-heading">
        <Link id={'goal-' + item.goalId} className="gbc-card-link" to="/goals/$goalId" params={target} onClick={onNavigate}>
          {item.name}
        </Link>
      </h2>

      <div className="gbc-card-bottom">
        <div
          className="gbc-progress-track"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={totalTasks === 0 ? '暂无任务或阶段' : `${progressLabel}完成 ${completedTasks} / ${totalTasks}，进度 ${pct}%`}
        >
          <span
            className={`gbc-progress-fill${isComplete ? ' is-complete' : ''}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="gbc-bottom-meta">
          <span className={`gbc-progress-text${isComplete ? ' is-complete' : ''}`}>
            {isComplete && <CheckCircle2 size={12} aria-hidden="true" />}
            {totalTasks === 0 ? '暂无任务' : `${progressLabel} ${completedTasks}/${totalTasks} · ${pct}%`}
          </span>
          <span className="gbc-invest-text">
            {hasInvestment ? (
              <>
                <Clock size={11.5} aria-hidden="true" />
                <span>{investment(item.totalInvestmentSeconds)}</span>
                <span className="sr-only">{goalStatuses[item.status]}</span>
              </>
            ) : (
              <span>{goalStatuses[item.status]}</span>
            )}
          </span>
        </div>
      </div>
    </li>
  );
}

function GoalsEmptyGuide() {
  const [copyStatus, setCopyStatus] = useState('');

  async function copyPlanningInstruction() {
    try {
      await navigator.clipboard.writeText(planningInstruction);
      setCopyStatus('已复制规划指令');
    } catch {
      setCopyStatus('复制失败，可以手动复制「' + planningInstruction + '」');
    }
  }

  return (
    <section className="goal-list-empty" aria-label="建立第一个目标">
      <h2>还没有任何目标</h2>
      <p>可以直接在对话中发送「{planningInstruction}」来创建你的第一个目标。</p>
      <Button type="button" variant="outline" onClick={() => void copyPlanningInstruction()}>
        <Copy size={16} aria-hidden="true" />
        复制规划指令
      </Button>
      {copyStatus && <p role="status">{copyStatus}</p>}
    </section>
  );
}
