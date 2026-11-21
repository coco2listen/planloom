import { createFileRoute } from '@tanstack/react-router';
import { TaskDetailPage } from '../features/task/pages/TaskDetailPage';

export const Route = createFileRoute('/tasks/$taskId')({
  component: TaskDetail,
});

function TaskDetail() {
  const { taskId } = Route.useParams();
  return <TaskDetailPage taskId={taskId} />;
}
