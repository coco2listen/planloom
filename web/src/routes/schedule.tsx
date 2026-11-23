import { createFileRoute } from '@tanstack/react-router';
import { SchedulePage } from '../features/schedule/pages/SchedulePage';

export const Route = createFileRoute('/schedule')({
  component: SchedulePage,
});
