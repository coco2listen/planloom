import { taskDependencyMessage, TaskDependencyLock } from '../components/TaskDependencyLock';
import { useServiceUnavailable } from '../../settings/api/health';
import { isUncertainWrite, useWriteReadBack } from '../../../lib/useWriteReadBack';
import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { StatusBadge } from '../../../components/common/StatusBadge';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate, useRouter } from '@tanstack/react-router';
import { CalendarDays, ChevronDown, ChevronRight, CircleCheck, Ellipsis, FlagTriangleRight } from 'lucide-react';
import { useContext, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { StickySidebar } from '../../../components/common/StickySidebar';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { useIdempotencyKey } from '../../../lib/useIdempotencyKey';
import { goalStatuses, milestoneStatuses, phaseStatuses, priorities } from '../../goal/types/goal';
import { quickFeedbackLabels, statusLabels } from '../../execution/types/execution';
import { displayDuration } from '../../dayplan/components/DayFrame';
import { investment } from '../../goal/pages/goal-display';
import { tagColor } from '../../schedule/components/schedulePresentation';
import { HistoryCard } from '../../audit/components/EntityHistory';
import { TaskReviewPanel } from '../../repetition/components/TaskReviewPanel';
import { transitionTask, useTaskDetail, useTaskExecutionHistory } from '../api/tasks';
import { TaskAttributionCorrection } from '../components/TaskAttributionCorrection';
import { TaskAttributionProposals } from '../components/TaskAttributionProposals';
import { TaskCompletionDialog, type TaskCompletionAction } from '../components/TaskCompletionDialog';
import { RouteDeletionDialog } from '../../goal/components/RouteDeletionDialog';
import { DeletionNoticeContext } from '../../../components/common/DesignFeedback';
import { TaskEditDialog } from '../components/TaskEditDialog';
import {
  notSchedulableReasons, taskStatuses, taskTransitionLabels, type TaskDetail, type TaskExecutionDay, type TaskExecutionEntry,
  type TaskList, type TaskStatus, type TaskTransition,
} from '../types/task';
import { readTaskListView } from './task-list-state';
import './task-list.css';
import './task-detail.css';

const dispositionLabels = { CONTINUE: '继续', DEFER: '延期', PAUSE: '暂停', CANCEL: '取消' } as const;
const executionHistoryViews = new Map<string, { date: string; scroll: number }>();

function isTransition(action: string): action is TaskTransition {
  return Object.hasOwn(taskTransitionLabels, action);
}

export function TaskDetailPage({ taskId }: { taskId: string }) {
  const fromDayPlan = useLocation({ select: location => location.state.fromDayPlan });
  const fromDayView = useLocation({ select: location => location.state.fromDayView });
  const dayDate = fromDayView?.date ?? fromDayPlan;
  const locationKey = useLocation({ select: location => location.state.__TSR_key });
  const router = useRouter();
  const list = readTaskListView();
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
      await navigate({ to: '/tasks', search: list?.selected === taskId ? list.search : {},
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
      cache.invalidateQueries({ queryKey: ['tasks'] }, options),
      cache.invalidateQueries({ queryKey: ['due-review-rounds'] }, options),
      cache.invalidateQueries({ queryKey: ['goals'] }, options),
      cache.invalidateQueries({ queryKey: ['app-shell'] }, options),
      cache.invalidateQueries({ queryKey: ['pending-changes'] }, options),
      cache.invalidateQueries({ predicate: query => typeof query.queryKey[0] === 'string'
        && query.queryKey[0].startsWith('/api/days/') }, options),
    ]);
  }

  return <main className="page-frame task-detail-page">
    <nav className="task-breadcrumb" aria-label="当前位置">
      {dayDate ? <Link to={fromDayView?.view === 'draft' ? '/day/$date/draft' : fromDayView?.view === 'review' ? '/day/$date/review' : '/day/$date'}
        params={{ date: dayDate }} resetScroll={false}>
        {fromDayView?.view === 'draft' ? '草稿' : fromDayView?.view === 'review' ? '复盘' : '日计划'} · {Number(dayDate.slice(5, 7))}月{Number(dayDate.slice(8))}日
      </Link> : <Link to="/tasks" search={list?.search ?? {}} resetScroll={false}>任务</Link>}
      {detail.data?.task.parent && <>
        <span aria-hidden="true">/</span>
        <TaskLink task={detail.data.task.parent} />
      </>}
      {detail.data && <><span aria-hidden="true">/</span><span>{detail.data.task.name}</span></>}
    </nav>
    <ConnectionReadStatus time={detail.dataUpdatedAt} />
    {detail.error && <Feedback error={detail.error} retry={() => void detail.refetch()} />}
    {detail.data ? <TaskContent key={taskId} data={detail.data} refresh={refresh}
      onDeleted={name => void onTaskDeleted(name)}
      readLatest={() => detail.refetch({ throwOnError: true, cancelRefetch: false })} />
      : !detail.error && <p role="status" className="muted">正在读取任务…</p>}
  </main>;
}

function TaskContent({ data, refresh, readLatest, onDeleted }: {
  data: TaskDetail; refresh: (throwOnError?: boolean) => Promise<unknown>; readLatest: () => Promise<unknown>;
  onDeleted: (name: string) => void;
}) {
  const disconnected = useServiceUnavailable();
  const { task, started } = data;
  const estimate = data.investment.latestEstimatedProgress;
  const [message, setMessage] = useState<unknown>();
  const [submitting, setSubmitting] = useState<TaskTransition | 'ARCHIVE' | 'UNARCHIVE'>();
  const [completion, setCompletion] = useState<TaskCompletionAction>();
  const active = useRef(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [deletionOpen, setDeletionOpen] = useState(false);
  const moreTrigger = useRef<HTMLButtonElement>(null);
  const actionKey = useIdempotencyKey();
  const executionHeading = useRef<HTMLHeadingElement>(null);
  const recovery = useWriteReadBack(readLatest);
  const uncertain = isUncertainWrite(message);
  const original = useRef<{ action: TaskTransition | 'ARCHIVE' | 'UNARCHIVE'; baseVersion: number }>(undefined);
  const showDeletion = task.allowedActions.includes('DELETE') || task.blockedActions.some(item => item.action === 'DELETE');
  const transitionBlocked = disconnected || submitting !== undefined || uncertain;

  async function transition(action: TaskTransition | 'ARCHIVE' | 'UNARCHIVE') {
    if (disconnected || recovery.required || active.current) return;
    const payload = original.current ?? { action, baseVersion: task.version };
    active.current = true;
    setSubmitting(action);
    setMessage(undefined);
    try {
      await transitionTask(task.taskId, payload.action, payload.baseVersion, actionKey.headers(payload).headers);
      original.current = undefined;
      actionKey.clear();
    } catch (error) {
      original.current = isUncertainWrite(error) ? payload : undefined;
      recovery.requireFor(error);
      if (!original.current) actionKey.clear();
      setMessage(error);
    } finally {
      await refresh();
      active.current = false;
      setSubmitting(undefined);
    }
  }

  function openCompletion(undo: boolean) {
    setCompletion({ taskId: task.taskId, taskName: task.name, taskVersion: task.version, undo });
  }

  return <>
    {completion && <TaskCompletionDialog action={completion} close={() => setCompletion(undefined)} refresh={refresh} />}
    <RouteDeletionDialog target={{ kind: 'task', id: task.taskId, name: task.name }}
      menu={{ active: deletionOpen, close: () => setDeletionOpen(false), trigger: moreTrigger }}
      onDeleted={({ name }) => onDeleted(name)} />
    <header className="task-detail-head">
      <div className="task-detail-title">
        <h1 className="page-title">{task.name}</h1>
        <TaskDependencyLock message={taskDependencyMessage(data.predecessors
          .filter(row => !row.satisfied).map(row => ({ name: row.task.name, status: row.status })))} />
        <StatusBadge status={task.status} detail>{taskStatuses[task.status]}</StatusBadge>
        {task.archivedAt && <StatusBadge status="ARCHIVED" detail>已归档</StatusBadge>}
      </div>
      <div className="task-detail-actions" aria-label="任务操作">
        {task.allowedActions.filter(isTransition).map(action =>
          <button type="button" className="button task-detail-action" key={action} disabled={transitionBlocked}
            data-danger={action === 'CANCEL' || undefined} onClick={() => void transition(action)}>
            {submitting === action ? '提交中…' : taskTransitionLabels[action]}
          </button>)}
        {task.allowedActions.includes('COMPLETE') && <button type="button" className="button-secondary task-detail-action"
          disabled={transitionBlocked} onClick={() => openCompletion(false)}>确认任务完成</button>}
        {task.allowedActions.includes('UNDO_COMPLETION') && <button type="button" className="button task-detail-action"
          disabled={transitionBlocked} onClick={() => openCompletion(true)}>撤销完成</button>}
        {task.allowedActions.includes('UNARCHIVE') && <button type="button" className="button task-detail-action"
          disabled={transitionBlocked} onClick={() => void transition('UNARCHIVE')}>取消归档</button>}
        {(showDeletion || task.allowedActions.includes('ARCHIVE')) && <Popover open={moreOpen} onOpenChange={setMoreOpen}>
          <PopoverTrigger asChild><button ref={moreTrigger} type="button" className="button-secondary task-detail-more" aria-label="更多操作">
            <Ellipsis size={16} aria-hidden="true" />
          </button></PopoverTrigger>
          <PopoverContent className="task-action-blockers" align="end" onCloseAutoFocus={event => {
            if (deletionOpen) event.preventDefault();
          }}>
            {task.allowedActions.includes('ARCHIVE') && <button type="button" className="button"
              disabled={transitionBlocked} onClick={() => void transition('ARCHIVE')}>归档任务</button>}
            {showDeletion && <button type="button" className="button" disabled={transitionBlocked} onClick={() => {
              setDeletionOpen(true);
              setMoreOpen(false);
            }}>永久删除</button>}
          </PopoverContent>
        </Popover>}
      </div>
      <div className="task-detail-meta">
        {task.activityTag && <span className="task-tag" style={{ background: tagColor(task.activityTag) }}>
          <span aria-hidden="true" style={{ background: tagColor(task.activityTag, true) }} />{task.activityTag.name}
        </span>}
        <span className="task-badge task-detail-priority" data-priority={task.priority}>优先级 {priorities[task.priority]}</span>
        <span><CalendarDays size={16} aria-hidden="true" />期限 {task.dueDate ?? '未设置'}</span>
        <span className="muted">{task.completedBusinessDate ? `${shortDate(task.completedBusinessDate)} 确认完成` : started.started ? `已开始 · 首次执行 ${shortDate(started.firstExecutedDate)}` : '未开始'}</span>
      </div>
    </header>
    {message != null && <Feedback error={message}
      retry={recovery.required ? () => void recovery.read() : undefined} />}
    <Feedback error={recovery.error} />
    {uncertain && original.current && <button type="button" className="button-secondary"
      disabled={disconnected || recovery.required || submitting !== undefined}
      onClick={() => { if (original.current) void transition(original.current.action); }}>按原请求重试</button>}
    <div className="task-detail-grid">
      <div className="task-detail-main">
        <TaskAttributionProposals changes={data.pendingChanges} refresh={refresh} fallbackFocus={() => executionHeading.current?.focus()} />
        {task.archivedAt && <p className="task-detail-state">已归档：任务列表默认不显示，可以取消归档。</p>}
        {task.completedBusinessDate && <p className="task-detail-state">已于 {shortDate(task.completedBusinessDate)} 确认完成。完成标准与执行详情已锁定，修改需要先撤销完成确认。</p>}
        {task.status === 'PAUSED' && <p className="task-detail-state">任务已暂停。本任务及其子任务不参与排程，已有计划项与执行记录保留。</p>}
        {task.status === 'CANCELLED' && <p className="task-detail-state">任务已取消。依赖本任务的后续任务将显示「依赖已取消」。</p>}
        <section className="panel task-detail-section task-execution-panel">
          <div className="task-section-heading">
            <h2 ref={executionHeading} tabIndex={-1}>完成标准与执行详情</h2>
            <div><small className="muted">{task.lockedFields.includes('COMPLETION_CRITERIA') ? '已锁定' : '确认完成后锁定'}</small>
              <TaskEditDialog task={task} section="execution" refresh={refresh} readLatest={readLatest} />
            </div>
          </div>
          <dl className="task-detail-facts">
            <Fact label="完成标准" value={task.completionCriteria} />
            <Fact label="范围" value={task.executionScope} />
          </dl>
          <details className="task-detail-collapse">
            <summary>资料与执行步骤 <ChevronDown size={16} aria-hidden="true" /></summary>
            <dl className="task-detail-facts">
              <Fact label="资料与出处" value={task.materials} />
              <Fact label="步骤" value={task.steps} />
            </dl>
          </details>
        </section>
        <TaskRelations data={data} />
        <TaskExecutionHistory taskId={task.taskId} data={data} />
      </div>
      <StickySidebar className="task-detail-sidebar" label="投入、目标归属及任务属性">
        <section className="panel task-detail-section task-investment-panel">
          <h2>投入</h2>
          <dl className="task-detail-investment">
            <Fact label="预计耗时" value={data.investment.estimatedMinutes === null ? null : investment(data.investment.estimatedMinutes * 60)} />
            <Fact label={data.subtasks.length ? '本身累计' : '累计耗时'} value={actual(data.investment.ownActualSeconds)} />
            {data.subtasks.length > 0 && <Fact label="含子任务累计" value={actual(data.investment.includingSubtasksSeconds)} />}
          </dl>
          {estimate && <div className="task-detail-estimate">
            <div><span>最近一次估计进度</span> <strong>{estimate.percent}%</strong>
              <time dateTime={estimate.businessDate}>{monthDay(estimate.businessDate)}</time></div>
            <small>进度为单次自评。100% 后仍须确认完成。</small>
          </div>}
        </section>
        <TaskAttributions data={data} refresh={refresh} />
        <TaskReviewPanel review={data.review} taskName={task.name} refresh={refresh} />
        <details className="panel task-detail-section task-detail-collapse task-attributes-panel">
          <summary>任务属性与编辑 <ChevronDown size={16} aria-hidden="true" /></summary>
          <TaskEditDialog task={task} section="attributes" refresh={refresh} readLatest={readLatest} />
          <dl className="task-detail-facts">
            <Fact label="名称" value={task.name} />
            <Fact label="类型" value={task.activityTag?.name} />
            <Fact label="说明" value={task.description} />
            <Fact label="优先级" value={priorities[task.priority]} />
            <Fact label="期限" value={task.dueDate} />
          </dl>
        </details>
        <HistoryCard type="TASK" id={task.taskId} entries={data.recentHistory} />
      </StickySidebar>
    </div>
  </>;
}

function shortDate(value: string | null) {
  if (!value) return '';
  const [, month, day] = value.split('-');
  return `${Number(month)}月${Number(day)}日`;
}

function TaskAttributions({ data, refresh }: { data: TaskDetail; refresh: () => Promise<unknown> }) {
  const { attributions, inheritedFromRoot, schedulability } = data;
  const schedulable = schedulability.result === 'SCHEDULABLE';
  const paths = attributions.filter(item => item.pathValid).length;
  return <section className="panel task-detail-section task-attributions-panel">
    <h2>目标归属 {inheritedFromRoot && <small className="muted">继承根任务</small>}</h2>
    {attributions.length === 0 && <p>独立任务：不归属任何目标</p>}
    {attributions.length > 0 && <ul className="task-attribution-list">{attributions.map(item => <li key={item.goal.id}>
      <FlagTriangleRight size={16} aria-hidden="true" />
      <div><Link to="/goals/$goalId" params={{ goalId: item.goal.id }}>{item.goal.name}</Link>
        <small className="muted">
          {item.phase && `阶段：${item.phase.name}（${phaseStatuses[item.phaseStatus!]}）`}
          {item.phase && item.milestone && ' · '}
          {item.milestone && `里程碑：${item.milestone.name}（${milestoneStatuses[item.milestoneStatus!]}）`}
          {!item.phase && !item.milestone && '未指定阶段或里程碑'}
        </small>
      </div>
      <span className={'task-badge ' + (item.pathValid ? 'task-status-todo' : 'task-status-cancelled')}>
        {goalStatuses[item.goalStatus]}
      </span>
    </li>)}</ul>}
    <p className={'task-scheduling ' + (schedulable ? 'task-scheduling-valid' : 'task-detail-state')}>
      {schedulable && <CircleCheck size={16} aria-hidden="true" />}
      {schedulable ? (attributions.length ? `可排程：任务为待办，${paths} 条归属路径有效` : '可排程：独立任务，任务为待办')
        : schedulability.result === 'REVIEW_SCHEDULABLE' ? '复习可排程'
          : `${schedulability.result === 'NOT_PARTICIPATING' ? '不参与排程' : '不可排程'}：${schedulability.reasons.map(reason => notSchedulableReasons[reason]).join('、')}`}
    </p>
    {(attributions.length > 0 || data.started.started) && <div className="task-attribution-history">
      {attributions.length > 0 && <small className="muted">历史投入按执行时段发生时的归属统计</small>}
      <TaskAttributionCorrection data={data} onApplied={refresh} />
    </div>}
  </section>;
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
  const heading = useRef<HTMLHeadingElement>(null);
  const pageStart = useRef<number>(undefined);
  const older = useTaskExecutionHistory(taskId, data.executionHistoryNextCursor);
  const initial = new Set(data.recentExecutionDays.map(day => day.businessDate));
  const pages = older.data?.pages.flatMap(page => page.items) ?? [];
  const days = [...data.recentExecutionDays, ...pages.filter(day => !initial.has(day.businessDate))];
  const hasMore = data.executionHistoryNextCursor && (!older.data || older.hasNextPage);
  const returning = executionHistoryViews.get(entry);
  const anchorAvailable = days.some(day => day.businessDate === returning?.date);

  useLayoutEffect(() => {
    if (!returning) return;
    const frame = requestAnimationFrame(() => {
      executionHistoryViews.delete(entry);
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
  }, [anchorAvailable, entry, returning]);

  useLayoutEffect(() => {
    const index = pageStart.current;
    if (index === undefined || older.isFetching) return;
    pageStart.current = undefined;
    if (hasMore || document.activeElement !== document.body) return;
    const firstNew = days[index];
    if (firstNew) document.getElementById('task-history-day-' + firstNew.businessDate)?.focus();
  }, [days, hasMore, older.isFetching]);

  function loadOlder() {
    if (older.isFetching || pageStart.current !== undefined) return;
    pageStart.current = days.length;
    void older.fetchNextPage();
  }

  function rememberDay(event: MouseEvent, date: string) {
    if (event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    executionHistoryViews.set(entry, { date, scroll: window.scrollY });
  }

  return <section className="panel task-detail-section task-history-panel">
    <div className="task-section-heading">
      <h2 ref={heading} tabIndex={-1}>执行历史 <small className="muted">{data.executionDayCount
        ? `${data.executionDayCount} 天 · 本身累计 ${actual(data.investment.ownActualSeconds)}` : '没有执行记录'}</small></h2>
      <small className="muted">执行状态与反馈在日计划中修改</small>
    </div>
    {days.map(day => <TaskHistoryDay key={day.businessDate} day={day} onOpen={event => rememberDay(event, day.businessDate)} />)}
    {hasMore && <div className="task-history-more" aria-busy={older.isFetching}>
      {older.isError && <p role="alert">未能加载更多执行历史，已显示的记录仍可查看。</p>}
      <div><small className="muted">已显示 {days.length} 个日期，共 {data.executionDayCount} 个</small>
        <button className="button-secondary" type="button" aria-disabled={older.isFetching || undefined} onClick={loadOlder}>
          {older.isFetching ? '正在加载…' : older.isError ? '重试' : '加载更多'}
        </button>
      </div>
    </div>}
    {!data.executionDayCount && <div className="task-detail-empty"><p>还没有执行记录</p>
      <small className="muted">安排进日计划或记录计划外活动后，这里按日期显示执行时段、耗时与反馈。</small></div>}
  </section>;
}

function TaskHistoryDay({ day, onOpen }: { day: TaskExecutionDay; onOpen: (event: MouseEvent) => void }) {
  const weekday = new Intl.DateTimeFormat('zh-CN', { weekday: 'long', timeZone: 'UTC' })
    .format(new Date(day.businessDate + 'T12:00:00Z'));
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
      {entry.executionStatus && <span className="task-history-status" data-status={entry.executionStatus}>{statusLabels[entry.executionStatus]}</span>}
      <span className="task-history-actual">实际 {displayDuration(entry.actualSeconds)}</span>
      <span className="task-history-progress">估计进度 {entry.estimatedProgress == null ? '未填写' : entry.estimatedProgress + '%'}</span>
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
  const cancelled = data.predecessors.filter(row => row.cancelled);
  const parent = data.task.parent;
  return <section className="panel task-detail-section">
    <div className="task-section-heading"><h2>子任务与依赖</h2><small className="muted">在 Goal Planning 维护关系</small></div>
    {parent && <section className="task-relation-group">
      <h3>父任务 <small className="muted">目标归属沿用根任务</small></h3>
      <ul><li>
        <Link to="/tasks/$taskId" params={{ taskId: parent.id }} className="task-parent-link">
          <span>{parent.name}</span><ChevronRight size={16} aria-hidden="true" />
        </Link>
      </li></ul>
    </section>}
    <RelationGroup label="子任务" empty="没有子任务"
      count={data.subtasks.length > 0 && `已完成 ${data.subtaskCounts.done} / 共 ${data.subtaskCounts.total}`}>
      {data.subtasks.map(row => <RelationRow row={row} key={row.task.id}
        summary={row.ownActualSeconds === null ? '未记录耗时' : investment(row.ownActualSeconds)} />)}
    </RelationGroup>
    <RelationGroup label="前置任务" empty="没有前置任务">
      {data.predecessors.map(row => <RelationRow row={row} key={row.task.id}
        summary={row.satisfied ? '依赖已满足' : row.cancelled ? '依赖已取消' : '依赖不满足'} reason={row.unmetReason?.text} />)}
    </RelationGroup>
    {cancelled.length > 0 && <p className="task-detail-state">依赖不满足：前置任务「{cancelled.map(row => row.task.name).join('、')}」已取消。</p>}
    <RelationGroup label="后续任务" empty="没有后续任务">
      {data.successors.map(row => <RelationRow row={row} key={row.task.id}
        summary={data.task.status === 'COMPLETED' ? '本任务已完成' : '等待本任务完成'} />)}
    </RelationGroup>
  </section>;
}



function TaskLink({ task }: { task: { id: string; name: string } }) {
  return <Link to="/tasks/$taskId" params={{ taskId: task.id }}>{task.name}</Link>;
}

function RelationGroup({ label, count, empty, children }: { label: string; count?: ReactNode; empty: string; children: ReactNode[] }) {
  return <section className="task-relation-group">
    <h3>{label}{count && <small className="muted">{count}</small>}</h3>
    {children.length ? <ul>{children}</ul> : <p className="muted">{empty}</p>}
  </section>;
}

function RelationRow({ row, summary, reason }: {
  row: { task: { id: string; name: string }; status: TaskStatus }; summary: string; reason?: string;
}) {
  return <li>
    <Link to="/tasks/$taskId" params={{ taskId: row.task.id }}>
      <StatusBadge status={row.status}>{taskStatuses[row.status]}</StatusBadge><span>{row.task.name}</span>
      <span className="muted">{summary}</span><ChevronRight size={16} aria-hidden="true" />
      {reason && <small className="muted">{reason}</small>}
    </Link>
  </li>;
}

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return <div><dt>{label}</dt><dd>{value ?? <span className="muted">未填写</span>}</dd></div>;
}
