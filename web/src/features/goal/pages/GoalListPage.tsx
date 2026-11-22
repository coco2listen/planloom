import { StatusBadge } from '../../../components/common/StatusBadge';
import { Link } from '@tanstack/react-router';
import { Search, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { Feedback } from '../../../components/common/Feedback';
import { DeadlineFilter, MultiFilter, SelectMenu } from '../../../components/common/ListFilters';
import { hasInstalledPlanningIntegration, useGetIntegrationStatus } from '../../integration/api/integration';
import { useListGoals } from '../api/goals';
import { deadlines, goalStatuses, priorities, sorts, type GoalListItem, type GoalSearch, type GoalSort, type ProgressRatio } from '../types/goal';
import { dateLabel, deadlineHint, investment } from './goal-display';
import { readGoalListView, rememberGoalListView, sameGoalSearch } from './goal-list-state';
import './goal.css';

const defaultStates = ['active', 'paused'];

export function GoalListPage({ search, change }: { search: GoalSearch; change: (next: GoalSearch, replace?: boolean) => void }) {
  const goals = useListGoals(search);
  const previous = readGoalListView();
  const selection = previous && sameGoalSearch(previous.search, search) ? previous : undefined;
  const activeStates = search.status === 'all' ? [] : search.status?.split(',') ?? defaultStates;
  const activePriorities = search.priority?.split(',') ?? [];
  const order = search.sort ?? 'PRIORITY';
  const filtered = search.q || search.status !== 'all' || search.priority || search.deadline || search.includeArchived;
  const clear = () => change({ status: 'all', sort: search.sort });
  const allGoals = useListGoals({ status: 'all', includeArchived: true }, goals.data?.total === 0 && !goals.isPlaceholderData);
  const noGoals = goals.data?.total === 0 && allGoals.data?.total === 0 && !allGoals.isPlaceholderData;

  const restoredSelection = useRef<string | undefined>(undefined);
  const selectedId = selection?.selected;
  const selectedScroll = selection?.scroll;
  useLayoutEffect(() => {
    if (!selectedId || goals.isPlaceholderData || !goals.data?.items.some(item => item.goalId === selectedId)) {
      restoredSelection.current = undefined;
      return;
    }
    if (restoredSelection.current === selectedId) return;
    const frame = requestAnimationFrame(() => {
      restoredSelection.current = selectedId;
      document.getElementById('goal-' + selectedId)?.focus({ preventScroll: true });
      window.scrollTo(0, selectedScroll ?? 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [goals.data, goals.isPlaceholderData, selectedId, selectedScroll]);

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

  function showDetail(item: GoalListItem) {
    rememberGoalListView({ search, selected: item.goalId, scroll: window.scrollY });
  }

  return <main className="page-frame goal-page goal-list-page">
    <header className="goal-page-heading">
      <h1 className="page-title">目标</h1>
      {!noGoals && <p className="muted">创建目标请前往 Goal Planning。</p>}
    </header>
    <ConnectionReadStatus time={goals.dataUpdatedAt} />
    {goals.error && <Feedback error={goals.error} retry={() => void goals.refetch()} />}
    <div className="list-filters" aria-label="筛选目标">
      <div className="list-filter-controls">
        <label className="list-search">
          <Search size={16} aria-hidden="true" />
          <input type="search" aria-label="搜索名称" placeholder="搜索名称" maxLength={200} value={search.q ?? ''}
            disabled={goals.isError} onChange={event => change({ ...search, q: event.target.value || undefined }, true)} />
          {search.q && <button aria-label="清除搜索" className="list-plain-button" disabled={goals.isError}
            onClick={() => change({ ...search, q: undefined }, true)}><X size={15} /></button>}
        </label>
        <MultiFilter label="状态" note="已归档由「包含已归档」控制" values={goalStatuses} selected={activeStates} disabled={goals.isError}
          onChange={statuses => change({ ...search, status: statuses.join(',') || 'all' })}
          clear={() => change({ ...search, status: 'all' })} />
        <MultiFilter label="优先级" values={priorities} selected={activePriorities} disabled={goals.isError}
          onChange={values => change({ ...search, priority: values.join(',') || undefined })}
          clear={() => change({ ...search, priority: undefined })} />
        <DeadlineFilter label="截止" values={deadlines} deadline={search.deadline} deadlineFrom={search.deadlineFrom}
          deadlineTo={search.deadlineTo} disabled={goals.isError}
          change={(deadline, deadlineFrom, deadlineTo) => change({ ...search, deadline, deadlineFrom, deadlineTo })} />
        <label className="list-archived">
          <input type="checkbox" role="switch" checked={!!search.includeArchived} disabled={goals.isError}
            onChange={event => change({ ...search, includeArchived: event.target.checked || undefined })} />
          包含已归档
        </label>
        {filtered && <button className="list-plain-button" disabled={goals.isError} onClick={clear}>清除筛选</button>}
      </div>
      <div className="list-toolbar">
        <p className="muted" role="status">{goals.data ? `共 ${goals.data.total} 个` : '加载中…'}</p>
        <SelectMenu label={'排序：' + sorts[order]} values={sorts} current={order} disabled={goals.isError}
          onChange={value => change({ ...search, sort: value as GoalSort })} align="end" />
      </div>
    </div>
    {search.includeArchived && activeStates.length > 0 && !activeStates.some(state => ['completed', 'cancelled'].includes(state)) &&
      <p className="muted list-filter-note">当前状态筛选只包含未归档的目标。</p>}
    <div className="goal-table" aria-label="目标列表">
      {!noGoals && <div className="goal-table-row goal-table-header">
        {['目标', '状态', '进度', '优先级', '截止', '累计投入'].map(label => <span key={label}>{label}</span>)}
      </div>}
      {goals.data?.items.map(item =>
        <Link key={item.goalId} id={'goal-' + item.goalId} className="goal-table-row goal-table-link" to="/goals/$goalId"
          params={{ goalId: item.goalId }} onClick={() => showDetail(item)}
          data-selected={selection?.selected === item.goalId || undefined}>
          <div className="goal-name-cell">
            <div><strong>{item.name}</strong> {item.hasPendingChange && <span className="goal-warning-badge">有待确认变更</span>}
              {item.archived && <StatusBadge className="goal-badge" status="ARCHIVED">已归档</StatusBadge>}</div>
            {item.description && <small className="muted">{item.description}</small>}
          </div>
          <div><StatusBadge className="goal-badge" status={item.status}>{goalStatuses[item.status]}</StatusBadge></div>
          <div><GoalProgressBar {...item.milestones} />
            {item.milestones.total > 0 && <div>里程碑 {item.milestones.done}/{item.milestones.total}</div>}
            <small className="muted">任务 {item.tasks.done}/{item.tasks.total} 已完成</small>
          </div>
          <div className={'goal-priority-' + item.priority.toLowerCase()}>{priorities[item.priority]}</div>
          <div>{item.deadlineDate ? dateLabel(item.deadlineDate) : <span className="muted">无截止</span>}
            {item.deadlineHint && <small className={item.deadlineHint.kind === 'OVERDUE' ? 'goal-overdue' : 'muted'}>
              {deadlineHint(item.deadlineHint)}</small>}
          </div>
          <div>{investment(item.totalInvestmentSeconds)}
            <small className="muted">{item.monthInvestmentSeconds === null ? '本月未记录' : '本月 ' + investment(item.monthInvestmentSeconds)}</small>
          </div>
        </Link>)}
      {goals.isPending && Array.from({ length: 6 }, (_, index) => <div className="goal-skeleton" aria-hidden="true" key={index} />)}
      {goals.data?.total === 0 && <div className="goal-empty">
        {noGoals ? <GoalsEmptyGuide /> : <p>{search.q ? '没有符合搜索与筛选条件的目标' : '没有符合筛选条件的目标'}</p>}
        {!noGoals && filtered && <button className="button-secondary" onClick={clear}>清除筛选</button>}
      </div>}
    </div>
  </main>;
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
  return <section className="stack" aria-label="建立第一个目标">
    <h2 className="section-title">还没有任何目标</h2>
    {integration.isPending ? <p role="status">正在检查 AI 集成…</p> : installed
      ? <p>在 Claude 或 Codex 里说「帮我规划一个目标」，建立后会出现在这里。</p>
      : <>
        <p>先为 Claude 或 Codex 安装 AI 集成，就可以在对话中建立目标。</p>
        <div><Link className="button-primary" to="/settings" search={{ category: 'ai' }}>去设置页安装</Link></div>
      </>}
    <p className="muted">也可以在<Link to="/tasks" search={{}}>任务页</Link>手动新建单个任务。</p>
  </section>;
}
