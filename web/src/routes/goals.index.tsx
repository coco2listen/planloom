import { createFileRoute } from '@tanstack/react-router';
import { goalSearch } from '../features/goal/api/goals';
import { GoalListPage } from '../features/goal/pages/GoalListPage';

export const Route = createFileRoute('/goals/')({
  validateSearch: goalSearch,
  component: GoalList,
});

function GoalList() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return <GoalListPage search={search} change={(next, replace) => {
    void navigate({ search: next, replace, resetScroll: false });
  }} />;
}
