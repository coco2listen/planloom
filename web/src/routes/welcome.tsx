import { createFileRoute } from '@tanstack/react-router';
import { WelcomePage } from '../features/setup/pages/WelcomePage';

export const Route = createFileRoute('/welcome')({
  component: WelcomePage,
});
