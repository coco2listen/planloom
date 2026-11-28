import { useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Check, Circle, Pause, X, type LucideIcon } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Skeleton } from '../../../components/ui/skeleton';
import { useListTasks } from '../../task/api/tasks';
import { TaskDependencyLockIcon } from '../../task/components/TaskDependencyLock';
import { taskStatuses, type TaskListItem, type TaskStatus } from '../../task/types/task';
import { goalDetailKey } from '../api/goals';

const statusIcons: Record<TaskStatus, LucideIcon> = {
  TODO: Circle,
  PAUSED: Pause,
  COMPLETED: Check,
  CANCELLED: X,
};

export function GoalTasks({ goalId }: { goalId: string }) {
  const search = { goalIds: goalId, status: 'all', includeArchived: true } as const;
  const tasks = useListTasks({ ...search, includeUnmetPredecessors: true }, { live: true });
  const query = useQueryClient();
  const retry = () => {
    void tasks.refetch();
    void query.invalidateQueries({ queryKey: goalDetailKey(goalId) });
  };
  const items = tasks.data?.items ?? [];
  const distinctTasks = new Map(items.map(item => [item.taskId, item]));

  return <section className="goal-task-section ui-theme min-w-0" aria-labelledby="goal-tasks-heading">
    <h2 id="goal-tasks-heading">关联任务</h2>
    {tasks.isPending ? <GoalTasksLoading />
      : tasks.isError ? <div className="goal-task-message grid justify-items-start gap-2 text-sm" role="alert">
        <div className="grid gap-1">
          <p className="font-medium">尚未核实关联任务</p>
          <p className="text-muted-foreground">{tasks.error.message}</p>
        </div>
        <Button variant="outline" size="sm" type="button" disabled={tasks.isFetching}
          onClick={retry}>重新读取</Button>
      </div> : distinctTasks.size === 0 ? <div className="goal-task-message grid justify-items-start gap-2 text-sm">
        <p className="text-muted-foreground" role="status">暂无关联任务</p>
        <Button variant="outline" size="sm" asChild>
          <Link to="/tasks" search={search}>查看任务页</Link>
        </Button>
      </div> : <ul className="goal-task-cards" role="list">
        {Array.from(distinctTasks.values(), task => <GoalTaskRow key={task.taskId} task={task} goalId={goalId} />)}
      </ul>}
  </section>;
}

function GoalTaskRow({ task, goalId }: { task: TaskListItem; goalId: string }) {
  const attribution = task.attributions.find(item => item.goal.id === goalId);
  const phase = attribution?.phase;
  const milestone = attribution?.milestone;
  const blockers = task.unmetPredecessors ?? [];
  const StatusIcon = statusIcons[task.status];

  return <li className="goal-task-card" data-task-status={task.status}>
    <span className="goal-task-status" role="img" aria-label={taskStatuses[task.status]}>
      <StatusIcon size={17} aria-hidden="true" />
    </span>
    <div className="goal-task-identity">
      <Link className="goal-task-link" to="/tasks/$taskId" params={{ taskId: task.taskId }}>{task.name}</Link>
      {task.archived && <span className="goal-task-archived">已归档</span>}
    </div>
    {(phase || milestone) && <p className="goal-task-attribution">
      {phase && <span>阶段：{phase.name}</span>}
      {milestone && <span>里程碑：{milestone.name}</span>}
    </p>}
    {blockers.length > 0 && <details className="goal-task-blockers">
      <summary>
        <TaskDependencyLockIcon />
        <span className="goal-task-blocker-summary">被 {blockers.map(item => item.name).join('、')} 阻塞</span>
        <span className="goal-task-blocker-toggle" aria-hidden="true" />
      </summary>
      <ul aria-label="未完成的前置任务">
        {blockers.map(blocker => <li key={blocker.id}>{blocker.name}（{taskStatuses[blocker.status]}）</li>)}
      </ul>
    </details>}
  </li>;
}

function GoalTasksLoading() {
  return <div className="goal-task-cards" role="status" aria-label="正在读取关联任务">
    {[0, 1].map(index => <div className="goal-task-card items-center" key={index} aria-hidden="true">
      <Skeleton className="size-4 rounded-full" />
      <Skeleton className="my-2 h-4 w-32 max-w-full" />
    </div>)}
  </div>;
}
