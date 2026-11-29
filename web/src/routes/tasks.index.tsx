import { createFileRoute } from '@tanstack/react-router';
import { taskSearch } from '../features/task/api/tasks';
import { TaskListPage } from '../features/task/pages/TaskListPage';

export const Route = createFileRoute('/tasks/')({
  validateSearch: taskSearch,
  component: TaskList,
});

function TaskList() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return <><title>任务 · Planloom</title><TaskListPage search={search} change={(next, replace) => {
    void navigate({ search: next, replace, resetScroll: false });
  }} /></>;
}
