import { createFileRoute } from '@tanstack/react-router';
import { TaskDetailPage } from '../features/task/pages/TaskDetailPage';

export const Route = createFileRoute('/tasks/$taskId')({
  validateSearch: (search): { from?: 'task-table' } => ({ from: search.from === 'task-table' ? 'task-table' : undefined }),
  component: TaskDetail,
});

function TaskDetail() {
  const { taskId } = Route.useParams();
  return <TaskDetailPage taskId={taskId} />;
}
