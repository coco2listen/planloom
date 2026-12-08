import { goalPrecedenceMessage, phasePrecedenceMessage, taskDependencyMessage, TaskDependencyLockIcon } from '../components/TaskDependencyLock';
import { NotesSection } from '../../../components/common/NotesSection';
import { itemCollectionsKey } from '../api/item-collections';
import { getTaskNotes, saveTaskNote, taskNotesPath } from '../api/task-notes';
import { useServiceUnavailable } from '../../../app/service-health';
import { ConnectionReadStatus } from '../../../components/common/ConnectionReadStatus';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate, useRouter } from '@tanstack/react-router';
import { CalendarDays, ChevronRight, Ellipsis, FlagTriangleRight } from 'lucide-react';
import { useContext, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Feedback } from '../../../components/common/Feedback';
import { StickySidebar } from '../../../components/common/StickySidebar';
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/ui/popover';
import { priorities } from '../../goal/types/goal';
import { quickFeedbackLabels, statusLabels } from '../../execution/types/execution';
import { displayDuration, displayMonthDay, displayWeekday } from '../../../lib/business-time';
import { PriorityGlyph } from '../../goal/components/GoalCardIndicators';
import { investment } from '../../goal/pages/goal-display';
import { TaskReviewPanel } from '../../repetition/components/TaskReviewPanel';
import { transitionTask, useTaskDetail, useTaskExecutionHistory } from '../api/tasks';
import { TaskCompletionDialog, type TaskCompletionAction } from '../components/TaskCompletionDialog';
import { ResourceDeletionDialog } from '../../../components/common/ResourceDeletionDialog';
import { DeletionNoticeContext } from '../../../components/common/DesignFeedback';
import { TaskItemCollections } from '../components/TaskItemCollections';
import { TaskEditDialog } from '../components/TaskEditDialog';
import {
  notSchedulableReasons, taskStatuses, taskTransitionLabels, type TaskDetail, type TaskExecutionEntry,
  type TaskList, type TaskStatus, type TaskTransition,
} from '../types/task';
import './task-detail.css';

const dispositionLabels = { CONTINUE: '继续', DEFER: '延期', PAUSE: '暂停', CANCEL: '取消' } as const;
const historyViews = new Map<string, { date: string; scroll: number }>();
const headerActionLabels = { ...taskTransitionLabels, COMPLETE: '确认任务完成', UNDO_COMPLETION: '撤销完成', UNARCHIVE: '取消归档', ARCHIVE: '归档任务', DELETE: '永久删除' };
type HeaderAction = keyof typeof headerActionLabels;
const primaryActions = ['UNARCHIVE', 'RESUME', 'RESTORE', 'COMPLETE', 'UNDO_COMPLETION'] as const;
const menuOrder = ['COMPLETE', 'PAUSE', 'CANCEL', 'ARCHIVE', 'DELETE'] as const;
const localTime = (instant: string) => instant.slice(11, 16);
const actual = (s: number | null) => s === null ? '未记录' : investment(s);
const Fact = ({ label, value }: { label: string; value: ReactNode }) => <div><dt>{label}</dt><dd>{value ?? <span className="muted">未填写</span>}</dd></div>;

export function TaskDetailPage({ taskId }: { taskId: string }) {
  const fromDayPlan = useLocation({ select: l => l.state.fromDayPlan });
  const fromDayView = useLocation({ select: l => l.state.fromDayView });
  const dayDate = fromDayView?.date ?? fromDayPlan;
  const listSearch = useLocation({ select: l => l.state.fromTaskList });
  const locationKey = useLocation({ select: l => l.state.__TSR_key });
  const router = useRouter(), detail = useTaskDetail(taskId), cache = useQueryClient(), navigate = useNavigate();
  const announceDeletion = useContext(DeletionNoticeContext);

  useLayoutEffect(() => { window.scrollTo(0, 0); }, [taskId]);

  async function refresh(throwOnError = false) {
    const opts = { throwOnError, cancelRefetch: false };
    await Promise.all([
      cache.invalidateQueries({ queryKey: ['tasks'] }, { throwOnError }),
      ...(['due-review-rounds', 'goals', 'app-shell'] as const).map(k => cache.invalidateQueries({ queryKey: [k] }, opts)),
      cache.invalidateQueries({ predicate: q => typeof q.queryKey[0] === 'string' && q.queryKey[0].startsWith('/api/days/') }, opts),
    ]);
  }

  async function onTaskDeleted(name: string) {
    cache.setQueriesData<TaskList>({ queryKey: ['tasks', 'list'] }, list =>
      list?.items.some(i => i.taskId === taskId) ? { ...list, items: list.items.filter(i => i.taskId !== taskId), total: list.total - 1 } : list);
    if (router.history.location.state.__TSR_key === locationKey) {
      await navigate({ to: '/tasks', search: listSearch ?? {}, replace: true, resetScroll: false, state: { deletedTask: taskId } });
    }
    announceDeletion(`已永久删除「${name}」`);
    void cache.invalidateQueries({ queryKey: ['decisions'] });
    void cache.invalidateQueries({ queryKey: itemCollectionsKey });
    void refresh();
  }

  return <main className="page-frame task-detail-page">
    <title>{detail.data ? `${detail.data.task.name} · 任务 · Planloom` : '任务 · Planloom'}</title>
    <nav className="task-breadcrumb" aria-label="当前位置">
      {dayDate ? <Link to={fromDayView?.view === 'review' ? '/day/$date/review' : '/day/$date'} params={{ date: dayDate }} resetScroll={false}>
        {fromDayView?.view === 'review' ? '复盘' : '日计划'} · {displayMonthDay(dayDate)}
      </Link> : <Link to="/tasks" search={listSearch ?? {}} resetScroll={false}>返回任务</Link>}
    </nav>
    <ConnectionReadStatus time={detail.dataUpdatedAt} />
    {detail.error && <Feedback error={detail.error} retry={() => void detail.refetch()} />}
    {detail.data ? <TaskContent key={taskId} data={detail.data} refresh={refresh} onDeleted={n => void onTaskDeleted(n)} />
      : !detail.error && <p role="status" className="muted">正在读取任务…</p>}
  </main>;
}

function TaskContent({ data, refresh, onDeleted }: { data: TaskDetail; refresh: (throwOnError?: boolean) => Promise<unknown>; onDeleted: (name: string) => void }) {
  const disconnected = useServiceUnavailable();
  const { task, started, attributions: [attribution], schedulability } = data;
  const hasExecution = [task.completionCriteria, task.executionScope, task.waitingFor, task.materials, task.steps].some(v => v?.trim());
  const hasAttributes = task.activityTag || task.description?.trim() || started.firstExecutedDate || task.completedBusinessDate;
  const unmet = data.predecessors.filter(r => !r.satisfied);
  const routeLock = [goalPrecedenceMessage(data.unmetPredecessorGoals),
    phasePrecedenceMessage(data.unmetPredecessorPhases)].filter(Boolean).join(' · ');
  const [message, setMessage] = useState<unknown>();
  const [submitting, setSubmitting] = useState<TaskTransition | 'ARCHIVE' | 'UNARCHIVE'>();
  const [completion, setCompletion] = useState<TaskCompletionAction>();
  const [completionOpen, setCompletionOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false), [deletionOpen, setDeletionOpen] = useState(false);
  const active = useRef(false), moreTrigger = useRef<HTMLButtonElement>(null), execHeading = useRef<HTMLHeadingElement>(null), compTrigger = useRef<HTMLButtonElement>(null);
  const transitionBlocked = disconnected || submitting !== undefined;
  const primaryAction = primaryActions.find(a => task.allowedActions.includes(a));
  const secondaryActions = menuOrder.filter(a => a !== primaryAction && task.allowedActions.includes(a));

  async function transition(action: TaskTransition | 'ARCHIVE' | 'UNARCHIVE') {
    if (disconnected || active.current) return;
    active.current = true; setSubmitting(action); setMessage(undefined);
    try { await transitionTask(task.taskId, action); }
    catch (error) { setMessage(error); }
    finally { await refresh(); active.current = false; setSubmitting(undefined); }
  }

  function actionButton(action: HeaderAction, inMenu = false) {
    const primary = action === primaryAction;
    return <button key={action} type="button" ref={primary ? compTrigger : !inMenu ? moreTrigger : undefined}
      className={primary ? 'button-secondary task-detail-action' : inMenu ? 'button' : 'button task-detail-action'}
      data-danger={action === 'CANCEL' || action === 'DELETE' || undefined} disabled={transitionBlocked} onClick={() => {
        if (inMenu) setMoreOpen(false);
        if (action === 'DELETE') setDeletionOpen(true);
        else if (action === 'COMPLETE' || action === 'UNDO_COMPLETION') { setCompletion({ taskId: task.taskId, taskName: task.name, reviewImpactInSteps: true, undo: action === 'UNDO_COMPLETION' }); setCompletionOpen(true); }
        else void transition(action);
      }}>{submitting === action ? '提交中…' : headerActionLabels[action]}</button>;
  }

  return <>
    {completion && <TaskCompletionDialog action={completion} open={completionOpen} close={() => setCompletionOpen(false)} onClosed={() => setCompletion(undefined)} refresh={refresh}
      dependencies={{ predecessors: unmet.map(r => ({ name: r.task.name, status: r.status })), successorCount: data.successors.length }}
      restoreFocus={() => { if (completionOpen) return false; ((primaryAction === 'RESUME' ? moreTrigger : compTrigger).current ?? execHeading.current)?.focus({ preventScroll: true }); return false; }} />}
    <ResourceDeletionDialog target={{ kind: 'task', id: task.taskId, name: task.name }} control={{ open: deletionOpen, close: () => setDeletionOpen(false), trigger: moreTrigger }} onDeleted={() => onDeleted(task.name)} />
    <header className="task-detail-head">
      <div className="task-detail-title"><h1 className="page-title">{task.name}</h1></div>
      <div className="task-detail-actions" aria-label="任务操作">
        {primaryAction && actionButton(primaryAction)}
        {secondaryActions.length === 1 && actionButton(secondaryActions[0])}
        {secondaryActions.length > 1 && <Popover open={moreOpen} onOpenChange={setMoreOpen}>
          <PopoverTrigger asChild><button ref={moreTrigger} type="button" className="button-secondary task-detail-more" aria-label="更多操作"><Ellipsis size={16} aria-hidden="true" /></button></PopoverTrigger>
          <PopoverContent className="task-action-blockers" align="end" onCloseAutoFocus={e => {
            if (deletionOpen || completion) e.preventDefault();
            else if (document.activeElement === document.body) { e.preventDefault(); moreTrigger.current?.focus({ preventScroll: true }); }
          }}>{secondaryActions.map(a => actionButton(a, true))}</PopoverContent>
        </Popover>}
      </div>
      <div className="task-detail-meta">
        <span className="task-detail-priority" data-priority={task.priority} role="img" aria-label={`${priorities[task.priority]}优先级`}><PriorityGlyph priority={task.priority} /></span>
        <span>{task.archivedAt ? '已归档' : taskStatuses[task.status]}</span>
        {(routeLock || (task.status === 'TODO' && unmet.length > 0)) && <span className="task-dependency-scope">
          <TaskDependencyLockIcon />{[routeLock, taskDependencyMessage(unmet.map(r => ({ name: r.task.name, status: r.status })))].filter(Boolean).join(' · ')}
        </span>}
        {task.dueDate && <span><CalendarDays size={16} aria-hidden="true" /><time dateTime={task.dueDate}>期限 {task.dueDate}</time></span>}
      </div>
    </header>
    {task.blockedActions.some(a => a.action === 'DELETE' && a.reason === 'HAS_SUBTASKS') && <p className="muted text-sm">移走或删除子任务后可删除此任务。</p>}
    {message != null && <Feedback error={message} />}
    <div className="task-detail-grid">
      <div className="task-detail-main">
        <section className={hasExecution ? 'panel task-detail-section task-execution-panel' : 'task-empty-execution'}>
          <div className="task-section-heading">
            <h2 className={hasExecution ? undefined : 'sr-only'} ref={execHeading} tabIndex={-1}>{task.completionCriteria ? '完成标准' : '执行详情'}</h2>
            <TaskEditDialog task={task} section="execution" refresh={refresh} standalone={!hasExecution} />
          </div>
          {task.completionCriteria && <p className="task-completion-criteria">{task.completionCriteria}</p>}
          {(task.executionScope || task.waitingFor) && <dl className="task-detail-facts">
            {task.executionScope && <Fact label="范围" value={task.executionScope} />}
            {task.waitingFor && <Fact label="外部等待" value={task.waitingFor} />}
          </dl>}
          {(task.materials || task.steps) && <details className="task-detail-collapse">
            <summary>资料与执行步骤 <ChevronRight size={16} aria-hidden="true" /></summary>
            <dl className="task-detail-facts">
              {task.materials && <Fact label="资料与出处" value={task.materials} />}
              {task.steps && <Fact label="步骤" value={task.steps} />}
            </dl>
          </details>}
        </section>
        <NotesSection path={taskNotesPath(task.taskId)} label="任务备注" scopeLabel="任务" stages kinds={['FACT', 'EXPERIENCE']}
          read={signal => getTaskNotes(task.taskId, signal)} save={(target, content) => saveTaskNote(task.taskId, target, content)} />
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
        <section className="panel task-detail-section task-attributions-panel">
          <h2>目标归属</h2>
          {attribution ? <ul className="task-attribution-list"><li>
            <FlagTriangleRight size={16} aria-hidden="true" />
            <div><Link to="/goals/$goalId" params={{ goalId: attribution.goal.id }}>{attribution.goal.name}</Link><p className="task-attribution-path muted">{attribution.phase.name}</p></div>
          </li></ul> : <p className="muted">独立任务</p>}
        </section>
        <TaskReviewPanel review={data.review} taskName={task.name} refresh={refresh} />
        <details className="panel task-sidebar-more">
          <summary aria-label="更多任务信息" title="更多任务信息"><Ellipsis size={18} aria-hidden="true" /></summary>
          <details className="task-detail-collapse task-schedule-details">
            <summary>排程 <ChevronRight size={16} aria-hidden="true" /></summary>
            <p className="task-scheduling">
              {schedulability.result === 'SCHEDULABLE' ? '可排程' : schedulability.result === 'REVIEW_SCHEDULABLE' ? '复习可排程'
                : `${schedulability.result === 'NOT_PARTICIPATING' ? '不参与排程' : '不可排程'}：${schedulability.reasons.map(r => notSchedulableReasons[r]).join('、')}`}
            </p>
          </details>
          <TaskEditDialog task={task} section="attributes" refresh={refresh} attribution={attribution} standalone />
          {hasAttributes && <details className="task-detail-section task-detail-collapse task-attributes-panel">
            <summary>任务属性 <ChevronRight size={16} aria-hidden="true" /></summary>
            <dl className="task-detail-facts">
              {task.activityTag && <Fact label="类型" value={task.activityTag.name} />}
              {task.description && <Fact label="说明" value={task.description} />}
              {started.firstExecutedDate && <Fact label="首次执行" value={displayMonthDay(started.firstExecutedDate)} />}
              {task.completedBusinessDate && <Fact label="确认完成" value={displayMonthDay(task.completedBusinessDate)} />}
            </dl>
          </details>}
        </details>
      </StickySidebar>
    </div>
  </>;
}

function TaskExecutionHistory({ taskId, data }: { taskId: string; data: TaskDetail }) {
  const entry = useLocation({ select: l => l.state.__TSR_key ?? l.href });
  const viewKey = JSON.stringify([taskId, entry]);
  const disclosure = useRef<HTMLDetailsElement>(null), heading = useRef<HTMLElement>(null), pageStart = useRef<number>(undefined);
  const older = useTaskExecutionHistory(taskId, data.executionHistoryNextCursor);
  const initial = new Set(data.recentExecutionDays.map(d => d.businessDate));
  const days = [...data.recentExecutionDays, ...(older.data?.pages.flatMap(p => p.items) ?? []).filter(d => !initial.has(d.businessDate))];
  const hasMore = data.executionHistoryNextCursor && (!older.data || older.hasNextPage);
  const returning = historyViews.get(viewKey);
  const anchorAvailable = days.some(d => d.businessDate === returning?.date);

  useLayoutEffect(() => {
    if (!returning) return;
    if (disclosure.current) disclosure.current.open = true;
    const frame = requestAnimationFrame(() => {
      historyViews.delete(viewKey);
      if (document.activeElement !== document.body) return;
      const anchor = anchorAvailable ? document.getElementById(`task-history-day-${returning.date}`) : null;
      if (!anchor) { heading.current?.focus(); return; }
      window.scrollTo(0, returning.scroll);
      anchor.focus({ preventScroll: true });
      const { top, bottom } = anchor.getBoundingClientRect();
      if (top < 0 || bottom > window.innerHeight) anchor.scrollIntoView({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, [anchorAvailable, viewKey, returning]);

  useLayoutEffect(() => {
    const idx = pageStart.current;
    if (idx === undefined || older.isFetching) return;
    pageStart.current = undefined;
    if (!hasMore && document.activeElement === document.body && days[idx]) {
      document.getElementById(`task-history-day-${days[idx].businessDate}`)?.focus({ preventScroll: true });
    }
  }, [days, hasMore, older.isFetching]);

  const rememberDay = (e: MouseEvent, date: string) => {
    if (!e.button && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) historyViews.set(viewKey, { date, scroll: window.scrollY });
  };

  return <details ref={disclosure} className="panel task-detail-section task-detail-collapse task-history-panel">
    <summary ref={heading}>执行历史 <ChevronRight size={16} aria-hidden="true" /></summary>
    {days.map(day => <div key={day.businessDate} className="task-history-day">
      <div><strong><time dateTime={day.businessDate}>{displayMonthDay(day.businessDate)}</time></strong><small className="muted">{displayWeekday(day.businessDate)}</small></div>
      <div className="task-history-entries">{day.entries.map(e => <TaskHistoryEntry key={e.kind + e.id} entry={e} />)}</div>
      <Link id={`task-history-day-${day.businessDate}`} to="/day/$date" params={{ date: day.businessDate }} onClick={e => rememberDay(e, day.businessDate)}>查看当日</Link>
    </div>)}
    {hasMore && <div className="task-history-more" aria-busy={older.isFetching}>
      {older.isError && <p role="alert">未能加载更多执行历史，已显示的记录仍可查看。</p>}
      <div><button className="button-secondary" type="button" aria-disabled={older.isFetching || undefined}
        onClick={() => { if (!older.isFetching && pageStart.current === undefined) { pageStart.current = days.length; void older.fetchNextPage(); } }}>
        {older.isFetching ? '正在加载…' : older.isError ? '重试' : '加载更多'}
      </button></div>
    </div>}
  </details>;
}

function TaskHistoryEntry({ entry }: { entry: TaskExecutionEntry }) {
  const range = entry.plannedTimeRange;
  const recorded = entry.segments.map(s => `${localTime(s.startedAt)}—${s.endedAt ? localTime(s.endedAt) : '计时中'}`);
  const feedback = entry.quickFeedback.map(r => quickFeedbackLabels[r.kind]);
  return <article className="task-history-entry">
    <div className="task-history-row">
      <strong>{range ? '计划项' : '计划外活动'}</strong>
      {range ? <span className="task-history-time">{localTime(range.startAt)}–{localTime(range.endAt)} · {displayDuration((Date.parse(range.endAt) - Date.parse(range.startAt)) / 1000)}</span>
        : <span>{recorded.length === 1 ? `${recorded[0]} · ` : ''}{entry.title}</span>}
      {entry.executionStatus && <span className="muted">{statusLabels[entry.executionStatus]}</span>}
      <span className="task-history-actual">实际 {displayDuration(entry.actualSeconds)}</span>
      {entry.estimatedProgress != null && <span>自评进度 {entry.estimatedProgress}%</span>}
    </div>
    <dl className="task-history-row task-history-facts">
      {entry.reviewRound != null && <Fact label="复习" value={<>第 {entry.reviewRound} 轮{entry.reviewPassConfirmedAt && <> · <time dateTime={entry.reviewPassConfirmedAt}>已达标</time></>}</>} />}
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
  const { fromDayPlan, fromDayView, fromTaskList } = useLocation({ select: l => l.state });
  const fromTable = useLocation({ select: l => l.search.from === 'task-table' });
  const hasDeps = predecessors.length > 0 || successors.length > 0;
  if (!parent && !subtasks.length && !hasDeps) return null;
  const allWaiting = predecessors.length > 0 && predecessors.every(r => !r.satisfied && !r.cancelled && !r.unmetReason);
  const pendingSucc = successors.filter(r => r.status === 'TODO').length;
  const succNote = status !== 'COMPLETED' && pendingSucc > 0 ? (pendingSucc === successors.length ? '等待本任务完成' : '待办项等待本任务完成') : undefined;
  const linkProps = { state: { fromDayPlan, fromDayView, fromTaskList }, search: fromTable ? { from: 'task-table' as const } : undefined };
  const row = (r: { task: { id: string; name: string }; status: TaskStatus }, summary?: string, showStatus?: boolean) => {
    const note = [showStatus ? taskStatuses[r.status] : undefined, summary].filter(Boolean).join(' · ');
    return <li key={r.task.id}><Link to="/tasks/$taskId" params={{ taskId: r.task.id }} {...linkProps}>
      <span className="task-relation-name">{r.task.name}</span><ChevronRight size={16} aria-hidden="true" />{note && <span className="task-relation-note">{note}</span>}
    </Link></li>;
  };
  const group = (label: string, items: ReactNode[], count?: string) => (
    <section className="task-relation-group"><h3>{label}{count && <span className="muted task-relation-count">{count}</span>}</h3><ul>{items}</ul></section>
  );
  return <section className="panel task-detail-section">
    <h2>子任务与依赖</h2>
    {parent && group('父任务', [<li key={parent.id}><Link to="/tasks/$taskId" params={{ taskId: parent.id }} className="task-parent-link" {...linkProps}><span>{parent.name}</span><ChevronRight size={16} aria-hidden="true" /></Link></li>])}
    {hasDeps && <ol className="task-dependency-chain" aria-label="前后依赖链">
      {predecessors.length > 0 && <li>{group('前置任务', predecessors.map(r => row(r, allWaiting ? undefined : r.unmetReason?.text ?? (r.satisfied ? taskStatuses[r.status] : r.cancelled ? '依赖已取消' : '依赖不满足'))), allWaiting ? '等待完成' : undefined)}</li>}
      <li className="task-dependency-current" aria-current="true"><strong>当前任务</strong></li>
      {successors.length > 0 && <li>{group('后续任务', successors.map(r => row(r, undefined, r.status !== 'TODO')), succNote)}</li>}
    </ol>}
    {subtasks.length > 0 && group('子任务', subtasks.map(r => row(r, r.ownActualSeconds === null ? undefined : investment(r.ownActualSeconds), true)), `${subtaskCounts.done} / ${subtaskCounts.total} 已完成`)}
  </section>;
}
