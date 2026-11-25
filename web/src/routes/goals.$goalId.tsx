import { createFileRoute } from '@tanstack/react-router';
import { GoalDetailPage } from '../features/goal/pages/GoalDetailPage';

export const Route = createFileRoute('/goals/$goalId')({
  validateSearch: (search: Record<string, unknown>): { review?: 'pending' } => ({
    review: search.review === 'pending' ? 'pending' : undefined,
  }),
  component: GoalDetail,
});

function GoalDetail() {
  const { goalId } = Route.useParams();
  return <GoalDetailPage key={goalId} goalId={goalId} />;
}
