import { Lock } from 'lucide-react';
import { Tooltip } from 'radix-ui';
import type { ReactElement, ReactNode } from 'react';
import { taskStatuses, type DependencyLock, type TaskPredecessor, type TaskStatus } from '../types/task';

export function describeTaskPredecessors(predecessors: { name: string; status: TaskStatus }[]) {
  return predecessors.map(({ name, status }) => `「${name}」（${taskStatuses[status]}）`).join('、');
}

export function taskDependencyMessage(predecessors: { name: string; status: TaskStatus }[]) {
  return predecessors.length === 0 ? null : '等待前置任务 ' + describeTaskPredecessors(predecessors);
}

export function goalPrecedenceMessage(goals: { name: string }[] = []) {
  return goals.length === 0 ? null : '等待前置目标 ' + goals.map(({ name }) => `「${name}」`).join('、');
}

export function phasePrecedenceMessage(phases: { name: string }[] = []) {
  return phases.length === 0 ? null : '等待前置阶段 ' + phases.map(({ name }) => `「${name}」`).join('、');
}

export function executionDependencyMessage(lock?: DependencyLock, legacyTasks: TaskPredecessor[] = []) {
  const tasks = lock?.tasks ?? legacyTasks;
  return [
    goalPrecedenceMessage(lock?.goals),
    phasePrecedenceMessage(lock?.phases),
    taskDependencyMessage(tasks.map(({ task, status }) => ({ name: task.name, status }))),
  ].filter(Boolean).join(' · ');
}

export function TaskDependencyLockIcon() {
  return <Lock size={14} className="shrink-0 text-muted-foreground" aria-hidden data-dependency-lock />;
}

export function TaskDependencyLock({ message, children }: {
  message: ReactNode;
  children?: ReactElement;
}) {
  if (!message) return children ?? null;

  return <Tooltip.Provider delayDuration={150}>
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        {children ?? <button type="button" aria-label="查看依赖锁定原因"
          className="inline-flex shrink-0 items-center focus-visible:outline-2 focus-visible:outline-ring">
          <TaskDependencyLockIcon />
        </button>}
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content sideOffset={6} className="panel z-30 max-w-[min(20rem,calc(100vw-2rem))] px-2 py-1 text-xs wrap-anywhere">
          {message}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  </Tooltip.Provider>;
}
