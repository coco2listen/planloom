import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { StatusBadge } from '../../../components/common/StatusBadge';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useRouter } from '@tanstack/react-router';
import { Search, X } from 'lucide-react';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type FocusEvent, type MouseEvent } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { DeadlineFilter, MultiFilter, SelectMenu } from '../../../components/common/ListFilters';
import { useListGoals } from '../../goal/api/goals';
import { deadlineHint } from '../../goal/pages/goal-display';
import { priorities } from '../../goal/types/goal';
import { useListActivityTags } from '../../schedule/api/schedule';
import { duration, tagColor } from '../../schedule/components/schedulePresentation';
import { useListTasks } from '../api/tasks';
import { CreateIndependentTaskDialog } from '../components/CreateIndependentTaskDialog';
import { taskDependencyMessage, TaskDependencyLock, TaskDependencyLockIcon } from '../components/TaskDependencyLock';
import {
  notSchedulableReasons, startedOptions, taskDeadlines, taskSorts, taskStatuses,
  type Started, type TaskListItem, type TaskSearch, type TaskSort,
} from '../types/task';
import { readTaskListView, rememberTaskListView, sameTaskSearch, type TaskListView } from './task-list-state';
import './task-list.css';

const defaultStatuses = ['TODO', 'PAUSED'];
const allGoals = { status: 'all', includeArchived: true } as const;
const tagParams = { category: 'TASK', includeDisabled: true } as const;
const unrestricted = { status: 'all', includeArchived: true } as const;
const independent = 'independent';
const columns = ['任务', '状态 / 开始', '目标归属', '类型', '优先级', '期限', '本身累计 / 预计'];
const identity = (value: string) => value;
const updatedDuration = 4500;

export function TaskListPage({ search, change }: {
  search: TaskSearch;
  change: (next: TaskSearch, replace?: boolean) => void;
}) {
  const tasks = useListTasks({ ...search, includeUnmetPredecessors: true }, { retainPrevious: true, live: true });
  const empty = tasks.isSuccess && !tasks.isPlaceholderData && tasks.data.total === 0;
  const allTasks = useListTasks(unrestricted, { enabled: empty });
  const goals = useListGoals(allGoals);
  const tagOptions = useListActivityTags(tagParams).data?.data.data.items ?? [];
  const tags = Object.fromEntries(tagOptions.map(item => [item.activityTagId, item.name]));
  const goalLabels = { [independent]: '不归属任何目标', ...Object.fromEntries(
    (goals.data?.items ?? []).map(item => [item.goalId, item.name])),
  };
  const queries = useQueryClient();
  const router = useRouter();
  const deletedTask = useLocation({ select: location => location.state.deletedTask });

  const saved = readTaskListView();
  const view = saved && sameTaskSearch(saved.search, search) ? saved : undefined;
  const selectedId = view?.selected;
  const restored = useRef<string | undefined>(undefined);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusedRow = useRef<{ element: HTMLAnchorElement; neighbors: string[] }>(undefined);
  const [created, setCreated] = useState<{ taskId: string; name: string }>();
  const createdVisibility = created && tasks.isSuccess && !tasks.isPlaceholderData
    ? tasks.data.items.some(item => item.taskId === created.taskId) : undefined;
  const [holdToast, setHoldToast] = useState(false);
  const selectedGoals = search.goalIds?.split(',') ?? [];
  const selectedStatuses = search.status === 'all' ? [] : search.status?.split(',') ?? defaultStatuses;
  const isFiltered = search.q || selectedStatuses.length || search.goalIds || search.includeIndependent
    || search.activityTagIds || search.priority || search.deadline || search.started || search.includeArchived;
  const clear = () => change({ status: 'all', sort: search.sort });

  const restoreView = useEffectEvent((previous: TaskListView) => {
    window.scrollTo(0, previous.scroll);
    focusTask([previous.selected, ...(previous.neighbors ?? [])]);
  });

  useLayoutEffect(() => {
    const restoreId = deletedTask ?? selectedId;
    if (!restoreId) {
      restored.current = undefined;
      return;
    }
    if (tasks.isPlaceholderData || tasks.isFetching || !tasks.data || restored.current === restoreId) return;
    restored.current = restoreId;
    if (document.activeElement === document.body) {
      if (view?.selected === restoreId) restoreView(view);
      else heading.current?.focus();
    }
    if (deletedTask) {
      const location = router.state.location;
      router.history.replace(location.href, { ...location.state, deletedTask: undefined });
    }
  }, [deletedTask, router, tasks.data, tasks.isFetching, tasks.isPlaceholderData, selectedId, view]);

  useLayoutEffect(() => {
    const previous = focusedRow.current;
    if (!previous || previous.element.isConnected) return;
    focusedRow.current = undefined;
    if (document.activeElement === document.body) focusTask(previous.neighbors);
  }, [tasks.data]);

  useEffect(() => {
    function releaseRow(event: Event) {
      const element = focusedRow.current?.element;
      if (element && event.target instanceof Node && !element.contains(event.target)) focusedRow.current = undefined;
    }
    document.addEventListener('focusin', releaseRow);
    document.addEventListener('pointerdown', releaseRow);
    return () => {
      document.removeEventListener('focusin', releaseRow);
      document.removeEventListener('pointerdown', releaseRow);
    };
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    function saveScroll() {
      if (restored.current !== selectedId || location.pathname.replace(/\/$/, '') !== '/tasks') return;
      const current = readTaskListView();
      if (current && sameTaskSearch(current.search, search)) rememberTaskListView({ ...current, scroll: window.scrollY });
    }
    window.addEventListener('scroll', saveScroll, { passive: true });
    return () => window.removeEventListener('scroll', saveScroll);
  }, [search, selectedId]);

  useEffect(() => {
    if (!created || holdToast) return;
    const timeout = window.setTimeout(() => setCreated(undefined), updatedDuration);
    return () => window.clearTimeout(timeout);
  }, [created, holdToast]);

  function neighbors(taskId: string) {
    const items = tasks.data?.items ?? [];
    const index = items.findIndex(task => task.taskId === taskId);
    return index < 0 ? [] : [items[index + 1], items[index - 1]].filter(item => item !== undefined).map(item => item.taskId);
  }

  function focusTask(ids: string[]) {
    const link = ids.map(id => document.getElementById('task-' + id)).find(element => element !== null);
    if (!link) {
      heading.current?.focus();
      return;
    }
    link.focus({ preventScroll: true });
    const rect = link.getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > window.innerHeight) link.scrollIntoView({ block: 'center' });
  }

  function selected(event: MouseEvent, taskId: string) {
    if (event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    rememberTaskListView({ search, selected: taskId, scroll: window.scrollY, neighbors: neighbors(taskId) });
  }

  async function revealCreated(task: { taskId: string; name: string }) {
    const result = await tasks.refetch();
    const visible = !!result.data?.items.some(item => item.taskId === task.taskId);
    void queries.invalidateQueries({ queryKey: ['tasks', 'list'], refetchType: 'inactive' });
    setCreated(task);
    setHoldToast(false);
    if (visible) requestAnimationFrame(() => {
      document.getElementById('task-' + task.taskId)?.scrollIntoView({ block: 'nearest' });
    });
  }

  function goalSelection(values: string[]) {
    change({ ...search, goalIds: values.filter(value => value !== independent).join(',') || undefined,
      includeIndependent: values.includes(independent) || undefined });
  }

  const sort = search.sort ?? 'DUE_DATE';
  return <main className="page-frame task-list-page">
    <header className="task-list-heading">
      <h1 className="page-title" ref={heading} tabIndex={-1}>任务</h1>
      <CreateIndependentTaskDialog readLatest={() => tasks.refetch({ throwOnError: true, cancelRefetch: false })}
        disabled={tasks.isError || tasks.isPending} tags={tagOptions}
        onCreated={task => void revealCreated(task)} />
    </header>
    <ConnectionReadStatus time={tasks.dataUpdatedAt} />
    {tasks.error && <Feedback error={tasks.error} retry={() => void tasks.refetch()} />}
    <div className="list-filters" aria-label="筛选任务">
      <div className="list-filter-controls">
        <label className="list-search">
          <Search size={16} aria-hidden="true" />
          <input type="search" aria-label="搜索名称" maxLength={200} placeholder="搜索名称" value={search.q ?? ''}
            disabled={tasks.isError} onChange={event => change({ ...search, q: event.target.value || undefined }, true)} />
          {search.q && <button aria-label="清除搜索" className="list-plain-button" disabled={tasks.isError}
            onClick={() => change({ ...search, q: undefined }, true)}><X size={15} /></button>}
        </label>
        <MultiFilter label="目标" values={goalLabels} normalize={identity} disabled={tasks.isError}
          selected={search.includeIndependent ? [...selectedGoals, independent] : selectedGoals}
          onChange={goalSelection} clear={() => goalSelection([])} />
        <MultiFilter label="类型" values={tags} normalize={identity} disabled={tasks.isError}
          selected={search.activityTagIds?.split(',') ?? []}
          onChange={values => change({ ...search, activityTagIds: values.join(',') || undefined })}
          clear={() => change({ ...search, activityTagIds: undefined })} />
        <MultiFilter label="优先级" values={priorities} normalize={identity} disabled={tasks.isError}
          selected={search.priority?.split(',') ?? []} onChange={values => change({ ...search, priority: values.join(',') || undefined })}
          clear={() => change({ ...search, priority: undefined })} />
        <DeadlineFilter label="期限" values={taskDeadlines} deadline={search.deadline} deadlineFrom={search.deadlineFrom}
          deadlineTo={search.deadlineTo} disabled={tasks.isError}
          change={(deadline, deadlineFrom, deadlineTo) => change({ ...search, deadline, deadlineFrom, deadlineTo })} />
        <MultiFilter label="状态" values={taskStatuses} normalize={identity} disabled={tasks.isError}
          note="已归档由「包含已归档」控制" selected={selectedStatuses}
          onChange={values => change({ ...search, status: values.join(',') || 'all' })}
          clear={() => change({ ...search, status: 'all' })} />
        <div className="list-filter-chip" data-applied={!!search.started}>
          <SelectMenu label={search.started ? '开始情况：' + startedOptions[search.started] : '开始情况'}
            values={{ '': '不限', ...startedOptions }} current={search.started ?? ''} disabled={tasks.isError}
            onChange={value => change({ ...search, started: value as Started || undefined })} align="start" />
          {search.started && <button className="list-plain-button list-clear-chip" disabled={tasks.isError}
            aria-label="清除开始情况" onClick={() => change({ ...search, started: undefined })}><X size={14} /></button>}
        </div>
        <label className="list-archived">
          <input type="checkbox" role="switch" checked={!!search.includeArchived} disabled={tasks.isError}
            onChange={event => change({ ...search, includeArchived: event.target.checked || undefined })} />
          包含已归档
        </label>
        {!!isFiltered && <button className="list-plain-button" disabled={tasks.isError} onClick={clear}>清除筛选</button>}
      </div>
      <div className="list-toolbar">
        <p className="muted" role="status">{tasks.data ? `共 ${tasks.data.total} 项` : '加载中…'}</p>
        <SelectMenu label={'排序：' + taskSorts[sort]} values={taskSorts} current={sort} disabled={tasks.isError}
          onChange={value => change({ ...search, sort: value as TaskSort })} align="end" />
      </div>
    </div>
    {search.includeArchived && selectedStatuses.length > 0
      && !selectedStatuses.some(value => value === 'COMPLETED' || value === 'CANCELLED')
      && <p className="muted list-filter-note">当前状态筛选只包含未归档的任务。</p>}
    <div className="task-table" aria-label="任务列表">
      {!empty && <div className="task-row task-table-header" aria-hidden="true">
        {columns.map(label => <span key={label}>{label}</span>)}
      </div>}
      {tasks.data?.items.map(item => <TaskRow key={item.taskId} item={item} selected={item.taskId === selectedId}
        highlighted={item.taskId === created?.taskId && createdVisibility === true} onOpen={event => selected(event, item.taskId)}
        onFocus={event => { focusedRow.current = { element: event.currentTarget, neighbors: neighbors(item.taskId) }; }} />)}
      {tasks.isPending && Array.from({ length: 6 }, (_, index) => <div className="task-skeleton" aria-hidden="true" key={index} />)}
      {empty && allTasks.data && <div className="task-empty">
        {allTasks.data.total ? <>
          <strong>{search.q ? '没有符合搜索与筛选条件的任务' : '没有符合筛选条件的任务'}</strong>
          <button className="button-secondary" onClick={clear}>清除筛选</button>
        </> : <>
          <strong>还没有任务</strong>
          <p className="muted">新建独立任务，或在 Goal Planning 中规划目标任务。</p>
        </>}
      </div>}
    </div>
    {created && <aside className="panel task-toast" onPointerEnter={() => setHoldToast(true)}
      onPointerLeave={() => setHoldToast(false)} onFocus={() => setHoldToast(true)} onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setHoldToast(false);
      }}>
      <p role="status">{createdVisibility === false ? '已新建独立任务，不在当前筛选结果中' : '已新建独立任务'}</p>
      {createdVisibility === false && <Link to="/tasks/$taskId" params={{ taskId: created.taskId }}
        onClick={event => selected(event, created.taskId)}>查看</Link>}
      <button aria-label="关闭通知" className="list-plain-button" onClick={() => setCreated(undefined)}><X size={16} /></button>
    </aside>}
  </main>;
}

function TaskRow({ item, selected, highlighted, onOpen, onFocus }: {
  item: TaskListItem;
  selected: boolean;
  highlighted: boolean;
  onOpen: (event: MouseEvent) => void;
  onFocus: (event: FocusEvent<HTMLAnchorElement>) => void;
}) {
  const [first, ...others] = item.attributions;
  const tag = item.activityTag;
  const path = first ? [first.goal.name, first.phase?.name, first.milestone?.name].filter(Boolean).join(' · ') : '独立任务';
  const reasons = item.notSchedulableReasons.filter(reason => reason !== 'DEPENDENCY_UNMET')
    .map(reason => notSchedulableReasons[reason]).join('、');
  const dependencyMessage = taskDependencyMessage(item.unmetPredecessors ?? []);
  const date = item.dueDate?.split('-').map(Number);
  return <TaskDependencyLock message={dependencyMessage}><Link className="task-row task-row-link" id={'task-' + item.taskId} to="/tasks/$taskId"
    params={{ taskId: item.taskId }} onClick={onOpen} onFocus={onFocus} data-selected={selected || undefined}
    data-highlighted={highlighted || undefined} aria-description={reasons || undefined}>
    <div>
      <div className="task-row-name">
        <strong>{item.name}</strong>
        {dependencyMessage && <TaskDependencyLockIcon />}
        {!!reasons && <span className="task-badge task-warning task-schedulability">不可排程
          <span className="panel task-schedulability-tip" aria-hidden="true">{reasons}</span>
        </span>}
        {item.archived && <StatusBadge status="ARCHIVED">已归档</StatusBadge>}
        {item.hasPendingChange && <span className="task-badge task-warning">有待确认变更</span>}
      </div>
      {item.parent && <small>父任务：{item.parent.name}</small>}
    </div>
    <div className="task-row-status"><StatusBadge status={item.status}>{taskStatuses[item.status]}</StatusBadge>
      <small>{item.started ? '已开始' : '未开始'}</small></div>
    <div className={!first ? 'muted' : undefined}>{path}
      {others.length > 0 && <small>另 {others.length} 个：{others.map(other => other.goal.name).join('、')}</small>}
    </div>
    <div className="task-row-tag">{tag ? <span className="task-tag" style={{ background: tagColor(tag) }}>
      <span style={{ background: tagColor(tag, true) }} aria-hidden="true" />{tag.name}</span> : <span className="muted">—</span>}</div>
    <div className={'task-priority-' + item.priority.toLowerCase()}>{priorities[item.priority]}</div>
    <div>{date ? `${date[1]}月${date[2]}日` : <span className="muted">无期限</span>}
      {item.dueHint && <small data-due-hint={item.dueHint.kind}>
        {item.dueHint.kind === 'DUE_TODAY' ? '今日到期' : deadlineHint(item.dueHint)}</small>}
    </div>
    <div>{item.ownActualSeconds === null ? <span className="muted">未记录耗时</span>
      : duration(Math.floor(item.ownActualSeconds / 60), '分')}
      <small>{item.estimatedMinutes === null ? '未填写预计' : duration(item.estimatedMinutes, item.estimatedMinutes >= 60 ? '分' : '分钟')}</small>
    </div>
  </Link></TaskDependencyLock>;
}
