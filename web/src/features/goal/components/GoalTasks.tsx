import { useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Badge, type BadgeProps } from '../../../components/reui/badge';
import { Button } from '../../../components/ui/button';
import { Skeleton } from '../../../components/ui/skeleton';
import { useListTasks } from '../../task/api/tasks';
import { taskDependencyMessage, TaskDependencyLock } from '../../task/components/TaskDependencyLock';
import { taskStatuses, type TaskListItem, type TaskStatus } from '../../task/types/task';
import { goalDetailKey } from '../api/goals';

const statusVariants: Record<TaskStatus, BadgeProps['variant']> = {
  TODO: 'info-light',
  PAUSED: 'warning-light',
  COMPLETED: 'success-light',
  CANCELLED: 'destructive-light',
};

const rowLayout = 'grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-2 border-b border-border py-2';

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
      : tasks.isError ? <div className="grid justify-items-start gap-2 py-3 text-sm" role="alert">
        <div className="grid gap-1">
          <p className="font-medium">尚未核实关联任务</p>
          <p className="text-muted-foreground">{tasks.error.message}</p>
        </div>
        <Button variant="outline" size="sm" type="button" disabled={tasks.isFetching}
          onClick={retry}>重新读取</Button>
      </div> : distinctTasks.size === 0 ? <div className="grid justify-items-start gap-2 py-3 text-sm">
        <p className="text-muted-foreground" role="status">暂无关联任务</p>
        <Button variant="outline" size="sm" asChild>
          <Link to="/tasks" search={search}>查看任务页</Link>
        </Button>
      </div> : <ul role="list">
        {Array.from(distinctTasks.values(), task => <GoalTaskRow key={task.taskId} task={task} goalId={goalId} />)}
      </ul>}
  </section>;
}

function GoalTaskRow({ task, goalId }: { task: TaskListItem; goalId: string }) {
  const attribution = task.attributions.find(item => item.goal.id === goalId);
  const phase = attribution?.phase;
  const milestone = attribution?.milestone;
  const blockerNames = task.unmetPredecessors?.map(item => item.name).join('、');

  return <li className={rowLayout}>
    <div className="grid min-w-0 gap-1 wrap-anywhere">
      <div className="flex min-w-0 items-center gap-1">
        <Link className="min-w-0 w-fit text-sm font-medium text-[var(--color-ui-accent-strong)] hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          to="/tasks/$taskId" params={{ taskId: task.taskId }}>{task.name}</Link>
        <TaskDependencyLock message={taskDependencyMessage(task.unmetPredecessors ?? [])} />
      </div>
      {(phase || milestone) && <p className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-xs text-muted-foreground">
        {phase && <span>阶段：{phase.name}</span>}
        {phase && milestone && <span aria-hidden className="bg-muted-foreground/40 size-1 shrink-0 rounded-full" />}
        {milestone && <span>里程碑：{milestone.name}</span>}
      </p>}
      {blockerNames && <p className="text-xs text-muted-foreground">被 {blockerNames} 阻塞</p>}
    </div>
    <div className="flex items-center gap-1">
      <Badge variant={statusVariants[task.status]}>{taskStatuses[task.status]}</Badge>
      {task.archived && <span className="text-xs text-muted-foreground">已归档</span>}
    </div>
  </li>;
}

function GoalTasksLoading() {
  return <div role="status" aria-label="正在读取关联任务">
    {[0, 1].map(index => <div className={rowLayout} key={index} aria-hidden="true">
      <div className="grid min-w-0 gap-1">
        <Skeleton className="h-4 w-32 max-w-full" />
        <Skeleton className="h-3 w-52 max-w-full" />
      </div>
      <Skeleton className="h-5 w-16" />
    </div>)}
  </div>;
}
