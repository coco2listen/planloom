import { createFileRoute } from '@tanstack/react-router';
import { statsSearch } from '../features/stats/api/stats';
import { StatsPage } from '../features/stats/pages/StatsPage';

export const Route = createFileRoute('/stats')({
  validateSearch: statsSearch,
  component: StatsPage,
});
