import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useRouter } from '@tanstack/react-router';
import { X } from 'lucide-react';
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { useListGoals } from '../../goal/api/goals';
import { useListActivityTags } from '../../schedule/api/schedule';
import { useAppShell } from '../../settings/api/app-shell';
import { useListTasks } from '../api/tasks';
import { CreateIndependentTaskDialog } from '../components/CreateIndependentTaskDialog';
import { comparisonGoalLabels, groupComparison, TaskComparisonTable } from '../components/TaskComparisonTable';
import type { TaskListItem, TaskListSearch } from '../types/task';
import { readTaskListView, rememberTaskListView, sameTaskSearch, type TaskListView } from './task-list-state';
import './task-list.css';

const allGoals = { status: 'all', includeArchived: true } as const;
const tagParams = { category: 'TASK', includeDisabled: true } as const;
const unrestricted = { status: 'all', includeArchived: true } as const;
const updatedDuration = 4000;

export function TaskListPage({ search, change }: {
  search: TaskListSearch;
  change: (next: TaskListSearch, replace?: boolean) => void;
}) {
  const { direction: _direction, includeUntagged, ...filters } = search;
  const tasks = useListTasks({ ...filters, activityTagIds: includeUntagged ? undefined : filters.activityTagIds,
    status: filters.status ?? 'all', includeUnmetPredecessors: true },
    { retainPrevious: true, live: true });
  const selectedTags = filters.activityTagIds?.split(',') ?? [];
  const items = selectActivityTags(tasks.data?.items ?? []);
  const total = tasks.data ? items.length : undefined;
  const empty = tasks.isSuccess && !tasks.isPlaceholderData && total === 0;
  const allTasks = useListTasks(unrestricted, { live: true });
  const today = useAppShell(true).data?.currentBusinessDate;
  const goals = useListGoals(allGoals);
  const tagOptions = useListActivityTags(tagParams).data?.data.data.items ?? [];
  const tags = Object.fromEntries(tagOptions.map(item => [item.activityTagId, item.name]));
  const availableGoals = Object.fromEntries((goals.data?.items ?? []).map(item => [item.goalId, item.name]));
  const comparisonItems = allTasks.data ? [...allTasks.data.items, ...items] : items;
  const comparisonLabels = comparisonGoalLabels(comparisonItems, availableGoals);
  const groups = groupComparison(items, comparisonLabels, search);
  const rowOrder = groups.flatMap(group => group.items);
  const queries = useQueryClient();
  const router = useRouter();
  const deletedTask = useLocation({ select: location => location.state.deletedTask });

  const saved = readTaskListView();
  const view = saved && sameTaskSearch(saved.search, search) ? saved : undefined;
  const selectedId = view?.selected;
  const [fullComparison, setFullComparison] = useState(view?.fullComparison ?? false);
  const restored = useRef<string | undefined>(undefined);
  const heading = useRef<HTMLHeadingElement>(null);
  const createTrigger = useRef<HTMLButtonElement>(null);
  const section = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const focusedRow = useRef<{ element: HTMLElement; neighbors: string[] }>(undefined);
  const [created, setCreated] = useState<{ taskId: string; name: string }>();
  const createdVisibility = created && tasks.isSuccess && !tasks.isPlaceholderData
    ? items.some(item => item.taskId === created.taskId) : undefined;
  const [dismissed, setDismissed] = useState(false);
  const showCreationNotice = !!created && createdVisibility === false && !dismissed;
  const isFiltered = search.q || (search.status && search.status !== 'all') || search.goalIds || search.includeIndependent
    || search.activityTagIds || includeUntagged || search.priority || search.deadline || search.started || search.includeArchived;

  const restoreView = useEffectEvent((previous: TaskListView) => {
    if (scroller.current) scroller.current.scrollLeft = previous.tableScroll ?? 0;
    window.scrollTo(0, previous.scroll);
    focusTask([previous.selected, ...(previous.neighbors ?? [])]);
  });

  useLayoutEffect(() => {
    const restoreId = deletedTask ?? selectedId;
    if (!restoreId) {
      restored.current = undefined;
      return;
    }
    if (tasks.isPlaceholderData || tasks.isFetching || !tasks.data || (empty && allTasks.isPending)
      || restored.current === restoreId) return;
    restored.current = restoreId;
    if (document.activeElement === document.body) {
      if (view) restoreView(view);
      else focusTask([]);
    }
    if (deletedTask) {
      const location = router.state.location;
      router.history.replace(location.href, { ...location.state, deletedTask: undefined });
    }
  }, [deletedTask, router, tasks.data, tasks.isFetching, tasks.isPlaceholderData, selectedId, view, empty, allTasks.isPending]);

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
      if (current && sameTaskSearch(current.search, search)) rememberTaskListView({ ...current, scroll: window.scrollY,
        tableScroll: scroller.current?.scrollLeft });
    }
    const box = scroller.current;
    window.addEventListener('scroll', saveScroll, { passive: true });
    box?.addEventListener('scroll', saveScroll, { passive: true });
    return () => { window.removeEventListener('scroll', saveScroll); box?.removeEventListener('scroll', saveScroll); };
  }, [search, selectedId, empty]);

  useEffect(() => {
    if (!created || createdVisibility !== true) return;
    const timeout = window.setTimeout(() => setCreated(undefined), updatedDuration);
    return () => window.clearTimeout(timeout);
  }, [created, createdVisibility]);

  function neighbors(taskId: string) {
    const index = rowOrder.findIndex(task => task.taskId === taskId);
    return index < 0 ? [] : [rowOrder[index + 1], rowOrder[index - 1]].filter(item => item !== undefined).map(item => item.taskId);
  }

  function focusTask(ids: string[]) {
    const link = ids.map(id => document.getElementById('task-' + id)).find(element => element !== null);
    if (!link) {
      const fallback = empty
        ? section.current?.querySelector<HTMLElement>('[data-task-focus-fallback]') ?? section.current?.querySelector<HTMLElement>('.task-create')
        : section.current?.querySelector<HTMLElement>('.comparison-search input');
      (fallback ?? heading.current)?.focus();
      return;
    }
    link.focus({ preventScroll: true });
    const rect = link.getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > window.innerHeight) link.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function selected(event: MouseEvent, taskId: string) {
    if (event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    rememberTaskListView({ search, selected: taskId, scroll: window.scrollY, tableScroll: scroller.current?.scrollLeft,
      neighbors: neighbors(taskId), fullComparison });
  }

  async function revealCreated(task: { taskId: string; name: string }) {
    const result = await tasks.refetch();
    const visible = selectActivityTags(result.data?.items ?? []).some(item => item.taskId === task.taskId);
    void queries.invalidateQueries({ queryKey: ['tasks', 'list'], refetchType: 'inactive' });
    setDismissed(false);
    setCreated(task);
    if (visible) requestAnimationFrame(() => {
      document.getElementById('task-' + task.taskId)?.scrollIntoView({ block: 'nearest' });
    });
  }

  function selectActivityTags(rows: TaskListItem[]) {
    return includeUntagged ? rows.filter(item => !item.activityTag || selectedTags.includes(item.activityTag.activityTagId)) : rows;
  }

  return <main ref={section} className="page-frame task-list-page">
    <h1 className="sr-only" ref={heading} tabIndex={-1}>任务</h1>
    <ConnectionReadStatus time={tasks.dataUpdatedAt} />
    {tasks.error && <Feedback error={tasks.error} retry={() => void tasks.refetch()} />}
    <TaskComparisonTable search={search} change={change} items={comparisonItems} groups={groups}
      goals={comparisonLabels} tags={tags} today={today} scroller={scroller} unavailable={tasks.isError}
      fullComparison={fullComparison} onComparisonChange={setFullComparison}
      total={total} libraryEmpty={empty && allTasks.data?.total === 0}
      archivedOnly={empty && !isFiltered && !!allTasks.data?.total && allTasks.data.items.every(item => item.archived)}
      highlighted={createdVisibility ? created?.taskId : undefined} onOpen={selected}
      createAction={<CreateIndependentTaskDialog trigger={createTrigger} readLatest={() => tasks.refetch({ throwOnError: true, cancelRefetch: false })}
        disabled={tasks.isError || tasks.isPending} tags={tagOptions} onCreated={task => void revealCreated(task)} />}
      onFocus={(event, id) => { focusedRow.current = { element: event.currentTarget, neighbors: neighbors(id) }; }} />
    <p className="sr-only" role="status">{createdVisibility ? '已新建独立任务' : ''}</p>
    <aside className="panel task-toast" hidden={!showCreationNotice} inert={!showCreationNotice}>
      <p role="status">已新建独立任务，不在当前筛选结果中</p>
      {created && <Link to="/tasks/$taskId" params={{ taskId: created.taskId }}
        search={{ from: 'task-table' }} state={{ fromTaskList: search }} onClick={event => selected(event, created.taskId)}>查看</Link>}
      <button aria-label="关闭通知" className="list-plain-button" onClick={() => {
        setDismissed(true);
        createTrigger.current?.focus({ preventScroll: true });
      }}><X size={16} /></button>
    </aside>
  </main>;
}
