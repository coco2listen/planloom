import { createFileRoute } from '@tanstack/react-router';
import { SchedulePage } from '../features/schedule/pages/SchedulePage';

export const Route = createFileRoute('/schedule')({
  validateSearch: (search: Record<string, unknown>): { date?: string; editException?: boolean } => ({
    date: typeof search.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(search.date) ? search.date : undefined,
    editException: search.editException === true || undefined,
  }),
  component: SchedulePage,
});
