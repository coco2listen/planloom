import { useListReturn } from '../../../hooks/useListReturn';
import { useRemovedListFocus } from '../../../hooks/useRemovedListFocus';
import { Link, useLocation, useRouter } from '@tanstack/react-router';
import { Calendar, CheckCircle2, Clock, Copy, Lock, Sparkles } from 'lucide-react';
import { useEffect, useEffectEvent, useMemo, useRef, useState, type FocusEvent, type MouseEvent } from 'react';
import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { DesignToast, useDesignToast } from '../../../components/common/DesignFeedback';
import { Feedback } from '../../../components/common/Feedback';
import { Button } from '../../../components/ui/button';
import { Skeleton } from '../../../components/ui/skeleton';
import { useListGoals } from '../api/goals';
import { GoalListFilters, clearGoalFilters } from '../components/GoalListFilters';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { goalPrecedenceMessage, phasePrecedenceMessage, taskDependencyMessage } from '../../task/components/TaskDependencyLock';
import { defaultGoalSort, goalStatuses, type GoalListItem, type GoalSearch } from '../types/goal';
import { investment } from './goal-display';
import { readGoalListView, rememberGoalListView, sameGoalSearch, type GoalListView } from './goal-list-state';

const unfiltered = { status: 'all', includeArchived: true } as const;
const planningInstruction = '帮我规划一个目标';
const priorityShort: Record<GoalListItem['priority'], string> = { HIGH: '高优', MEDIUM: '中优', LOW: '低优' };
const priorityTone: Record<GoalListItem['priority'], string> = { HIGH: 'bg-[#fdecec] text-[#a62b22]', MEDIUM: 'bg-[#f6efe0] text-[#825814]', LOW: 'bg-[#eff1f0] text-[#55625f]' };
const statusOrder: GoalListItem['status'][] = ['ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED'];

function groupGoals(items: GoalListItem[]) {
  const focus = items.filter(i => i.recentFocus), regular = items.filter(i => !i.recentFocus);
  return [
    ...(focus.length ? [{ key: 'recent-focus', label: '近期重点', isFocus: true, items: focus }] : []),
    ...statusOrder.flatMap(st => { const m = regular.filter(i => i.status === st); return m.length ? [{ key: st, label: goalStatuses[st], isFocus: false, items: m }] : []; }),
  ];
}

export function GoalListPage({ search, change }: { search: GoalSearch; change: (next: GoalSearch, replace?: boolean) => void }) {
  const goals = useListGoals({ ...search, sort: search.sort ?? defaultGoalSort, includeDependencyBlockers: true });
  const allGoals = useListGoals(unfiltered);
  const router = useRouter(), deletion = useLocation({ select: l => l.state.deletedGoal });
  const [deletedGoalId, setDeletedGoalId] = useState(deletion?.id), [showSkeleton, setShowSkeleton] = useState(false);
  const { toast, showToast, dismissToast } = useDesignToast();
  const heading = useRef<HTMLHeadingElement>(null);
  const previous = readGoalListView(), selection = previous && sameGoalSearch(previous.search, search) ? previous : undefined;
  const empty = goals.data?.total === 0 && !goals.isPlaceholderData;
  const loading = goals.isPending || goals.isPlaceholderData || (empty && (allGoals.isPending || allGoals.isPlaceholderData));
  const coldLoading = !goals.data && goals.isPending;
  const noGoals = empty && allGoals.data?.total === 0;
  const onlySearch = Boolean(search.q && !search.status && !search.includeArchived && !search.priority && !search.deadline);
  const excludesArchived = search.status === 'all' && !search.includeArchived && !search.q && !search.priority && !search.deadline;
  const grouped = useMemo(() => groupGoals(goals.data?.items ?? []), [goals.data?.items]);
  const selectedId = selection?.selected;

  const showDeletion = useEffectEvent((deleted: NonNullable<typeof deletion>) => {
    setDeletedGoalId(deleted.id);
    showToast({ kind: 'success', message: `已删除目标「${deleted.name}」` });
    router.history.replace(router.state.location.href, { ...router.state.location.state, deletedGoal: undefined });
  });
  useEffect(() => { if (deletion) showDeletion(deletion); }, [deletion]);
  useEffect(() => {
    if (!coldLoading) { setShowSkeleton(false); return; }
    const t = window.setTimeout(() => setShowSkeleton(true), 300);
    return () => window.clearTimeout(t);
  }, [coldLoading]);

  const currentView = (id: string): GoalListView => {
    const items = goals.data?.items ?? [], i = items.findIndex(item => item.goalId === id);
    const neighbors = i < 0 ? [] : [items[i + 1]?.goalId, items[i - 1]?.goalId].filter((v): v is string => v !== undefined);
    return { search, selected: id, scroll: window.scrollY, openedScroll: window.scrollY, neighbors };
  };

  function focusGoal(id: string, view?: GoalListView) {
    const link = [id, ...(view?.neighbors ?? [])].map(g => document.getElementById(`goal-${g}`)).find(Boolean);
    if (!link) { heading.current?.focus(); return; }
    if (view) window.scrollTo(0, view.scroll);
    link.focus({ preventScroll: true });
    const { top, bottom } = link.getBoundingClientRect();
    if (top < 0 || bottom > window.innerHeight) link.scrollIntoView({ block: 'center' });
  }

  const restoreSelection = useEffectEvent((id: string, view?: GoalListView) => focusGoal(id, view));
  const restoredSelection = useListReturn(deletedGoalId ?? selectedId, !loading && !goals.isFetching && Boolean(goals.data),
    id => focusGoal(id, selection), id => { if (id === deletedGoalId) setDeletedGoalId(undefined); });
  const focusedCard = useRemovedListFocus<GoalListView>(!loading, view => restoreSelection(view.selected, { ...view, scroll: window.scrollY }));

  useEffect(() => {
    if (!selectedId) return;
    const saveScroll = () => {
      if (restoredSelection.current !== selectedId || location.pathname.replace(/\/$/, '') !== '/goals') return;
      const view = readGoalListView();
      if (view && sameGoalSearch(view.search, search)) rememberGoalListView({ ...view, scroll: window.scrollY });
    };
    window.addEventListener('scroll', saveScroll, { passive: true });
    return () => window.removeEventListener('scroll', saveScroll);
  }, [search, selectedId]);

  const showDetail = (e: MouseEvent, item: GoalListItem) => {
    if (!e.button && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) rememberGoalListView(currentView(item.goalId));
  };

  return (
    <main className="page-frame goal-page ui-theme mx-auto grid max-w-[1184px] gap-5 px-8 max-xl:px-6 pt-6 pb-14 max-md:px-4 max-md:pt-4 max-md:pb-[calc(84px+env(safe-area-inset-bottom,0px))] [--color-primary:#6f5a8c] [--color-ring:#6f5a8c]">
      <h1 className="sr-only" ref={heading} tabIndex={-1}>目标</h1>
      <ConnectionReadStatus time={goals.dataUpdatedAt} />
      <GoalListFilters search={search} change={change} disabled={goals.isError} total={goals.data?.total} />
      <section className="grid min-w-0 gap-[18px]" aria-label="目标列表" aria-busy={loading}>
        {goals.error && <Feedback error={goals.error} retry={() => void goals.refetch()} />}
        {empty && allGoals.error && <Feedback error={allGoals.error} retry={() => void allGoals.refetch()} />}
        <p className="sr-only" role="status">{loading ? '正在读取目标…' : goals.data ? `共 ${goals.data.total} 个` : ''}</p>
        {grouped.length > 0 && (
          <div className="grid min-w-0 gap-6">
            {grouped.map(group => (
              <section key={group.key} className="grid min-w-0 gap-2.5" aria-label={group.label}>
                <header className="flex items-center gap-2 px-0.5">
                  <span className={`inline-flex items-center gap-[5px] text-[12.5px] font-semibold tracking-[0.01em] ${group.isFocus ? 'text-[#4e3b65]' : 'text-[#5e6e6a]'}`}>
                    {group.isFocus && <Sparkles size={13} aria-hidden="true" />}<span>{group.label}</span>
                  </span>
                  <span className={`inline-flex h-[18px] min-w-5 items-center justify-center rounded-full border px-1.5 text-[11px] font-semibold tabular-nums ${group.isFocus ? 'border-[#d8cbec] bg-[#ece5fa] text-[#4e3b65]' : 'border-[#dce2df] bg-[#f8f7f4] text-[#5e6e6a]'}`}>{group.items.length}</span>
                </header>
                <ul className="m-0 grid min-w-0 list-none grid-cols-3 max-[1099px]:grid-cols-2 max-[679px]:grid-cols-1 gap-3.5 max-[679px]:gap-3 p-0" role="list">
                  {group.items.map(item => <GoalBentoCard key={item.goalId} item={item} selected={selection?.selected === item.goalId}
                    onNavigate={e => showDetail(e, item)} onFocus={e => { if (e.target instanceof HTMLElement) focusedCard.current = { element: e.target, view: currentView(item.goalId) }; }} />)}
                </ul>
              </section>
            ))}
          </div>
        )}
        {coldLoading && showSkeleton && (
          <div className="grid grid-cols-3 max-[1099px]:grid-cols-2 max-[679px]:grid-cols-1 gap-3.5" aria-hidden="true">
            {[0, 1, 2, 3, 4, 5].map(i => <Skeleton className="min-h-[148px] rounded-[14px] bg-[var(--color-ui-muted)] motion-reduce:animate-none" key={i} />)}
          </div>
        )}
        {empty && !loading && !allGoals.error && (noGoals ? <GoalsEmptyGuide /> : (
          <div className="grid min-h-[220px] content-center justify-items-center gap-3 rounded-[14px] border border-dashed border-[#d0d7d4] bg-white p-6 text-center">
            <h2 className="text-base font-semibold text-[#1f2124]">{search.q ? `没有找到包含「${search.q}」的目标` : '没有匹配的目标'}</h2>
            <Button type="button" variant="outline" onClick={() => {
              document.getElementById('goal-search')?.focus({ preventScroll: true });
              change(onlySearch ? { ...search, q: undefined } : excludesArchived ? { ...search, includeArchived: true } : clearGoalFilters(search), onlySearch);
            }}>{onlySearch ? '清除搜索' : excludesArchived ? '包含已归档' : '重置筛选'}</Button>
          </div>
        ))}
      </section>
      <DesignToast toast={toast} dismiss={dismissToast} />
    </main>
  );
}

function GoalBentoCard({ item, selected, onNavigate, onFocus }: { item: GoalListItem; selected: boolean; onNavigate: (e: MouseEvent) => void; onFocus: (e: FocusEvent<HTMLLIElement>) => void }) {
  const hasTasks = item.tasks.total > 0, { total, done } = hasTasks ? item.tasks : item.phases, progressLabel = hasTasks ? '任务' : '阶段';
  const pct = total > 0 ? Math.round((done / total) * 100) : 0, isComplete = total > 0 && done >= total;
  const blockers = item.dependencyBlockers ?? [], hasInv = item.totalInvestmentSeconds != null && item.totalInvestmentSeconds > 0;
  const goalLock = goalPrecedenceMessage(item.unmetPredecessorGoals);
  const overdue = item.deadlineHint?.kind === 'OVERDUE', today = item.deadlineHint?.kind === 'DUE_TODAY';
  const deadlineText = overdue ? `逾期 ${item.deadlineHint!.days} 天` : today ? '今天截止' : item.deadlineDate || '无截止';
  const deadlineCls = overdue ? 'rounded-full bg-[#fdecec] px-2 py-0.5 font-semibold text-[#a62b22]'
    : today ? 'rounded-full bg-[#ece5fa] px-2 py-0.5 font-semibold text-[#4e3b65]'
    : item.deadlineDate ? 'font-medium text-[#5e6e6a]' : 'font-normal text-[#84908d]';

  return (
    <li className={`relative flex min-h-[148px] min-w-0 flex-col justify-between gap-3.5 rounded-[14px] border px-[18px] py-4 shadow-[0_1px_2px_rgba(31,33,36,0.03)] transition-colors hover:border-[#c9badf] hover:bg-[#fdfcff] hover:shadow-[0_4px_12px_rgba(78,59,101,0.06)] ${selected ? 'border-[#6f5a8c] bg-[#fcfbfe]' : item.status === 'PAUSED' ? 'border-[#e5e8e7] bg-[#fcfbf9]' : 'border-[#e5e8e7] bg-white'}`}
      data-selected={selected || undefined} data-status={item.status} onFocus={onFocus}>
      <div className="flex min-w-0 items-center justify-between gap-2">
        <div className="inline-flex min-w-0 items-center gap-1.5">
          <span className={`inline-flex h-[22px] flex-none items-center justify-center rounded-[6px] px-[7px] text-[11.5px] font-semibold leading-none ${priorityTone[item.priority]}`}
            aria-label={`优先级：${priorityShort[item.priority]}`}>{priorityShort[item.priority]}</span>
          {item.recentFocus && <span className="sr-only">近期重点</span>}
          {item.archived && <span className="sr-only">已归档</span>}
          {goalLock && <span className="inline-flex h-[22px] items-center gap-1 rounded-full bg-muted px-2 text-xs font-medium text-muted-foreground">
            <Lock size={11} aria-hidden="true" />依赖锁定
          </span>}
          {!goalLock && blockers.length > 0 && (
            <Popover>
              <PopoverTrigger type="button" className="relative z-[1] inline-flex h-[22px] flex-none cursor-pointer items-center gap-[3px] rounded-full bg-[#fef6e4] px-[7px] text-[11px] font-medium whitespace-nowrap text-[#8c5a00]" aria-label="查看依赖锁定原因">
                <Lock size={11} aria-hidden="true" /><span>{blockers.length} 项受阻</span>
              </PopoverTrigger>
              <PopoverContent className="ui-theme" aria-label="查看依赖锁定原因" sideOffset={6}>
                <ul className="grid gap-1 break-words">{blockers.map(b => <li key={b.task.id}>{b.task.name} · {[goalPrecedenceMessage(b.unmetPredecessorGoals), phasePrecedenceMessage(b.unmetPredecessorPhases), taskDependencyMessage(b.unmetPredecessors)].filter(Boolean).join(' · ')}</li>)}</ul>
              </PopoverContent>
            </Popover>
          )}
        </div>
        <span className={`inline-flex items-center gap-1 text-xs tabular-nums whitespace-nowrap ${deadlineCls}`} title={item.deadlineDate ?? '无截止日期'}>
          {(overdue || today || item.deadlineDate) && <Calendar size={12} aria-hidden="true" />}<span>{deadlineText}</span>
        </span>
      </div>
      <h2 className="m-0 min-w-0 flex-1 line-clamp-3 break-anywhere text-[15.5px] font-semibold leading-[1.45] text-[#1f2124]">
        <Link id={`goal-${item.goalId}`} className="text-inherit no-underline after:absolute after:inset-0 after:rounded-[14px] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-[#6f5a8c] focus-visible:after:outline-offset-2" to="/goals/$goalId" params={{ goalId: item.goalId }} onClick={onNavigate}>{item.name}</Link>
      </h2>
      {goalLock && <p className="text-xs text-muted-foreground wrap-anywhere">{goalLock}</p>}
      <div className="grid gap-2 pt-1">
        <div className="h-[5px] w-full overflow-hidden rounded-full bg-[#efede8]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}
          aria-label={total === 0 ? '暂无任务或阶段' : `${progressLabel}完成 ${done} / ${total}，进度 ${pct}%`}>
          <span className={`block h-full rounded-full transition-[width] duration-260 ${isComplete ? 'bg-[#3b8744]' : 'bg-[#6f5a8c]'}`} style={{ width: `${pct}%` }} />
        </div>
        <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
          <span className={`inline-flex items-center gap-1 ${isComplete ? 'font-semibold text-[#25642d]' : 'font-medium text-[#3d4046]'}`}>
            {isComplete && <CheckCircle2 size={12} aria-hidden="true" />}{total === 0 ? '暂无任务' : `${progressLabel} ${done}/${total} · ${pct}%`}
          </span>
          <span className="inline-flex items-center gap-1 text-[11.5px] whitespace-nowrap text-[#6b7673]">
            {hasInv ? <><Clock size={11.5} aria-hidden="true" /><span>{investment(item.totalInvestmentSeconds)}</span><span className="sr-only">{goalStatuses[item.status]}</span></> : <span>{goalStatuses[item.status]}</span>}
          </span>
        </div>
      </div>
    </li>
  );
}

function GoalsEmptyGuide() {
  const [copyStatus, setCopyStatus] = useState('');
  return (
    <section className="grid min-h-[220px] content-center justify-items-center gap-3 rounded-[14px] border border-dashed border-[#d0d7d4] bg-white p-6 text-center" aria-label="建立第一个目标">
      <h2 className="text-base font-semibold text-[#1f2124]">还没有任何目标</h2>
      <p className="text-[13.5px] text-[#5e6e6a]">可以直接在对话中发送「{planningInstruction}」来创建你的第一个目标。</p>
      <Button type="button" variant="outline" onClick={() => void navigator.clipboard.writeText(planningInstruction).then(() => setCopyStatus('已复制规划指令'), () => setCopyStatus(`复制失败，可以手动复制「${planningInstruction}」`))}>
        <Copy size={16} aria-hidden="true" />复制规划指令
      </Button>
      {copyStatus && <p role="status" className="text-[13.5px] text-[#5e6e6a]">{copyStatus}</p>}
    </section>
  );
}
