import { createFileRoute } from '@tanstack/react-router';
import { WelcomePage } from '../features/setup/pages/WelcomePage';

export const Route = createFileRoute('/welcome')({
  validateSearch: (search: Record<string, unknown>): { replay?: boolean } => ({
    replay: search.replay === true || undefined,
  }),
  component: WelcomePage,
});
