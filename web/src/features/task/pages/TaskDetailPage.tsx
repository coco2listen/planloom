import { NotesSection } from '../../../components/common/NotesSection';
import { getTaskNotes, saveTaskNote, taskNotesPath } from '../api/task-notes';
import { WorkspaceAdmissionContext } from '../../../app/workspace-admission';
import { useServiceUnavailable } from '../../../app/service-health';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate, useRouter } from '@tanstack/react-router';
import { CalendarDays, ChevronRight, Ellipsis, FlagTriangleRight } from 'lucide-react';
import { useContext, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { StickySidebar } from '../../../components/common/StickySidebar';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { checkEditorPlanningSpace } from '../../../lib/editorDraft';
import { readEntityHistory } from '../../audit/api/history';
import { goalStatuses, milestoneStatuses, phaseStatuses, priorities } from '../../goal/types/goal';
import { quickFeedbackLabels, statusLabels } from '../../execution/types/execution';
import { displayDuration, displayWeekday } from '../../../lib/business-time';
import { PriorityGlyph } from '../../goal/components/GoalCardIndicators';
import { investment } from '../../goal/pages/goal-display';
import { EntityHistory } from '../../audit/components/EntityHistory';
import { TaskReviewPanel } from '../../repetition/components/TaskReviewPanel';
import { transitionTask, useTaskDetail, useTaskExecutionHistory } from '../api/tasks';
import { TaskAttributionCorrection } from '../components/TaskAttributionCorrection';
import { TaskAttributionProposals } from '../components/TaskAttributionProposals';
import { TaskCompletionDialog, type TaskCompletionAction } from '../components/TaskCompletionDialog';
import { TaskDeletionDialog } from '../components/TaskDeletionDialog';
import { DeletionNoticeContext } from '../../../components/common/DesignFeedback';
import { TaskItemCollections } from '../components/TaskItemCollections';
import { TaskEditDialog } from '../components/TaskEditDialog';
import {
  notSchedulableReasons, taskStatuses, taskTransitionLabels, type TaskDetail, type TaskExecutionDay, type TaskExecutionEntry,
  type TaskList, type TaskStatus, type TaskTransition,
} from '../types/task';
import './task-list.css';
import './task-detail.css';
import './detail-layout.css';

const dispositionLabels = { CONTINUE: '继续', DEFER: '延期', PAUSE: '暂停', CANCEL: '取消' } as const;
const executionHistoryViews = new Map<string, { date: string; scroll: number }>();

const headerActionLabels = {
  ...taskTransitionLabels, COMPLETE: '确认任务完成', UNDO_COMPLETION: '撤销完成',
  UNARCHIVE: '取消归档', ARCHIVE: '归档任务', DELETE: '永久删除',
};
type HeaderAction = keyof typeof headerActionLabels;
const primaryActions = ['UNARCHIVE', 'RESUME', 'RESTORE', 'COMPLETE', 'UNDO_COMPLETION'] as const;
const menuOrder = ['COMPLETE', 'PAUSE', 'CANCEL', 'ARCHIVE', 'DELETE'] as const;

export function TaskDetailPage({ taskId }: { taskId: string }) {
  const fromDayPlan = useLocation({ select: location => location.state.fromDayPlan });
  const fromDayView = useLocation({ select: location => location.state.fromDayView });
  const dayDate = fromDayView?.date ?? fromDayPlan;
  const listSearch = useLocation({ select: location => location.state.fromTaskList });
  const locationKey = useLocation({ select: location => location.state.__TSR_key });
  const router = useRouter();
  const detail = useTaskDetail(taskId);
  const cache = useQueryClient();
  const navigate = useNavigate();
  const announceDeletion = useContext(DeletionNoticeContext);

  async function onTaskDeleted(name: string) {
    cache.setQueriesData<TaskList>({ queryKey: ['tasks', 'list'] }, list => {
      if (!list?.items.some(item => item.taskId === taskId)) return list;
      return { ...list, items: list.items.filter(item => item.taskId !== taskId), total: list.total - 1 };
    });
    if (router.history.location.state.__TSR_key === locationKey) {
      await navigate({ to: '/tasks', search: listSearch ?? {},
        replace: true, resetScroll: false, state: { deletedTask: taskId } });
    }
    announceDeletion('已永久删除「' + name + '」');
    void cache.invalidateQueries({ queryKey: ['decisions'] });
    void cache.invalidateQueries({ queryKey: ['entity-history'] });
    void refresh();
  }

  useLayoutEffect(() => { window.scrollTo(0, 0); }, [taskId]);

  async function refresh(throwOnError = false) {
    const options = { throwOnError, cancelRefetch: false };
    await Promise.all([
      cache.invalidateQueries({ queryKey: ['tasks'] }, { throwOnError }),
      cache.invalidateQueries({ queryKey: ['due-review-rounds'] }, options),
      cache.invalidateQueries({ queryKey: ['goals'] }, options),
      cache.invalidateQueries({ queryKey: ['app-shell'] }, options),
      cache.invalidateQueries({ queryKey: ['pending-changes'] }, options),
      cache.invalidateQueries({ predicate: query => typeof query.queryKey[0] === 'string'
        && query.queryKey[0].startsWith('/api/days/') }, options),
    ]);
  }

  return <main className="page-frame task-detail-page">
    <title>{detail.data ? `${detail.data.task.name} · 任务 · Planloom` : '任务 · Planloom'}</title>
    <nav className="task-breadcrumb" aria-label="当前位置">
      {dayDate ? <Link to={fromDayView?.view === 'review' ? '/day/$date/review' : '/day/$date'}
        params={{ date: dayDate }} resetScroll={false}>
        {fromDayView?.view === 'review' ? '复盘' : '日计划'} · {Number(dayDate.slice(5, 7))}月{Number(dayDate.slice(8))}日
      </Link> : <Link to="/tasks" search={listSearch ?? {}} resetScroll={false}>
        返回任务
      </Link>}
    </nav>
    <ConnectionReadStatus time={detail.dataUpdatedAt} />
    {detail.error && <Feedback error={detail.error} retry={() => void detail.refetch()} />}
    {detail.data ? <TaskContent key={taskId} data={detail.data} refresh={refresh}
      onDeleted={name => void onTaskDeleted(name)}
      readLatest={async (cancelRefetch = false) => {
        const latest = await detail.refetch({ throwOnError: true, cancelRefetch });
        if (!latest.data) throw new Error('服务未返回当前任务。');
        return latest.data;
      }} />
      : !detail.error && <p role="status" className="muted">正在读取任务…</p>}
  </main>;
}

function TaskContent({ data, refresh, readLatest, onDeleted }: {
  data: TaskDetail; refresh: (throwOnError?: boolean) => Promise<unknown>; readLatest: (cancelRefetch?: boolean) => Promise<TaskDetail>;
  onDeleted: (name: string) => void;
}) {
  const disconnected = useServiceUnavailable();
  const { task, started } = data;
  const hasExecution = [task.completionCriteria, task.executionScope, task.waitingFor, task.materials, task.steps].some(value => value?.trim());
  const hasAttributes = task.activityTag || task.description?.trim() || started.firstExecutedDate || task.completedBusinessDate;
  const unmetPredecessors = data.predecessors.filter(row => !row.satisfied);
  const [message, setMessage] = useState<unknown>();
  const [submitting, setSubmitting] = useState<TaskTransition | 'ARCHIVE' | 'UNARCHIVE'>();
  const [completion, setCompletion] = useState<TaskCompletionAction>();
  const [completionOpen, setCompletionOpen] = useState(false);
  const active = useRef(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [deletionOpen, setDeletionOpen] = useState(false);
  const moreTrigger = useRef<HTMLButtonElement>(null);
  const { workspace } = useContext(WorkspaceAdmissionContext);
  const originalSpace = useRef<string>(undefined);
  const executionHeading = useRef<HTMLHeadingElement>(null);
  const completionTrigger = useRef<HTMLButtonElement>(null);
  const [observed, setObserved] = useState<string>();
  const recovery = useWriteReadBack(async () => {
    if (!originalSpace.current) throw new Error('无法核实原规划空间。');
    await checkEditorPlanningSpace(originalSpace.current);
    const latest = await readLatest();
    await readEntityHistory('TASK', task.taskId);
    await checkEditorPlanningSpace(originalSpace.current);
    setObserved('当前状态为' + (latest.task.archivedAt ? '已归档' : taskStatuses[latest.task.status])
      + '，版本 ' + latest.task.version + '。原请求结果仍待核实。');
  }, { autoRead: true });
  const uncertain = isUncertainWrite(message);
  const showDeletion = task.allowedActions.includes('DELETE') || task.blockedActions.some(item => item.action === 'DELETE');
  const transitionBlocked = disconnected || submitting !== undefined || uncertain;

  const primaryAction = primaryActions.find(action => task.allowedActions.includes(action));
  const secondaryActions = menuOrder.filter(action => action !== primaryAction &&
    (action === 'DELETE' ? showDeletion : task.allowedActions.includes(action)));

  async function transition(action: TaskTransition | 'ARCHIVE' | 'UNARCHIVE') {
    if (disconnected || !workspace || uncertain || recovery.required || active.current) return;
    active.current = true;
    setSubmitting(action);
    setMessage(undefined);
    try {
      originalSpace.current = workspace.path;
      await transitionTask(task.taskId, action, task.version);
    } catch (error) {
      recovery.requireFor(error);
      setMessage(error);
    } finally {
      await refresh();
      active.current = false;
      setSubmitting(undefined);
    }
  }

  function openCompletion(undo: boolean) {
    setCompletion({ taskId: task.taskId, taskName: task.name, taskVersion: task.version, reviewImpactInSteps: true, undo });
    setCompletionOpen(true);
  }

  function actionButton(action: HeaderAction, inMenu = false) {
    const primary = action === primaryAction;
    return <button key={action} type="button"
      ref={primary ? completionTrigger : !inMenu ? moreTrigger : undefined}
      className={primary ? 'button-secondary task-detail-action' : inMenu ? 'button' : 'button task-detail-action'}
      data-danger={action === 'CANCEL' || action === 'DELETE' || undefined}
      disabled={transitionBlocked} onClick={() => {
        if (inMenu) setMoreOpen(false);
        if (action === 'DELETE') setDeletionOpen(true);
        else if (action === 'COMPLETE' || action === 'UNDO_COMPLETION') openCompletion(action === 'UNDO_COMPLETION');
        else void transition(action);
      }}>{submitting === action ? '提交中…' : headerActionLabels[action]}</button>;
  }

  return <>
    {completion && <TaskCompletionDialog action={completion} open={completionOpen} close={() => setCompletionOpen(false)}
      onClosed={() => setCompletion(undefined)} refresh={refresh} verify={readLatest}
      dependencies={{ predecessors: unmetPredecessors.map(row => ({ name: row.task.name, status: row.status })),
        successorCount: data.successors.length }}
      restoreFocus={() => {
        if (completionOpen) return false;
        const trigger = primaryAction === 'RESUME' ? moreTrigger : completionTrigger;
        (trigger.current ?? executionHeading.current)?.focus({ preventScroll: true });
        return false;
      }} />}
    <TaskDeletionDialog target={{ kind: 'task', id: task.taskId, name: task.name }}
      menu={{ active: deletionOpen, close: () => setDeletionOpen(false), trigger: moreTrigger }}
      onDeleted={onDeleted} />
    <header className="task-detail-head">
      <div className="task-detail-title">
        <h1 className="page-title">{task.name}</h1>
      </div>
      <div className="task-detail-actions" aria-label="任务操作">
        {primaryAction && actionButton(primaryAction)}
        {secondaryActions.length === 1 && actionButton(secondaryActions[0])}
        {secondaryActions.length > 1 && <Popover open={moreOpen} onOpenChange={setMoreOpen}>
          <PopoverTrigger asChild><button ref={moreTrigger} type="button" className="button-secondary task-detail-more" aria-label="更多操作">
            <Ellipsis size={16} aria-hidden="true" />
          </button></PopoverTrigger>
          <PopoverContent className="task-action-blockers" align="end" onCloseAutoFocus={event => {
            if (deletionOpen || completion) {
              event.preventDefault();
            } else if (document.activeElement === document.body) {
              event.preventDefault();
              moreTrigger.current?.focus({ preventScroll: true });
            }
          }}>
            {secondaryActions.map(action => actionButton(action, true))}
          </PopoverContent>
        </Popover>}
      </div>
      <div className="task-detail-meta">
        <span className="task-detail-priority" data-priority={task.priority} role="img" aria-label={priorities[task.priority] + '优先级'}>
          <PriorityGlyph priority={task.priority} />
        </span>
        <span>{task.archivedAt ? '已归档' : taskStatuses[task.status]}</span>
        {task.status === 'TODO' && unmetPredecessors.length > 0 && <span className="task-dependency-scope">前置未完成 · 暂不可排程或开始执行</span>}
        {task.dueDate && <span><CalendarDays size={16} aria-hidden="true" /><time dateTime={task.dueDate}>期限 {task.dueDate}</time></span>}
      </div>
    </header>
    {message != null && <Feedback error={message}
      retry={recovery.required ? () => void recovery.read() : undefined} />}
    <Feedback error={recovery.error} />
    {uncertain && observed && <div role="status">
      <p>{observed} 若仍需修改，请按当前可用操作继续。</p>
      <button type="button" className="button-secondary"
        onClick={() => { setObserved(undefined); setMessage(undefined); recovery.clear(); }}>返回当前任务</button>
    </div>}
    <div className="task-detail-grid">
      <div className="task-detail-main">
        <TaskAttributionProposals changes={data.pendingChanges} refresh={refresh} fallbackFocus={() => executionHeading.current?.focus()} />
        <section className={hasExecution ? 'panel task-detail-section task-execution-panel' : 'task-empty-execution'}>
          <div className="task-section-heading">
            <h2 className={hasExecution ? undefined : 'sr-only'} ref={executionHeading} tabIndex={-1}>
              {task.completionCriteria ? '完成标准' : '执行详情'}
            </h2>
            <TaskEditDialog task={task} section="execution" refresh={refresh} readLatest={readLatest} standalone={!hasExecution} />
          </div>
          {task.completionCriteria && <p className="task-completion-criteria">{task.completionCriteria}</p>}
          {(task.executionScope || task.waitingFor) && <dl className="task-detail-facts">
            {task.executionScope && <Fact label="范围" value={task.executionScope} />}
            {task.waitingFor && <Fact label="外部等待" value={task.waitingFor} />}
          </dl>}
          {task.materials || task.steps ? <details className="task-detail-collapse">
            <summary>资料与执行步骤 <ChevronRight size={16} aria-hidden="true" /></summary>
            <dl className="task-detail-facts">
              {task.materials && <Fact label="资料与出处" value={task.materials} />}
              {task.steps && <Fact label="步骤" value={task.steps} />}
            </dl>
          </details> : null}
        </section>
        <NotesSection path={taskNotesPath(task.taskId)} label="任务备注" scopeLabel="任务" stages keepUnverified
          kinds={['FACT', 'EXPERIENCE']} read={signal => getTaskNotes(task.taskId, signal)}
          save={(target, content) => saveTaskNote(task.taskId, target, content)} />
        <TaskRelations data={data} />
        {data.executionDayCount > 0 && <TaskExecutionHistory taskId={task.taskId} data={data} />}
        <TaskItemCollections taskId={task.taskId} />
      </div>
      <StickySidebar className="task-detail-sidebar" label="投入、目标归属及任务属性">
        <section className="panel task-detail-section task-investment-panel">
          <h2>投入</h2>
          <dl className="task-detail-investment">
            {data.investment.estimatedMinutes !== null && <Fact label="预计耗时" value={investment(data.investment.estimatedMinutes * 60)} />}
            <Fact label={data.subtasks.length ? '本身已用' : '已用'} value={actual(data.investment.ownActualSeconds)} />
            {data.subtasks.length > 0 && <Fact label="含子任务已用" value={actual(data.investment.includingSubtasksSeconds)} />}
          </dl>
        </section>
        <TaskAttributions attributions={data.attributions} />
        <TaskReviewPanel review={data.review} taskName={task.name} refresh={refresh}
          readSequences={async () => (await readLatest(true)).review.sequences} />
        <details className="panel task-sidebar-more">
          <summary aria-label="更多任务信息" title="更多任务信息"><Ellipsis size={18} aria-hidden="true" /></summary>
          <TaskScheduleDetails data={data} refresh={refresh} />
          <TaskEditDialog task={task} section="attributes" refresh={refresh} readLatest={readLatest} standalone />
          {hasAttributes && <details className="task-detail-section task-detail-collapse task-attributes-panel">
            <summary>任务属性 <ChevronRight size={16} aria-hidden="true" /></summary>
            <dl className="task-detail-facts">
              {task.activityTag && <Fact label="类型" value={task.activityTag.name} />}
              {task.description && <Fact label="说明" value={task.description} />}
              {started.firstExecutedDate && <Fact label="首次执行" value={shortDate(started.firstExecutedDate)} />}
              {task.completedBusinessDate && <Fact label="确认完成" value={shortDate(task.completedBusinessDate)} />}
            </dl>
          </details>}
          <EntityHistory type="TASK" id={task.taskId} inline />
        </details>
      </StickySidebar>
    </div>
  </>;
}

function shortDate(value: string | null) {
  if (!value) return '';
  const [, month, day] = value.split('-');
  return `${Number(month)}月${Number(day)}日`;
}

function TaskAttributions({ attributions }: Pick<TaskDetail, 'attributions'>) {
  if (!attributions.length) return null;
  return <section className="panel task-detail-section task-attributions-panel">
    <h2>目标归属</h2>
    <ul className="task-attribution-list">{attributions.map(item => <li key={item.goal.id}>
      <FlagTriangleRight size={16} aria-hidden="true" />
      <div>
        <Link to="/goals/$goalId" params={{ goalId: item.goal.id }}>{item.goal.name}</Link>
        {(item.phase || item.milestone) && <div className="task-attribution-path muted">
          {[item.phase?.name, item.milestone?.name].filter(Boolean).join(' / ')}
        </div>}
      </div>
    </li>)}</ul>
  </section>;
}

function TaskScheduleDetails({ data, refresh }: { data: TaskDetail; refresh: () => Promise<unknown> }) {
  const { attributions, inheritedFromRoot, schedulability } = data;
  const schedulable = schedulability.result === 'SCHEDULABLE';
  const canCorrect = attributions.length > 0 || data.started.started;
  return <details className="task-detail-collapse task-schedule-details">
    <summary>排程与历史归属 <ChevronRight size={16} aria-hidden="true" /></summary>
    <p className="task-scheduling">
      {schedulable ? '可排程' : schedulability.result === 'REVIEW_SCHEDULABLE' ? '复习可排程'
        : `${schedulability.result === 'NOT_PARTICIPATING' ? '不参与排程' : '不可排程'}：${schedulability.reasons.map(reason => notSchedulableReasons[reason]).join('、')}`}
    </p>
    {inheritedFromRoot && <p className="muted">继承根任务的目标归属</p>}
    {attributions.map(item => !item.pathValid && <p className="muted" key={item.goal.id}>
      {item.goal.name}（{goalStatuses[item.goalStatus]}）
      {item.phase && ` · ${item.phase.name}（${phaseStatuses[item.phaseStatus!]}）`}
      {item.milestone && ` · ${item.milestone.name}（${milestoneStatuses[item.milestoneStatus!]}）`}
    </p>)}
    {canCorrect && <TaskAttributionCorrection data={data} onApplied={refresh} />}
  </details>;
}

function actual(seconds: number | null) {
  return seconds === null ? '未记录' : investment(seconds);
}

function monthDay(date: string) {
  return `${Number(date.slice(5, 7))}月${Number(date.slice(8))}日`;
}

function localTime(instant: string) {
  // 服务按该条记录的业务时区返回偏移，直接显示记录的当地时刻。
  return instant.slice(11, 16);
}

function TaskExecutionHistory({ taskId, data }: { taskId: string; data: TaskDetail }) {
  const entry = useLocation({ select: location => location.state.__TSR_key ?? location.href });
  const { workspace } = useContext(WorkspaceAdmissionContext);
  const viewKey = workspace && JSON.stringify([workspace.path, entry]);
  const disclosure = useRef<HTMLDetailsElement>(null);
  const heading = useRef<HTMLElement>(null);
  const pageStart = useRef<number>(undefined);
  const older = useTaskExecutionHistory(taskId, data.executionHistoryNextCursor);
  const initial = new Set(data.recentExecutionDays.map(day => day.businessDate));
  const pages = older.data?.pages.flatMap(page => page.items) ?? [];
  const days = [...data.recentExecutionDays, ...pages.filter(day => !initial.has(day.businessDate))];
  const hasMore = data.executionHistoryNextCursor && (!older.data || older.hasNextPage);
  const returning = viewKey ? executionHistoryViews.get(viewKey) : undefined;
  const anchorAvailable = days.some(day => day.businessDate === returning?.date);

  useLayoutEffect(() => {
    if (!returning || !viewKey) return;
    if (disclosure.current) disclosure.current.open = true;
    const frame = requestAnimationFrame(() => {
      executionHistoryViews.delete(viewKey);
      if (document.activeElement !== document.body) return;
      const anchor = anchorAvailable ? document.getElementById('task-history-day-' + returning.date) : null;
      if (!anchor) {
        heading.current?.focus();
        return;
      }
      window.scrollTo(0, returning.scroll);
      anchor.focus({ preventScroll: true });
      const { top, bottom } = anchor.getBoundingClientRect();
      if (top < 0 || bottom > window.innerHeight) anchor.scrollIntoView({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, [anchorAvailable, viewKey, returning]);

  useLayoutEffect(() => {
    const index = pageStart.current;
    if (index === undefined || older.isFetching) return;
    pageStart.current = undefined;
    if (hasMore || document.activeElement !== document.body) return;
    const firstNew = days[index];
    if (firstNew) document.getElementById('task-history-day-' + firstNew.businessDate)?.focus({ preventScroll: true });
  }, [days, hasMore, older.isFetching]);

  function loadOlder() {
    if (older.isFetching || pageStart.current !== undefined) return;
    pageStart.current = days.length;
    void older.fetchNextPage();
  }

  function rememberDay(event: MouseEvent, date: string) {
    if (!viewKey || event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    executionHistoryViews.set(viewKey, { date, scroll: window.scrollY });
  }

  return <details ref={disclosure} className="panel task-detail-section task-detail-collapse task-history-panel">
    <summary ref={heading}>执行历史 <ChevronRight size={16} aria-hidden="true" /></summary>
    {days.map(day => <TaskHistoryDay key={day.businessDate} day={day} onOpen={event => rememberDay(event, day.businessDate)} />)}
    {hasMore && <div className="task-history-more" aria-busy={older.isFetching}>
      {older.isError && <p role="alert">未能加载更多执行历史，已显示的记录仍可查看。</p>}
      <div>
        <button className="button-secondary" type="button" aria-disabled={older.isFetching || undefined} onClick={loadOlder}>
          {older.isFetching ? '正在加载…' : older.isError ? '重试' : '加载更多'}
        </button>
      </div>
    </div>}
  </details>;
}

function TaskHistoryDay({ day, onOpen }: { day: TaskExecutionDay; onOpen: (event: MouseEvent) => void }) {
  const weekday = displayWeekday(day.businessDate);
  return <div className="task-history-day">
    <div><strong><time dateTime={day.businessDate}>{monthDay(day.businessDate)}</time></strong><small className="muted">{weekday}</small></div>
    <div className="task-history-entries">{day.entries.map(entry => <TaskHistoryEntry key={entry.kind + entry.id} entry={entry} />)}</div>
    <Link id={'task-history-day-' + day.businessDate} to="/day/$date" params={{ date: day.businessDate }} onClick={onOpen}>查看当日</Link>
  </div>;
}

function TaskHistoryEntry({ entry }: { entry: TaskExecutionEntry }) {
  const range = entry.plannedTimeRange;
  const recorded = entry.segments.map(segment => `${localTime(segment.startedAt)}—${segment.endedAt ? localTime(segment.endedAt) : '计时中'}`);
  const feedback = entry.quickFeedback.map(row => quickFeedbackLabels[row.kind]);
  return <article className="task-history-entry">
    <div className="task-history-row">
      <strong>{range ? '计划项' : '计划外活动'}</strong>
      {range ? <span className="task-history-time">{localTime(range.startAt)}–{localTime(range.endAt)} · {displayDuration((Date.parse(range.endAt) - Date.parse(range.startAt)) / 1000)}</span>
        : <span>{recorded.length === 1 ? recorded[0] + ' · ' : ''}{entry.title}</span>}
      {entry.executionStatus && <span className="muted">{statusLabels[entry.executionStatus]}</span>}
      <span className="task-history-actual">实际 {displayDuration(entry.actualSeconds)}</span>
      {entry.estimatedProgress != null && <span>自评进度 {entry.estimatedProgress}%</span>}
    </div>
    <dl className="task-history-row task-history-facts">
      {entry.reviewRound != null && <Fact label="复习" value={<>第 {entry.reviewRound} 轮
        {entry.reviewPassConfirmedAt && <> · <time dateTime={entry.reviewPassConfirmedAt}>已达标</time></>}
      </>} />}
      {recorded.length > 0 && <Fact label="执行时段" value={recorded.join('、')} />}
      {feedback.length > 0 && <Fact label="快捷反馈" value={feedback.join('、')} />}
      {entry.executionPosition && <Fact label="执行位置" value={entry.executionPosition} />}
      {entry.issue && <Fact label="问题" value={entry.issue} />}
      {entry.disposition && <Fact label="处置意愿" value={dispositionLabels[entry.disposition.kind]} />}
      {entry.note && <Fact label="备注" value={entry.note} />}
    </dl>
  </article>;
}

function TaskRelations({ data }: { data: TaskDetail }) {
  const { task: { parent, status }, predecessors, successors, subtasks, subtaskCounts } = data;
  const hasDependencies = predecessors.length > 0 || successors.length > 0;
  const allWaiting = predecessors.length > 0 && predecessors.every(row => !row.satisfied && !row.cancelled && !row.unmetReason);
  if (!parent && !subtasks.length && !hasDependencies) return null;
  const pendingSuccessors = successors.filter(row => row.status === 'TODO').length;
  const successorNote = status !== 'COMPLETED' && pendingSuccessors > 0
    ? pendingSuccessors === successors.length ? '等待本任务完成' : '待办项等待本任务完成'
    : undefined;

  return <section className="panel task-detail-section">
    <h2>子任务与依赖</h2>
    {parent && <section className="task-relation-group">
      <h3>父任务</h3>
      <ul><li>
        <TaskLink task={parent} className="task-parent-link">
          <span>{parent.name}</span><ChevronRight size={16} aria-hidden="true" />
        </TaskLink>
      </li></ul>
    </section>}
    {hasDependencies && <ol className="task-dependency-chain" aria-label="前后依赖链">
      {predecessors.length > 0 && <li>
        <RelationGroup label="前置任务" count={allWaiting ? '等待完成' : undefined}>
          {predecessors.map(row => <RelationRow row={row} key={row.task.id}
            summary={allWaiting ? undefined : row.unmetReason?.text ?? (row.satisfied
              ? taskStatuses[row.status] : row.cancelled ? '依赖已取消' : '依赖不满足')} />)}
        </RelationGroup>
      </li>}
      <li className="task-dependency-current" aria-current="true"><strong>当前任务</strong></li>
      {successors.length > 0 && <li>
        <RelationGroup label="后续任务" count={successorNote}>
          {successors.map(row => <RelationRow row={row} key={row.task.id} showStatus={row.status !== 'TODO'} />)}
        </RelationGroup>
      </li>}
    </ol>}
    {subtasks.length > 0 && <RelationGroup label="子任务" count={subtaskCounts.done + ' / ' + subtaskCounts.total + ' 已完成'}>
      {subtasks.map(row => <RelationRow row={row} key={row.task.id} showStatus
        summary={row.ownActualSeconds === null ? undefined : investment(row.ownActualSeconds)} />)}
    </RelationGroup>}
  </section>;
}


function TaskLink({ task, children, className }: { task: { id: string; name: string }; children?: ReactNode; className?: string }) {
  const { fromDayPlan, fromDayView, fromTaskList } = useLocation({ select: location => location.state });
  const fromTable = useLocation({ select: location => location.search.from === 'task-table' });
  return <Link to="/tasks/$taskId" params={{ taskId: task.id }} className={className}
    state={{ fromDayPlan, fromDayView, fromTaskList }}
    search={fromTable ? { from: 'task-table' } : undefined}>{children ?? task.name}</Link>;
}

function RelationGroup({ label, count, children }: { label: string; count?: string; children: ReactNode[] }) {
  return <section className="task-relation-group">
    <h3>{label}{count && <span className="muted task-relation-count">{count}</span>}</h3>
    <ul>{children}</ul>
  </section>;
}

function RelationRow({ row, summary, showStatus }: {
  row: { task: { id: string; name: string }; status: TaskStatus }; summary?: string; showStatus?: boolean;
}) {
  const note = [showStatus ? taskStatuses[row.status] : undefined, summary].filter(Boolean).join(' · ');
  return <li>
    <TaskLink task={row.task}>
      <span className="task-relation-name">{row.task.name}</span>
      <ChevronRight size={16} aria-hidden="true" />
      {note && <span className="task-relation-note">{note}</span>}
    </TaskLink>
  </li>;
}

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return <div><dt>{label}</dt><dd>{value ?? <span className="muted">未填写</span>}</dd></div>;
}
