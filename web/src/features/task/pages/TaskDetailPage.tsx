import { Link } from '@tanstack/react-router';
import { Feedback } from '../../../components/common/Feedback';
import { useListTasks } from '../api/tasks';
import { readTaskListView } from './task-list-state';

const allTasks = { status: 'all', includeArchived: true } as const;

export function TaskDetailPage({ taskId }: { taskId: string }) {
  const view = readTaskListView();
  const selection = useListTasks(view?.search ?? allTasks);
  const selected = selection.data?.items.find(task => task.taskId === taskId);
  const all = useListTasks(allTasks, !selected && selection.isSuccess);
  const task = selected ?? all.data?.items.find(item => item.taskId === taskId);

  return <main className="page-frame">
    <nav aria-label="当前位置"><Link to="/tasks" search={view?.search ?? {}}>任务</Link></nav>
    {task ? <h1 className="page-title">{task.name}</h1>
      : selection.error || all.error ? <Feedback error={selection.error ?? all.error} />
        : <p className="muted">{all.isSuccess ? '找不到任务' : '加载中…'}</p>}
  </main>;
}
