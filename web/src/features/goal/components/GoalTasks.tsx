import { useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Calendar, Check, Minus, Pause, Plus, X } from 'lucide-react';
import { useMemo } from 'react';
import { Button } from '../../../components/ui/button';
import { Skeleton } from '../../../components/ui/skeleton';
import { useListTasks } from '../../task/api/tasks';
import { goalPrecedenceMessage, phasePrecedenceMessage, taskDependencyMessage, TaskDependencyLockIcon } from '../../task/components/TaskDependencyLock';
import { taskStatuses, type TaskListItem, type TaskStatus } from '../../task/types/task';
import { goalDetailKey } from '../api/goals';
import { phaseStatuses, type GoalDetail, type Phase } from '../types/goal';
import { dateLabel } from '../pages/goal-display';
import { GoalEditDialog } from './GoalEditDialog';
import { GoalPhasePanel } from './GoalPhasePanel';

const statusMarker: Record<TaskStatus, { Icon: typeof Check; label: string; cls: string }> = {
  TODO: { Icon: Minus, label: '待办', cls: 'bg-[#f1efea] text-[#5e6e6a]' },
  PAUSED: { Icon: Pause, label: '已暂停', cls: 'bg-[#fef6e4] text-[#8c5a00]' },
  COMPLETED: { Icon: Check, label: '已完成', cls: 'bg-[#e6f4ea] text-[#25642d]' },
  CANCELLED: { Icon: X, label: '已取消', cls: 'bg-[#f1efea] text-[#84908d]' },
};
const phaseBadge: Record<Phase['status'], string> = {
  NOT_STARTED: 'bg-[#f1efea] text-[#5e6e6a]', IN_PROGRESS: 'bg-[#ece5fa] text-[#4e3b65]',
  COMPLETED: 'bg-[#e6f4ea] text-[#25642d]', CANCELLED: 'bg-[#f1efea] text-[#84908d]',
};

export function GoalTasks({ goalId, phases, progress, canCreatePhase, selectedPhaseId, onSelectPhase, onPhaseDeleted }: {
  goalId: string; phases: Phase[]; progress: GoalDetail['progress']; canCreatePhase: boolean;
  selectedPhaseId: string; onSelectPhase: (id: string) => void; onPhaseDeleted: (name: string) => void;
}) {
  const search = { goalIds: goalId, status: 'all', includeArchived: true } as const;
  const tasks = useListTasks({ ...search, includeUnmetPredecessors: true }, { live: true });
  const query = useQueryClient(), items = tasks.data?.items ?? [];

  const { tasksByPhase, unphasedTasks } = useMemo(() => {
    const phaseIds = new Set(phases.map(p => p.phaseId)), map = new Map<string, TaskListItem[]>(), unphased: TaskListItem[] = [];
    for (const t of items) {
      const pid = t.attributions.find(a => a.goal?.id === goalId)?.phase?.id;
      if (pid && phaseIds.has(pid)) (map.get(pid) ?? map.set(pid, []).get(pid)!).push(t);
      else unphased.push(t);
    }
    return { tasksByPhase: map, unphasedTasks: unphased };
  }, [goalId, items, phases]);

  const activePhaseTotal = phases.length - progress.phaseCounts.cancelled;
  const visiblePhases = selectedPhaseId === 'ALL' ? phases : phases.filter(p => p.phaseId === selectedPhaseId);
  const showUnphased = unphasedTasks.length > 0 && (selectedPhaseId === 'ALL' || selectedPhaseId === 'UNPHASED');
  const chip = (label: string, done: number, total: number, active: boolean, onClick: () => void) => (
    <button key={label} type="button" aria-pressed={active} onClick={onClick}
      className={`grid min-w-[132px] max-w-[220px] flex-1 gap-1.5 rounded-[12px] border px-3 py-2 text-left transition-colors ${active ? 'border-[#6f5a8c] bg-[#f7f3fc] text-[#4e3b65]' : 'border-[#e5e8e7] bg-[#faf9f7] text-[#3d4046] hover:border-[#d8cbec]'}`}>
      <span className="block h-1 w-full overflow-hidden rounded-full bg-[#e6e4df]"><span className="block h-full rounded-full bg-[#6f5a8c]" style={{ width: `${total > 0 ? Math.round((done / total) * 100) : 0}%` }} /></span>
      <span className="flex items-center justify-between gap-2 text-xs"><span className="truncate font-medium">{label}</span><span className="shrink-0 tabular-nums text-[#5e6e6a]">{done}/{total}</span></span>
    </button>
  );

  return (
    <section className="ui-theme grid min-w-0 gap-5" aria-label="阶段与任务">
      <div className="grid gap-3 rounded-[14px] border border-[#e5e8e7] bg-white p-5 max-md:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h2 className="m-0 text-[15px] font-semibold text-[#1f2124]">里程碑阶段</h2>
            <span className="text-xs font-medium tabular-nums text-[#5e6e6a]">{phases.length > 0 && `阶段 ${progress.phaseCounts.completed}/${activePhaseTotal} · `}任务 {progress.tasks.done}/{progress.tasks.total}</span>
          </div>
          {canCreatePhase && <GoalEditDialog title="新建阶段" triggerText="新建阶段" triggerClassName="gdp-new-phase-btn" target={{ kind: 'new-phase', id: goalId }} data={undefined} />}
        </div>
        {(phases.length > 0 || unphasedTasks.length > 0) && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="按阶段筛选">
            {(phases.length > 1 || (phases.length > 0 && unphasedTasks.length > 0)) && chip('全部阶段', progress.tasks.done, progress.tasks.total, selectedPhaseId === 'ALL', () => onSelectPhase('ALL'))}
            {phases.map(p => chip(p.name, p.tasks.done, p.tasks.total, selectedPhaseId === p.phaseId, () => onSelectPhase(selectedPhaseId === p.phaseId && phases.length > 1 ? 'ALL' : p.phaseId)))}
            {unphasedTasks.length > 0 && chip('未分阶段', unphasedTasks.filter(t => t.status === 'COMPLETED').length, unphasedTasks.length, selectedPhaseId === 'UNPHASED', () => onSelectPhase(selectedPhaseId === 'UNPHASED' ? 'ALL' : 'UNPHASED'))}
          </div>
        )}
      </div>

      {tasks.isPending ? (
        <div className="grid grid-cols-2 max-md:grid-cols-1 gap-2.5" role="status" aria-label="正在读取关联任务">
          {[0, 1, 2, 3].map(i => <div className="flex items-center gap-2.5 rounded-[12px] border border-[#e5e8e7] bg-white p-3.5" key={i} aria-hidden="true"><Skeleton className="size-4 rounded" /><Skeleton className="h-4 w-40 max-w-full" /></div>)}
        </div>
      ) : tasks.isError ? (
        <div className="grid justify-items-start gap-2 rounded-[14px] border border-[#e5e8e7] bg-white p-5 text-sm" role="alert">
          <p className="font-medium">无法读取关联任务</p><p className="text-muted-foreground">{tasks.error.message}</p>
          <Button variant="outline" size="sm" type="button" disabled={tasks.isFetching} onClick={() => { void tasks.refetch(); void query.invalidateQueries({ queryKey: goalDetailKey(goalId) }); }}>重新读取</Button>
        </div>
      ) : phases.length === 0 && items.length === 0 ? (
        <div className="grid justify-items-start gap-2 rounded-[14px] border border-dashed border-[#d0d7d4] bg-white p-6 text-sm">
          <p className="text-muted-foreground" role="status">暂无阶段与关联任务</p>
          <Button variant="outline" size="sm" asChild><Link to="/tasks" search={search}><Plus size={14} aria-hidden="true" />前往任务页</Link></Button>
        </div>
      ) : (
        <div className="grid gap-5">
          {visiblePhases.map(phase => {
            const phaseTasks = tasksByPhase.get(phase.phaseId) ?? [];
            const phaseLock = [goalPrecedenceMessage(phase.unmetPredecessorGoals),
              phasePrecedenceMessage(phase.unmetPredecessorPhases)].filter(Boolean).join(' · ');
            return <section key={phase.phaseId} className="grid gap-3 rounded-[14px] border border-[#e5e8e7] bg-white p-5 max-md:p-4">
              <header className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="m-0 text-[15px] font-semibold text-[#1f2124]">{phase.name}</h3>
                  <span className={`inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium ${phaseBadge[phase.status]}`}>{phaseStatuses[phase.status]}</span>
                  <span className="text-xs font-medium tabular-nums text-[#5e6e6a]">{phase.tasks.done}/{phase.tasks.total}</span>
                  {phase.expectedDate && <span className="inline-flex items-center gap-1 text-xs tabular-nums text-[#5e6e6a]"><Calendar size={12} aria-hidden="true" /><time dateTime={phase.expectedDate}>{dateLabel(phase.expectedDate)}</time></span>}
                </div>
                {phaseLock && <p className="flex basis-full items-center gap-1.5 text-xs text-muted-foreground"><TaskDependencyLockIcon />{phaseLock}</p>}
                <GoalPhasePanel phase={phase} phases={phases} onDeleted={onPhaseDeleted} />
              </header>
              {phaseTasks.length > 0 ? <ul className="m-0 grid list-none grid-cols-2 max-md:grid-cols-1 gap-2.5 p-0" role="list">{phaseTasks.map(t => <GoalTaskCard key={t.taskId} task={t} />)}</ul>
                : <p className="text-xs text-[#84908d]">该阶段暂无关联任务</p>}
            </section>;
          })}
          {showUnphased && <section className="grid gap-3 rounded-[14px] border border-[#e5e8e7] bg-white p-5 max-md:p-4">
            <header className="flex items-center gap-2"><h3 className="m-0 text-[15px] font-semibold text-[#1f2124]">未分阶段</h3><span className="text-xs font-medium tabular-nums text-[#5e6e6a]">{unphasedTasks.length} 项任务</span></header>
            <ul className="m-0 grid list-none grid-cols-2 max-md:grid-cols-1 gap-2.5 p-0" role="list">{unphasedTasks.map(t => <GoalTaskCard key={t.taskId} task={t} />)}</ul>
          </section>}
        </div>
      )}
    </section>
  );
}

function GoalTaskCard({ task }: { task: TaskListItem }) {
  const blockers = task.unmetPredecessors ?? [], { Icon, label, cls } = statusMarker[task.status];
  const lockReasons = [goalPrecedenceMessage(task.unmetPredecessorGoals), phasePrecedenceMessage(task.unmetPredecessorPhases), task.status === 'TODO' ? taskDependencyMessage(blockers) : null].filter(Boolean);
  const actionable = task.status === 'TODO' && !task.archived && task.notSchedulableReasons.length === 0 && lockReasons.length === 0;
  return (
    <li className="grid gap-2 rounded-[12px] border border-[#e5e8e7] bg-[#fcfbf9] px-3.5 py-3 transition-colors hover:border-[#c9badf] hover:bg-white">
      <div className="flex items-center gap-2.5">
        <span className={`grid size-5 flex-none place-items-center rounded-full ${cls}`} role="img" aria-label={taskStatuses[task.status]}><Icon size={11} strokeWidth={2.5} aria-hidden="true" /></span>
        <Link className="min-w-0 flex-1 break-anywhere text-sm font-medium text-[#1f2124] no-underline hover:text-[#4e3b65]" to="/tasks/$taskId" params={{ taskId: task.taskId }}>{task.name}</Link>
        <div className="flex flex-none items-center gap-1.5">
          <span className={`inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium ${actionable ? 'bg-[#ece5fa] text-[#4e3b65]' : cls}`}>{actionable ? '可执行' : label}</span>
          {task.archived && <span className="inline-flex h-5 items-center rounded-full bg-[#f1efea] px-2 text-[11px] text-[#5e6e6a]">已归档</span>}
        </div>
      </div>
      {lockReasons.length > 0 && <div className="flex items-start gap-1.5 text-xs text-muted-foreground">
        <TaskDependencyLockIcon />
        <ul className="grid min-w-0 gap-1 wrap-anywhere" aria-label="依赖锁定原因">{lockReasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
      </div>}
    </li>
  );
}
