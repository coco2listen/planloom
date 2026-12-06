import { useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Calendar, Check, Minus, Pause, Plus, X } from 'lucide-react';
import { useMemo } from 'react';
import { Button } from '../../../components/ui/button';
import { Skeleton } from '../../../components/ui/skeleton';
import { useListTasks } from '../../task/api/tasks';
import { TaskDependencyLockIcon } from '../../task/components/TaskDependencyLock';
import { taskStatuses, type TaskListItem, type TaskStatus } from '../../task/types/task';
import { goalDetailKey } from '../api/goals';
import { phaseStatuses, type GoalDetail, type Phase } from '../types/goal';
import { dateLabel } from '../pages/goal-display';
import { GoalEditDialog } from './GoalEditDialog';
import { GoalPhasePanel } from './GoalPhasePanel';

const statusMarker: Record<TaskStatus, { symbol: 'dot' | 'pause' | 'check' | 'x'; label: string }> = {
  TODO: { symbol: 'dot', label: '待办' },
  PAUSED: { symbol: 'pause', label: '已暂停' },
  COMPLETED: { symbol: 'check', label: '已完成' },
  CANCELLED: { symbol: 'x', label: '已取消' },
};

export function GoalTasks({
  goalId,
  phases,
  progress,
  canCreatePhase,
  selectedPhaseId,
  onSelectPhase,
  onPhaseDeleted,
}: {
  goalId: string;
  phases: Phase[];
  progress: GoalDetail['progress'];
  canCreatePhase: boolean;
  selectedPhaseId: string;
  onSelectPhase: (phaseId: string) => void;
  onPhaseDeleted: (name: string) => void;
}) {
  const search = { goalIds: goalId, status: 'all', includeArchived: true } as const;
  const tasks = useListTasks({ ...search, includeUnmetPredecessors: true }, { live: true });
  const query = useQueryClient();
  const retry = () => {
    void tasks.refetch();
    void query.invalidateQueries({ queryKey: goalDetailKey(goalId) });
  };
  const items = tasks.data?.items ?? [];

  const { tasksByPhase, unphasedTasks } = useMemo(() => {
    const phaseIdSet = new Set(phases.map(p => p.phaseId));
    const map = new Map<string, TaskListItem[]>();
    const unphased: TaskListItem[] = [];
    for (const task of items) {
      const pid = task.attributions.find(attribution => attribution.goal?.id === goalId)?.phase?.id;
      if (pid && phaseIdSet.has(pid)) {
        const list = map.get(pid) ?? [];
        list.push(task);
        map.set(pid, list);
      } else {
        unphased.push(task);
      }
    }
    return { tasksByPhase: map, unphasedTasks: unphased };
  }, [goalId, items, phases]);

  const activePhaseTotal = phases.length - progress.phaseCounts.cancelled;
  const visiblePhases = selectedPhaseId === 'ALL'
    ? phases
    : phases.filter(p => p.phaseId === selectedPhaseId);
  const showUnphased = unphasedTasks.length > 0 && (selectedPhaseId === 'ALL' || selectedPhaseId === 'UNPHASED');

  return (
    <section className="gd-tasks-root ui-theme min-w-0" aria-label="阶段与任务">
      <div className="gd-milestone-card">
        <div className="gd-milestone-head">
          <div className="gd-milestone-title-row">
            <h2 className="gd-milestone-title">里程碑阶段</h2>
            <span className="gd-milestone-summary">
              {phases.length > 0 && `阶段 ${progress.phaseCounts.completed}/${activePhaseTotal} · `}
              任务 {progress.tasks.done}/{progress.tasks.total}
            </span>
          </div>
          {canCreatePhase && (
            <GoalEditDialog
              title="新建阶段"
              triggerText="新建阶段"
              triggerClassName="gdp-new-phase-btn"
              target={{ kind: 'new-phase', id: goalId }}
              data={undefined}
            />
          )}
        </div>

        {(phases.length > 0 || unphasedTasks.length > 0) && (
          <div className="gd-stepper-track" role="group" aria-label="按阶段筛选">
            {(phases.length > 1 || (phases.length > 0 && unphasedTasks.length > 0)) && (
              <button
                type="button"
                className="gd-step-chip"
                data-active={selectedPhaseId === 'ALL' || undefined}
                aria-pressed={selectedPhaseId === 'ALL'}
                onClick={() => onSelectPhase('ALL')}
              >
                <span className="gd-step-bar">
                  <span
                    className="gd-step-bar-fill"
                    style={{
                      width: `${progress.tasks.total > 0 ? Math.round((progress.tasks.done / progress.tasks.total) * 100) : 0}%`,
                    }}
                  />
                </span>
                <span className="gd-step-row">
                  <span className="gd-step-name">全部阶段</span>
                  <span className="gd-step-count">
                    {progress.tasks.done}/{progress.tasks.total}
                  </span>
                </span>
              </button>
            )}

            {phases.map(phase => {
              const pPct = phase.tasks.total > 0 ? Math.round((phase.tasks.done / phase.tasks.total) * 100) : 0;
              const isSelected = selectedPhaseId === phase.phaseId;
              return (
                <button
                  key={phase.phaseId}
                  type="button"
                  className="gd-step-chip"
                  data-phase-status={phase.status}
                  data-active={isSelected || undefined}
                  aria-pressed={isSelected}
                  onClick={() => onSelectPhase(isSelected && phases.length > 1 ? 'ALL' : phase.phaseId)}
                >
                  <span className="gd-step-bar">
                    <span className="gd-step-bar-fill" style={{ width: `${pPct}%` }} />
                  </span>
                  <span className="gd-step-row">
                    <span className="gd-step-name">{phase.name}</span>
                    <span className="gd-step-count">
                      {phase.tasks.done}/{phase.tasks.total}
                    </span>
                  </span>
                </button>
              );
            })}

            {unphasedTasks.length > 0 && (
              <button
                type="button"
                className="gd-step-chip"
                data-phase-status="UNPHASED"
                data-active={selectedPhaseId === 'UNPHASED' || undefined}
                aria-pressed={selectedPhaseId === 'UNPHASED'}
                onClick={() => onSelectPhase(selectedPhaseId === 'UNPHASED' ? 'ALL' : 'UNPHASED')}
              >
                <span className="gd-step-bar">
                  <span
                    className="gd-step-bar-fill"
                    style={{
                      width: `${Math.round((unphasedTasks.filter(t => t.status === 'COMPLETED').length / unphasedTasks.length) * 100)}%`,
                    }}
                  />
                </span>
                <span className="gd-step-row">
                  <span className="gd-step-name">未分阶段</span>
                  <span className="gd-step-count">
                    {unphasedTasks.filter(t => t.status === 'COMPLETED').length}/{unphasedTasks.length}
                  </span>
                </span>
              </button>
            )}
          </div>
        )}
      </div>

      {tasks.isPending ? (
        <GoalTasksLoading />
      ) : tasks.isError ? (
        <div className="goal-task-message grid justify-items-start gap-2 text-sm" role="alert">
          <div className="grid gap-1">
            <p className="font-medium">无法读取关联任务</p>
            <p className="text-muted-foreground">{tasks.error.message}</p>
          </div>
          <Button variant="outline" size="sm" type="button" disabled={tasks.isFetching} onClick={retry}>
            重新读取
          </Button>
        </div>
      ) : phases.length === 0 && items.length === 0 ? (
        <div className="goal-task-message grid justify-items-start gap-2 text-sm">
          <p className="text-muted-foreground" role="status">
            暂无阶段与关联任务
          </p>
          <Button variant="outline" size="sm" asChild>
            <Link to="/tasks" search={search}>
              <Plus size={14} aria-hidden="true" />
              前往任务页
            </Link>
          </Button>
        </div>
      ) : (
        <div className="dtv-phase-groups">
          {visiblePhases.map(phase => {
            const phaseTasks = tasksByPhase.get(phase.phaseId) ?? [];
            return (
              <section key={phase.phaseId} className="dtv-phase-group" data-phase-status={phase.status}>
                <header className="dtv-phase-head">
                  <div className="dtv-phase-info">
                    <h3 className="dtv-phase-name">{phase.name}</h3>
                    <span className="gdp-phase-status-badge" data-phase-status={phase.status}>
                      {phaseStatuses[phase.status]}
                    </span>
                    <span className="gdp-node-count">
                      {phase.tasks.done}/{phase.tasks.total}
                    </span>
                    {phase.expectedDate && (
                      <span className="gdp-node-date">
                        <Calendar size={12} aria-hidden="true" />
                        <time dateTime={phase.expectedDate}>{dateLabel(phase.expectedDate)}</time>
                      </span>
                    )}
                  </div>
                  <GoalPhasePanel phase={phase} phases={phases} onDeleted={onPhaseDeleted} />
                </header>

                {phaseTasks.length > 0 ? (
                  <ul className="dtv-grid" role="list">
                    {phaseTasks.map(task => (
                      <GoalTaskCard key={task.taskId} task={task} />
                    ))}
                  </ul>
                ) : (
                  <p className="dtv-empty-note">该阶段暂无关联任务</p>
                )}
              </section>
            );
          })}

          {showUnphased && (
            <section className="dtv-phase-group" data-phase-status="UNPHASED">
              <header className="dtv-phase-head">
                <div className="dtv-phase-info">
                  <h3 className="dtv-phase-name">未分阶段</h3>
                  <span className="gdp-node-count">{unphasedTasks.length} 项任务</span>
                </div>
              </header>
              <ul className="dtv-grid" role="list">
                {unphasedTasks.map(task => (
                  <GoalTaskCard key={task.taskId} task={task} />
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </section>
  );
}

function GoalTaskCard({ task }: { task: TaskListItem }) {
  const blockers = task.unmetPredecessors ?? [];
  const marker = statusMarker[task.status];
  const isActionable = task.status === 'TODO' && !task.archived && task.notSchedulableReasons.length === 0 && blockers.length === 0;

  return (
    <li
      className="dtv-card"
      data-task-status={task.status}
      data-actionable={isActionable || undefined}
      data-blocked={blockers.length > 0 || undefined}
    >
      <div className="dtv-card-head">
        <span className="gdp-task-marker" role="img" aria-label={taskStatuses[task.status]}>
          {marker.symbol === 'check' ? (
            <Check size={11} strokeWidth={2.75} aria-hidden="true" />
          ) : marker.symbol === 'pause' ? (
            <Pause size={10} strokeWidth={2.5} aria-hidden="true" />
          ) : marker.symbol === 'x' ? (
            <X size={11} strokeWidth={2.5} aria-hidden="true" />
          ) : (
            <Minus size={10} strokeWidth={2.5} aria-hidden="true" />
          )}
        </span>

        <Link className="dtv-task-link" to="/tasks/$taskId" params={{ taskId: task.taskId }}>
          {task.name}
        </Link>

        <div className="dtv-task-tags">
          {isActionable ? (
            <span className="dtv-actionable-tag">可执行</span>
          ) : (
            <span className="gdp-task-status-tag" data-task-status={task.status}>
              {marker.label}
            </span>
          )}
          {task.archived && <span className="gdp-task-archived">已归档</span>}
        </div>
      </div>

      {blockers.length > 0 && (
        <details className="dtv-blockers">
          <summary>
            <TaskDependencyLockIcon />
            <span className="dtv-blocker-summary">
              被 {blockers.map(item => item.name).join('、')} 阻塞
            </span>
            <span className="goal-task-blocker-toggle" aria-hidden="true" />
          </summary>
          <ul aria-label="未完成的前置任务">
            {blockers.map(blocker => (
              <li key={blocker.id}>
                {blocker.name}（{taskStatuses[blocker.status]}）
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

function GoalTasksLoading() {
  return (
    <div className="dtv-grid" role="status" aria-label="正在读取关联任务">
      {[0, 1, 2, 3].map(index => (
        <div className="dtv-card" key={index} aria-hidden="true">
          <div className="dtv-card-head">
            <Skeleton className="size-4 rounded" />
            <Skeleton className="h-4 w-40 max-w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}
